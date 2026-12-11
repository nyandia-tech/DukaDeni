import base64
import json
import logging
import secrets
import uuid
from datetime import datetime
from decimal import Decimal, InvalidOperation
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from zoneinfo import ZoneInfo

import requests
from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from myapp.models import MpesaPayment, ShopCustomer
from myapp.sms import to_international

logger = logging.getLogger(__name__)


def get_mpesa_base_url():
    if settings.MPESA_ENVIRONMENT == "sandbox":
        return "https://sandbox.safaricom.co.ke"
    return "https://api.safaricom.co.ke"


def _callback_url():
    parts = urlsplit(settings.MPESA_CALLBACK_URL)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query["token"] = settings.MPESA_CALLBACK_TOKEN
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def _payment_response(payment, **extra):
    return {
        "paymentId": str(payment.pk),
        "paymentStatus": payment.status,
        "paymentError": payment.result_description if payment.status in {
            MpesaPayment.Status.FAILED,
            MpesaPayment.Status.UNKNOWN,
        } else "",
        "ResponseCode": "0",
        "CustomerMessage": payment.result_description or "Check the customer’s phone for the M-Pesa prompt.",
        "CheckoutRequestID": payment.checkout_request_id or "",
        "MerchantRequestID": payment.merchant_request_id,
        **extra,
    }


def _mark_payment(payment, status, result_code="", description=""):
    payment.status = status
    payment.result_code = str(result_code)[:32]
    payment.result_description = description[:1000]
    payment.save(update_fields=(
        "status",
        "result_code",
        "result_description",
        "updated_at",
    ))


