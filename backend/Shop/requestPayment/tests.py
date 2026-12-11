import json
from unittest.mock import Mock, patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings

from myapp.models import MpesaPayment, ShopCustomer, ShopProfile


class MpesaPaymentTests(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_user(
            username="+254711111111",
            password="SecurePassword!123",
        )
        self.shop = ShopProfile.objects.create(
            user=user,
            shop_name="Asha Shop",
            owner_name="Asha",
            phone="+254711111111",
            location="Nairobi",
        )
        self.customer = ShopCustomer.objects.create(
            shop=self.shop,
            name="Mary",
            phone="+254712345678",
            balance=1200,
        )
        self.client.force_login(user)

    def post_json(self, path, payload, **kwargs):
        return self.client.post(
            path,
            data=json.dumps(payload),
            content_type="application/json",
            **kwargs,
        )

    def payment_request(self, amount=1200, key=None):
        return {
            "phone": "0712 345 678",
            "amount": amount,
            "customerId": str(self.customer.pk),
            "idempotencyKey": key or str(uuid4()),
        }

    @override_settings(
        MPESA_ENVIRONMENT="sandbox",
        MPESA_CONSUMER_KEY="test-key",
        MPESA_CONSUMER_SECRET="test-secret",
        MPESA_SHORTCODE="123456",
        MPESA_PASSKEY="test-passkey",
        MPESA_CALLBACK_URL="https://example.test/api/mpesa/callback/",
        MPESA_CALLBACK_TOKEN="test-callback",
    )
    @patch("requestPayment.views.requests.post")
    @patch("requestPayment.views.requests.get")
    def test_payment_endpoint_saves_successful_stk_push_as_pending(self, get_token, send_push):
        token_response = Mock(ok=True)
        token_response.json.return_value = {"access_token": "test-token"}
        get_token.return_value = token_response

        push_response = Mock(ok=True)
        push_response.json.return_value = {
            "ResponseCode": "0",
            "CustomerMessage": "Success. Request accepted for processing",
            "CheckoutRequestID": "ws_CO_test",
            "MerchantRequestID": "29115-34620561-1",
        }
        send_push.return_value = push_response

        response = self.post_json("/api/mpesa/pay/", self.payment_request())

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["paymentStatus"], MpesaPayment.Status.PENDING)
        payment = MpesaPayment.objects.get(pk=response.json()["paymentId"])
        self.assertEqual(payment.checkout_request_id, "ws_CO_test")
        self.assertEqual(payment.customer_id, self.customer.pk)
        self.assertEqual(payment.amount, 1200)
        self.assertEqual(payment.phone, "+254712345678")
        self.assertEqual(self.customer.__class__.objects.get(pk=self.customer.pk).balance, 1200)
        sent_payload = send_push.call_args.kwargs["json"]
        self.assertEqual(sent_payload["PartyA"], "254712345678")
        self.assertEqual(sent_payload["Amount"], 1200)
        self.assertIn("token=test-callback", sent_payload["CallBackURL"])

    @override_settings(
        MPESA_ENVIRONMENT="sandbox",
        MPESA_CONSUMER_KEY="test-key",
        MPESA_CONSUMER_SECRET="test-secret",
        MPESA_SHORTCODE="123456",
        MPESA_PASSKEY="test-passkey",
        MPESA_CALLBACK_URL="https://example.test/api/mpesa/callback/",
        MPESA_CALLBACK_TOKEN="test-callback",
    )
    @patch("requestPayment.views.requests.post")
    @patch("requestPayment.views.requests.get")
    def test_idempotent_retry_does_not_send_a_second_stk_push(self, get_token, send_push):
        token_response = Mock(ok=True)
        token_response.json.return_value = {"access_token": "test-token"}
        get_token.return_value = token_response
        push_response = Mock(ok=True)
        push_response.json.return_value = {
            "ResponseCode": "0",
            "CheckoutRequestID": "ws_CO_once",
            "MerchantRequestID": "merchant_once",
        }
        send_push.return_value = push_response
        request = self.payment_request(key=str(uuid4()))

        first = self.post_json("/api/mpesa/pay/", request)
        second = self.post_json("/api/mpesa/pay/", request)

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.json()["paymentId"], second.json()["paymentId"])
        send_push.assert_called_once()

    def test_stk_push_requires_a_signed_in_shop(self):
        self.client.logout()

        response = self.post_json("/api/mpesa/pay/", self.payment_request())

        self.assertEqual(response.status_code, 401)

    def test_pending_requests_reserve_balance_against_overpayment(self):
        MpesaPayment.objects.create(
            shop=self.shop,
            customer=self.customer,
            amount=800,
            phone="+254712345678",
            status=MpesaPayment.Status.PENDING,
            checkout_request_id="existing-checkout",
            merchant_request_id="existing-merchant",
        )

        response = self.post_json("/api/mpesa/pay/", self.payment_request(amount=500))

        self.assertEqual(response.status_code, 400)
        self.assertEqual(MpesaPayment.objects.count(), 1)

    def create_pending_payment(self):
        return MpesaPayment.objects.create(
            shop=self.shop,
            customer=self.customer,
            amount=500,
            phone="+254712345678",
            status=MpesaPayment.Status.PENDING,
            checkout_request_id="checkout-callback",
            merchant_request_id="merchant-callback",
        )

    def callback_payload(self, **metadata_overrides):
        metadata = {
            "Amount": 500,
            "MpesaReceiptNumber": "QAB123XYZ",
            "PhoneNumber": 254712345678,
        }
        metadata.update(metadata_overrides)
        return {
            "Body": {
                "stkCallback": {
                    "MerchantRequestID": "merchant-callback",
                    "CheckoutRequestID": "checkout-callback",
                    "ResultCode": 0,
                    "ResultDesc": "The service request is processed successfully.",
                    "CallbackMetadata": {
                        "Item": [{"Name": key, "Value": value} for key, value in metadata.items()]
                    },
                }
            }
        }

    @override_settings(MPESA_CALLBACK_TOKEN="test-callback")
    def test_valid_callback_confirms_payment_and_updates_balance_once(self):
        payment = self.create_pending_payment()
        callback = self.callback_payload()

        response = self.post_json(
            "/api/mpesa/callback/?token=test-callback",
            callback,
        )
        duplicate = self.post_json(
            "/api/mpesa/callback/?token=test-callback",
            callback,
        )

        payment.refresh_from_db()
        self.customer.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(payment.status, MpesaPayment.Status.CONFIRMED)
        self.assertEqual(payment.receipt_code, "QAB123XYZ")
        self.assertEqual(payment.balance_after, 700)
        self.assertEqual(self.customer.balance, 700)

    @override_settings(MPESA_CALLBACK_TOKEN="test-callback")
    def test_failed_or_mismatched_callback_never_reduces_balance(self):
        payment = self.create_pending_payment()
        failed_callback = {
            "Body": {
                "stkCallback": {
                    "MerchantRequestID": "merchant-callback",
                    "CheckoutRequestID": "checkout-callback",
                    "ResultCode": 1032,
                    "ResultDesc": "Request cancelled by user.",
                }
            }
        }
        failed_response = self.post_json(
            "/api/mpesa/callback/?token=test-callback",
            failed_callback,
        )
        payment.refresh_from_db()
        self.assertEqual(failed_response.status_code, 200)
        self.assertEqual(payment.status, MpesaPayment.Status.FAILED)
        self.assertEqual(ShopCustomer.objects.get(pk=self.customer.pk).balance, 1200)

        payment.status = MpesaPayment.Status.PENDING
        payment.save(update_fields=("status",))
        invalid_response = self.post_json(
            "/api/mpesa/callback/?token=test-callback",
            self.callback_payload(Amount=400),
        )
        payment.refresh_from_db()
        self.assertEqual(invalid_response.status_code, 400)
        self.assertEqual(payment.status, MpesaPayment.Status.PENDING)
        self.assertEqual(ShopCustomer.objects.get(pk=self.customer.pk).balance, 1200)

    @override_settings(MPESA_CALLBACK_TOKEN="test-callback")
    def test_callback_requires_secret_token(self):
        self.create_pending_payment()

        response = self.post_json("/api/mpesa/callback/", self.callback_payload())

        self.assertEqual(response.status_code, 403)


class MpesaStatusTests(TestCase):
    def test_payment_status_is_visible_only_to_owning_shop(self):
        user = get_user_model().objects.create_user(username="+254711111111")
        shop = ShopProfile.objects.create(
            user=user,
            shop_name="Asha Shop",
            owner_name="Asha",
            phone="+254711111111",
            location="Nairobi",
        )
        customer = ShopCustomer.objects.create(shop=shop, name="Mary")
        payment = MpesaPayment.objects.create(
            shop=shop,
            customer=customer,
            amount=100,
            phone="+254712345678",
        )
        client = Client()
        client.force_login(user)

        response = client.get(f"/api/mpesa/status/{payment.pk}/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], MpesaPayment.Status.INITIATING)
