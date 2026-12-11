from datetime import date
from decimal import Decimal, InvalidOperation
from uuid import UUID

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import CreditSale, MpesaPayment, ShopCustomer
from .risk import assess_customer


COLORS = tuple(ShopCustomer.Color.values)
RISKS = tuple(ShopCustomer.Risk.values)


def _shop_profile(request):
    profile = getattr(request.user, "shop_profile", None)
    if profile is None:
        return None
    return profile


def _decimal(value, *, allow_zero):
    if isinstance(value, bool):
        raise ValueError("Enter a valid amount.")
    try:
        result = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Enter a valid amount.") from None
    if not result.is_finite() or result < 0 or (not allow_zero and result == 0):
        raise ValueError("Enter a positive amount.")
    if result > Decimal("9999999999.99"):
        raise ValueError("The amount is too large.")
    return result.quantize(Decimal("0.01"))


def _date(value):
    if value in (None, ""):
        return None
    if not isinstance(value, str):
        raise ValueError("Enter a valid due date.")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError("Enter a valid due date.") from None


def _created_at(value):
    if isinstance(value, str):
        parsed = parse_datetime(value)
        if parsed:
            return timezone.make_aware(parsed) if timezone.is_naive(parsed) else parsed
    return timezone.now()


def _sale_data(sale):
    return {
        "id": str(sale.pk),
        "customerId": str(sale.customer_id),
        "items": sale.items,
        "amount": float(sale.amount),
        "dueDate": sale.due_date.isoformat() if sale.due_date else "",
        "date": timezone.localtime(sale.created_at).strftime("%d %b"),
        "createdAt": sale.created_at.isoformat(),
    }


def _payment_data(payment):
    return {
        "id": str(payment.pk),
        "customerId": str(payment.customer_id),
        "customerName": payment.customer.name,
        "amount": float(payment.amount),
        "date": timezone.localtime(payment.created_at).strftime("%d %b"),
        "createdAt": payment.created_at.isoformat(),
        "debt": float(payment.balance_after) if payment.balance_after is not None else None,
        "receipt": payment.receipt_code or "",
        "status": payment.status,
        "phone": payment.phone,
        "checkoutRequestId": payment.checkout_request_id or "",
        "merchantRequestId": payment.merchant_request_id,
        "resultDescription": payment.result_description,
    }


def _customer_data(customer):
    assessment = assess_customer(customer)
    activity = [
        {
            "type": "sale",
            "text": sale.items,
            "amount": float(sale.amount),
            "date": timezone.localtime(sale.created_at).strftime("%d %b"),
            "dueDate": sale.due_date.isoformat() if sale.due_date else "",
            "createdAt": sale.created_at.isoformat(),
        }
        for sale in customer.sales.all()
    ]
    activity.extend(
        {
            "type": "payment",
            "text": "M-Pesa repayment",
            "amount": float(payment.amount),
            "date": timezone.localtime(payment.created_at).strftime("%d %b"),
            "createdAt": payment.created_at.isoformat(),
        }
        for payment in customer.payments.filter(status=MpesaPayment.Status.CONFIRMED)
    )
    activity.sort(key=lambda item: item["createdAt"], reverse=True)
    return {
        "id": str(customer.pk),
        "name": customer.name,
        "phone": customer.phone,
        "notes": customer.notes,
        "balance": float(customer.balance),
        "creditLimit": assessment["limit"],
        "risk": assessment["level"],
        "riskAssessment": {
            "level": assessment["level"],
            "score": assessment["score"],
            "limit": assessment["limit"],
            "reasons": assessment["reasons"],
        },
        "lateDays": assessment["overdueDays"],
        "daysUntilDue": assessment["daysUntilDue"],
        "color": customer.color,
        "activity": activity,
    }