@require_POST
def mpesa_payment(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please sign in before requesting a payment."}, status=401)
    shop = getattr(request.user, "shop_profile", None)
    if shop is None:
        return JsonResponse({"error": "A shop profile is required."}, status=403)

    try:
        body = json.loads(request.body or b"{}")
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"error": "Send valid payment request details."}, status=400)
    if not isinstance(body, dict):
        return JsonResponse({"error": "Send valid payment request details."}, status=400)

    try:
        phone = to_international(body.get("phone", ""))
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)
    try:
        amount_value = Decimal(str(body.get("amount")))
        if (
            isinstance(body.get("amount"), bool)
            or not amount_value.is_finite()
            or amount_value != amount_value.to_integral_value()
            or amount_value < 1
            or amount_value > Decimal("9999999999")
        ):
            raise ValueError
        amount = amount_value.quantize(Decimal("1"))
    except (InvalidOperation, TypeError, ValueError):
        return JsonResponse({"error": "Amount must be a positive whole number of shillings."}, status=400)

    try:
        customer_id = uuid.UUID(str(body.get("customerId")))
        idempotency_key = str(uuid.UUID(str(body.get("idempotencyKey"))))
    except (ValueError, TypeError, AttributeError):
        return JsonResponse({"error": "Select a customer and retry the payment request."}, status=400)

    customer = ShopCustomer.objects.filter(shop=shop, pk=customer_id).first()
    if customer is None:
        return JsonResponse({"error": "Customer not found."}, status=404)

    existing = MpesaPayment.objects.filter(shop=shop, idempotency_key=idempotency_key).first()
    if existing:
        if (
            existing.customer_id != customer.pk
            or existing.amount != amount
            or existing.phone != phone
        ):
            return JsonResponse({"error": "This request key was already used for different payment details."}, status=409)
        if existing.status == MpesaPayment.Status.INITIATING:
            return JsonResponse({"error": "This payment request is already being processed."}, status=409)
        return JsonResponse(_payment_response(existing))

    try:
        with transaction.atomic():
            customer = ShopCustomer.objects.select_for_update().get(shop=shop, pk=customer.pk)
            reserved = MpesaPayment.objects.filter(
                customer=customer,
                status__in=(
                    MpesaPayment.Status.INITIATING,
                    MpesaPayment.Status.PENDING,
                    MpesaPayment.Status.UNKNOWN,
                ),
            ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
            if amount > customer.balance - reserved:
                return JsonResponse({
                    "error": "The requested amount exceeds the customer’s available balance."
                }, status=400)
            required = [
                settings.MPESA_CONSUMER_KEY,
                settings.MPESA_CONSUMER_SECRET,
                settings.MPESA_SHORTCODE,
                settings.MPESA_PASSKEY,
                settings.MPESA_CALLBACK_URL,
                settings.MPESA_CALLBACK_TOKEN,
            ]
            if not all(required):
                return JsonResponse({
                    "error": "M-Pesa settings are incomplete. Configure the callback token and credentials."
                }, status=503)
            payment = MpesaPayment.objects.create(
                shop=shop,
                customer=customer,
                amount=amount,
                phone=phone,
                idempotency_key=idempotency_key,
                status=MpesaPayment.Status.INITIATING,
            )
    except IntegrityError:
        existing = MpesaPayment.objects.filter(shop=shop, idempotency_key=idempotency_key).first()
        if existing:
            if (
                existing.customer_id != customer.pk
                or existing.amount != amount
                or existing.phone != phone
            ):
                return JsonResponse({"error": "This request key was already used for different payment details."}, status=409)
            return JsonResponse(_payment_response(existing))
        logger.exception("Could not save an M-Pesa payment request.")
        return JsonResponse({"error": "Could not save the payment request."}, status=500)

    base_url = get_mpesa_base_url()
    try:
        token_response = requests.get(
            f"{base_url}/oauth/v1/generate",
            params={"grant_type": "client_credentials"},
            auth=(settings.MPESA_CONSUMER_KEY, settings.MPESA_CONSUMER_SECRET),
            timeout=20,
        )
    except requests.Timeout:
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, description="M-Pesa token request timed out.")
        return JsonResponse({"error": "M-Pesa request timed out. Check payment history before retrying."}, status=504)
    except requests.RequestException:
        logger.exception("Could not connect to Safaricom for an M-Pesa token.")
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, description="Could not connect to Safaricom.")
        return JsonResponse({"error": "Could not connect to Safaricom. Check payment history before retrying."}, status=502)

    if not token_response.ok:
        logger.error("M-Pesa token request failed with status %s.", token_response.status_code)
        _mark_payment(payment, MpesaPayment.Status.FAILED, description="Could not obtain an M-Pesa access token.")
        return JsonResponse({"error": "Could not get Safaricom access token. Check your credentials."}, status=502)
    try:
        token = token_response.json().get("access_token")
    except (ValueError, AttributeError):
        token = None
    if not token:
        _mark_payment(payment, MpesaPayment.Status.FAILED, description="Safaricom did not return an access token.")
        return JsonResponse({"error": "Safaricom did not return an access token."}, status=502)

    shortcode = str(settings.MPESA_SHORTCODE)
    timestamp = datetime.now(ZoneInfo("Africa/Nairobi")).strftime("%Y%m%d%H%M%S")
    password = base64.b64encode(
        f"{shortcode}{settings.MPESA_PASSKEY}{timestamp}".encode()
    ).decode()
    payload = {
        "BusinessShortCode": shortcode,
        "Password": password,
        "Timestamp": timestamp,
        "TransactionType": "CustomerPayBillOnline",
        "Amount": int(amount),
        "PartyA": phone.lstrip("+"),
        "PartyB": shortcode,
        "PhoneNumber": phone.lstrip("+"),
        "CallBackURL": _callback_url(),
        "AccountReference": "DukaDeni",
        "TransactionDesc": "Credit repayment",
    }

    try:
        response = requests.post(
            f"{base_url}/mpesa/stkpush/v1/processrequest",
            json=payload,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            timeout=30,
        )
    except requests.Timeout:
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, description="M-Pesa request timed out.")
        return JsonResponse({"error": "M-Pesa request timed out. Check payment history before retrying."}, status=504)
    except requests.RequestException:
        logger.exception("Could not connect to Safaricom for an STK Push.")
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, description="Could not connect to Safaricom.")
        return JsonResponse({"error": "Could not connect to Safaricom. Check payment history before retrying."}, status=502)

    try:
        result = response.json()
    except ValueError:
        result = None
    if not isinstance(result, dict):
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, description="Safaricom returned an invalid response.")
        return JsonResponse({"error": "Safaricom returned an invalid response. Check payment history."}, status=502)
    response_code = str(result.get("ResponseCode", ""))
    if not response.ok or response_code != "0":
        description = str(result.get("errorMessage") or result.get("ResponseDescription") or "Safaricom rejected the payment request.")
        _mark_payment(payment, MpesaPayment.Status.FAILED, response_code, description)
        return JsonResponse({"error": description}, status=502)

    checkout_id = result.get("CheckoutRequestID")
    merchant_id = result.get("MerchantRequestID")
    if not isinstance(checkout_id, str) or not checkout_id or not isinstance(merchant_id, str) or not merchant_id:
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, response_code, "Safaricom accepted the request without returning request identifiers.")
        return JsonResponse({"error": "Safaricom did not return payment request identifiers. Check payment history."}, status=502)
    payment.checkout_request_id = checkout_id
    payment.merchant_request_id = merchant_id
    payment.status = MpesaPayment.Status.PENDING
    payment.result_code = response_code
    payment.result_description = str(result.get("CustomerMessage") or result.get("ResponseDescription") or "")
    try:
        payment.save(update_fields=(
            "checkout_request_id",
            "merchant_request_id",
            "status",
            "result_code",
            "result_description",
            "updated_at",
        ))
    except IntegrityError:
        logger.exception("Safaricom returned a duplicate M-Pesa request identifier.")
        _mark_payment(payment, MpesaPayment.Status.UNKNOWN, response_code, "Safaricom returned a duplicate request identifier.")
        return JsonResponse({"error": "Could not reconcile the Safaricom request. Check payment history."}, status=502)
    return JsonResponse(_payment_response(payment), status=201)