def _ledger_data(shop):
    customers = list(
        ShopCustomer.objects.filter(shop=shop)
        .prefetch_related("sales", "payments")
    )
    sales = CreditSale.objects.filter(customer__shop=shop).select_related("customer")
    payments = MpesaPayment.objects.filter(shop=shop).select_related("customer")
    return {
        "customers": [_customer_data(customer) for customer in customers],
        "sales": [_sale_data(sale) for sale in sales],
        "payments": [_payment_data(payment) for payment in payments],
    }


def _valid_customer_fields(data, *, existing=None):
    if not isinstance(data, dict):
        raise ValueError("Customer details are invalid.")
    name = data.get("name", existing.name if existing else "")
    phone = data.get("phone", existing.phone if existing else "")
    notes = data.get("notes", existing.notes if existing else "")
    risk = data.get("risk", existing.risk if existing else ShopCustomer.Risk.RELIABLE)
    credit_limit = data.get(
        "creditLimit",
        existing.credit_limit if existing else Decimal("5000.00"),
    )
    color = data.get("color", existing.color if existing else "")
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 120:
        raise ValueError("Enter a customer name of no more than 120 characters.")
    if not isinstance(phone, str) or len(phone.strip()) > 16:
        raise ValueError("Enter a valid phone number.")
    if not isinstance(notes, str) or len(notes) > 500:
        raise ValueError("Notes must be no more than 500 characters.")
    if risk not in RISKS:
        raise ValueError("Customer risk value is invalid.")
    limit = _decimal(credit_limit, allow_zero=True)
    if color not in COLORS:
        color = COLORS[0]
    return {
        "name": name.strip(),
        "phone": phone.strip(),
        "notes": notes.strip(),
        "risk": risk,
        "credit_limit": limit,
        "color": color,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_ledger(request):
    shop = _shop_profile(request)
    if shop is None:
        return Response({"error": "A shop profile is required."}, status=403)
    return Response(_ledger_data(shop))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def import_legacy_ledger(request):
    shop = _shop_profile(request)
    if shop is None:
        return Response({"error": "A shop profile is required."}, status=403)
    legacy = request.data.get("ledger") if isinstance(request.data, dict) else None
    if not isinstance(legacy, dict) or any(
        not isinstance(legacy.get(key), list) for key in ("customers", "sales", "payments")
    ):
        return Response({"error": "Saved ledger data is invalid."}, status=400)
    if sum(len(legacy[key]) for key in ("customers", "sales", "payments")) > 5000:
        return Response({"error": "Too many saved records to import at once."}, status=400)

    customer_rows = []
    customer_ids = set()
    try:
        for row in legacy["customers"]:
            if not isinstance(row, dict):
                raise ValueError("A saved customer record is invalid.")
            old_id = row.get("id")
            fields = _valid_customer_fields(row)
            if not isinstance(old_id, str) or not old_id or old_id in customer_ids:
                raise ValueError("Saved customer identifiers must be unique.")
            customer_ids.add(old_id)
            fields["balance"] = _decimal(row.get("balance", 0), allow_zero=True)
            fields["credit_limit"] = _decimal(row.get("creditLimit", 5000), allow_zero=True)
            customer_rows.append((old_id, fields))

        sale_rows = []
        for row in legacy["sales"]:
            if not isinstance(row, dict) or row.get("customerId") not in customer_ids:
                raise ValueError("A saved sale refers to a missing customer.")
            items = row.get("items")
            if not isinstance(items, str) or not items.strip() or len(items) > 240:
                raise ValueError("A saved sale description is invalid.")
            sale_rows.append({
                "customer_id": row["customerId"],
                "items": items.strip(),
                "amount": _decimal(row.get("amount"), allow_zero=False),
                "due_date": _date(row.get("dueDate")),
                "created_at": _created_at(row.get("createdAt")),
            })

        payment_rows = []
        for row in legacy["payments"]:
            if not isinstance(row, dict) or row.get("customerId") not in customer_ids:
                raise ValueError("A saved payment refers to a missing customer.")
            receipt_code = str(row.get("receipt", "")).strip() or None
            payment_rows.append({
                "customer_id": row["customerId"],
                "amount": _decimal(row.get("amount"), allow_zero=False),
                "phone": str(row.get("phone", ""))[:16],
                "receipt_code": receipt_code,
                "status": (
                    MpesaPayment.Status.UNKNOWN
                    if receipt_code and receipt_code.upper().startswith("DEMO")
                    else MpesaPayment.Status.CONFIRMED
                ),
                "balance_after": (
                    _decimal(row["debt"], allow_zero=True)
                    if row.get("debt") is not None else None
                ),
                "created_at": _created_at(row.get("createdAt")),
            })
    except ValueError as error:
        return Response({"error": str(error)}, status=400)

    with transaction.atomic():
        if ShopCustomer.objects.filter(shop=shop).exists():
            return Response({"imported": False, "ledger": _ledger_data(shop)})
        customers_by_legacy_id = {}
        for old_id, fields in customer_rows:
            customer = ShopCustomer.objects.create(shop=shop, **fields)
            customers_by_legacy_id[old_id] = customer
        for row in sale_rows:
            customer = customers_by_legacy_id[row.pop("customer_id")]
            CreditSale.objects.create(customer=customer, **row)
        for row in payment_rows:
            customer = customers_by_legacy_id[row.pop("customer_id")]
            MpesaPayment.objects.create(
                shop=shop,
                customer=customer,
                **row,
            )
    return Response({"imported": True, "ledger": _ledger_data(shop)}, status=201)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_customer(request):
    shop = _shop_profile(request)
    if shop is None:
        return Response({"error": "A shop profile is required."}, status=403)
    try:
        fields = _valid_customer_fields(request.data)
    except ValueError as error:
        return Response({"error": str(error)}, status=400)
    fields["color"] = COLORS[ShopCustomer.objects.filter(shop=shop).count() % len(COLORS)]
    customer = ShopCustomer.objects.create(shop=shop, **fields)
    return Response({"customer": _customer_data(customer)}, status=201)


@api_view(["PUT"])
@permission_classes([IsAuthenticated])
def update_customer(request, customer_id):
    shop = _shop_profile(request)
    if shop is None:
        return Response({"error": "A shop profile is required."}, status=403)
    customer = ShopCustomer.objects.filter(shop=shop, pk=customer_id).first()
    if customer is None:
        return Response({"error": "Customer not found."}, status=404)
    try:
        fields = _valid_customer_fields(request.data, existing=customer)
    except ValueError as error:
        return Response({"error": str(error)}, status=400)
    for field, value in fields.items():
        setattr(customer, field, value)
    customer.save()
    return Response({"customer": _customer_data(customer)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_sale(request):
    shop = _shop_profile(request)
    if shop is None:
        return Response({"error": "A shop profile is required."}, status=403)
    data = request.data
    if not isinstance(data, dict):
        return Response({"error": "Sale details are invalid."}, status=400)
    try:
        customer_id = data.get("customerId")
        customer_id = UUID(str(customer_id))
        customer = ShopCustomer.objects.filter(shop=shop, pk=customer_id).first()
        if customer is None:
            raise ValueError("Choose a valid customer.")
        items = data.get("items")
        if not isinstance(items, str) or not items.strip() or len(items) > 240:
            raise ValueError("Enter an item description of no more than 240 characters.")
        amount = _decimal(data.get("amount"), allow_zero=False)
        due_date = _date(data.get("dueDate"))
    except ValueError as error:
        return Response({"error": str(error)}, status=400)

    with transaction.atomic():
        customer = ShopCustomer.objects.select_for_update().get(shop=shop, pk=customer.pk)
        sale = CreditSale.objects.create(
            customer=customer,
            items=items.strip(),
            amount=amount,
            due_date=due_date,
        )
        customer.balance += amount
        customer.save(update_fields=("balance", "updated_at"))
    return Response({
        "sale": _sale_data(sale),
        "customer": _customer_data(customer),
    }, status=201)