@require_GET
def mpesa_payment_status(request, payment_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please sign in to view payment status."}, status=401)
    shop = getattr(request.user, "shop_profile", None)
    if shop is None:
        return JsonResponse({"error": "A shop profile is required."}, status=403)
    payment = MpesaPayment.objects.filter(shop=shop, pk=payment_id).select_related("customer").first()
    if payment is None:
        return JsonResponse({"error": "Payment request not found."}, status=404)
    return JsonResponse({
        "id": str(payment.pk),
        "status": payment.status,
        "receipt": payment.receipt_code or "",
        "resultDescription": payment.result_description,
        "balanceAfter": float(payment.balance_after) if payment.balance_after is not None else None,
    })


@csrf_exempt
@require_POST
def mpesa_callback(request):
    expected_token = settings.MPESA_CALLBACK_TOKEN
    supplied_token = request.GET.get("token", "")
    if not expected_token or not secrets.compare_digest(supplied_token, expected_token):
        return JsonResponse({"ResultCode": 1, "ResultDesc": "Unauthorized callback"}, status=403)
    try:
        payload = json.loads(request.body or b"{}")
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"ResultCode": 1, "ResultDesc": "Invalid callback data"}, status=400)

    callback = payload.get("Body", {}).get("stkCallback") if isinstance(payload, dict) else None
    if not isinstance(callback, dict):
        return JsonResponse({"ResultCode": 1, "ResultDesc": "Invalid callback data"}, status=400)
    checkout_id = callback.get("CheckoutRequestID")
    merchant_id = callback.get("MerchantRequestID")
    result_code = callback.get("ResultCode")
    if not isinstance(checkout_id, str) or not checkout_id or result_code is None:
        return JsonResponse({"ResultCode": 1, "ResultDesc": "Callback identifiers are missing"}, status=400)

    with transaction.atomic():
        payment = MpesaPayment.objects.select_for_update().filter(
            checkout_request_id=checkout_id,
        ).first()
        if payment is None:
            logger.warning("Received callback for an unknown M-Pesa checkout request.")
            return JsonResponse({"ResultCode": 1, "ResultDesc": "Unknown payment request"}, status=404)
        if merchant_id != payment.merchant_request_id:
            logger.warning("M-Pesa callback merchant ID did not match the saved request.")
            return JsonResponse({"ResultCode": 1, "ResultDesc": "Request identifiers did not match"}, status=400)
        if payment.status in (MpesaPayment.Status.CONFIRMED, MpesaPayment.Status.FAILED):
            return JsonResponse({"ResultCode": 0, "ResultDesc": "Already processed"})

        result_code = str(result_code)
        result_description = str(callback.get("ResultDesc", ""))[:1000]
        if result_code != "0":
            _mark_payment(payment, MpesaPayment.Status.FAILED, result_code, result_description)
            return JsonResponse({"ResultCode": 0, "ResultDesc": "Failure recorded"})

        metadata = callback.get("CallbackMetadata", {}).get("Item", [])
        if not isinstance(metadata, list):
            return JsonResponse({"ResultCode": 1, "ResultDesc": "Payment metadata is invalid"}, status=400)
        values = {
            item.get("Name"): item.get("Value")
            for item in metadata
            if isinstance(item, dict) and isinstance(item.get("Name"), str)
        }
        try:
            amount = Decimal(str(values.get("Amount")))
            phone = to_international(str(values.get("PhoneNumber", "")))
        except (InvalidOperation, ValueError):
            logger.warning("Successful M-Pesa callback had invalid amount or phone metadata.")
            return JsonResponse({"ResultCode": 1, "ResultDesc": "Payment metadata did not validate"}, status=400)
        receipt = values.get("MpesaReceiptNumber")
        if (
            amount != payment.amount
            or phone != payment.phone
            or not isinstance(receipt, str)
            or not receipt.strip()
        ):
            logger.warning("Successful M-Pesa callback did not match its saved payment request.")
            return JsonResponse({"ResultCode": 1, "ResultDesc": "Payment metadata did not match"}, status=400)
        if MpesaPayment.objects.filter(receipt_code=receipt).exclude(pk=payment.pk).exists():
            logger.warning("M-Pesa receipt was already used by another payment.")
            return JsonResponse({"ResultCode": 1, "ResultDesc": "Duplicate M-Pesa receipt"}, status=400)

        customer = ShopCustomer.objects.select_for_update().get(pk=payment.customer_id, shop=payment.shop)
        if customer.balance < payment.amount:
            _mark_payment(
                payment,
                MpesaPayment.Status.UNKNOWN,
                result_code,
                "Payment confirmed but the customer balance needs reconciliation.",
            )
            logger.error("Confirmed M-Pesa amount exceeds the saved customer balance.")
            return JsonResponse({"ResultCode": 0, "ResultDesc": "Payment requires reconciliation"})
        customer.balance -= payment.amount
        customer.save(update_fields=("balance", "updated_at"))
        payment.status = MpesaPayment.Status.CONFIRMED
        payment.result_code = result_code
        payment.result_description = result_description
        payment.receipt_code = receipt.strip()
        payment.balance_after = customer.balance
        payment.confirmed_at = timezone.now()
        payment.save(update_fields=(
            "status",
            "result_code",
            "result_description",
            "receipt_code",
            "balance_after",
            "confirmed_at",
            "updated_at",
        ))
    return JsonResponse({"ResultCode": 0, "ResultDesc": "Accepted"})
