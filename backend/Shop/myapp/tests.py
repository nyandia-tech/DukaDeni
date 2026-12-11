import json
from datetime import datetime, time, timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from .models import CreditSale, MpesaPayment, ShopCustomer, ShopProfile
from .risk import risk_assessment
from .sms import to_international


class ShopAuthenticationTests(TestCase):
    def setUp(self):
        self.details = {
            "shopName": "Mama Asha Duka",
            "ownerName": "Asha Mwangi",
            "phone": "0712 345 678",
            "location": "Gikomba Market, Nairobi",
            "password": "KenyaShop!842",
        }

    def post_json(self, path, payload):
        return self.client.post(
            path,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_registration_saves_shop_and_hashed_password(self):
        response = self.post_json("/api/auth/register/", self.details)

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["authenticated"])
        user = get_user_model().objects.get(username="+254712345678")
        self.assertTrue(user.check_password(self.details["password"]))
        self.assertEqual(user.shop_profile.shop_name, "Mama Asha Duka")
        self.assertEqual(user.shop_profile.owner_name, "Asha Mwangi")
        self.assertEqual(user.shop_profile.phone, "+254712345678")

    def test_registration_accepts_number_entered_after_country_prefix(self):
        details = {**self.details, "phone": "712 345 678"}

        response = self.post_json("/api/auth/register/", details)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["user"]["phone"], "+254712345678")

    def test_duplicate_phone_does_not_create_another_account(self):
        self.post_json("/api/auth/register/", self.details)
        response = self.post_json("/api/auth/register/", self.details)

        self.assertEqual(response.status_code, 409)
        self.assertEqual(get_user_model().objects.count(), 1)
        self.assertEqual(ShopProfile.objects.count(), 1)

    def test_login_accepts_local_phone_format_and_creates_session(self):
        self.post_json("/api/auth/register/", self.details)
        self.client.post("/api/auth/logout/")

        response = self.post_json(
            "/api/auth/login/",
            {"phone": "0712 345 678", "password": self.details["password"]},
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["authenticated"])
        self.assertEqual(response.json()["user"]["shopName"], "Mama Asha Duka")

    def test_invalid_registration_is_not_saved(self):
        details = {**self.details, "phone": "123", "password": "weak"}
        response = self.post_json("/api/auth/register/", details)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(get_user_model().objects.count(), 0)
        self.assertEqual(ShopProfile.objects.count(), 0)

    def test_shop_settings_are_saved_to_the_authenticated_account(self):
        self.post_json("/api/auth/register/", self.details)

        response = self.post_json(
            "/api/auth/shop/",
            {
                "shopName": "Asha's Fresh Shop",
                "ownerName": "Asha Mwangi",
                "location": "Westlands, Nairobi",
                "mpesaNumber": "0712345678",
            },
        )

        self.assertEqual(response.status_code, 200)
        profile = ShopProfile.objects.get(phone="+254712345678")
        self.assertEqual(profile.shop_name, "Asha's Fresh Shop")
        self.assertEqual(profile.location, "Westlands, Nairobi")
        self.assertEqual(profile.mpesa_number, "+254712345678")
        self.assertEqual(profile.user.first_name, "Asha Mwangi")

    def test_shop_settings_require_a_valid_mpesa_number(self):
        self.post_json("/api/auth/register/", self.details)

        response = self.post_json(
            "/api/auth/shop/",
            {
                "shopName": "Mama Asha Duka",
                "ownerName": "Asha Mwangi",
                "location": "Gikomba",
                "mpesaNumber": "123",
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            ShopProfile.objects.get(phone="+254712345678").location,
            "Gikomba Market, Nairobi",
        )

    def test_registration_works_with_a_csrf_cookie(self):
        from django.test import Client

        client = Client(enforce_csrf_checks=True)
        csrf_response = client.get("/api/auth/session/")
        csrf_token = csrf_response.cookies["csrftoken"].value

        response = client.post(
            "/api/auth/register/",
            data=json.dumps(self.details),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
            HTTP_ORIGIN="http://localhost:5173",
        )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["authenticated"])


class SMSReminderTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="+254712345678",
            password="SecurePassword!123",
        )
        self.client.force_login(self.user)
        self.payload = {
            "items": [
                {
                    "name": "Asha",
                    "phone": "0712 345 678",
                    "message": "A polite payment reminder.",
                }
            ]
        }

    @override_settings(AT_USERNAME="sandbox")
    @patch("myapp.views.sms.send_sms", return_value={"ok": True, "error": ""})
    def test_sends_reminder_to_normalized_customer_number(self, send_sms):
        response = self.client.post(
            "/api/reminders/send/",
            data=json.dumps(self.payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"sent": 1, "failed": [], "sandbox": True})
        send_sms.assert_called_once_with("+254712345678", "A polite payment reminder.")

    @patch("myapp.views.sms.send_sms")
    def test_invalid_item_prevents_entire_batch_from_sending(self, send_sms):
        payload = {
            "items": self.payload["items"] + [
                {"name": "Invalid", "phone": "not-a-phone", "message": "Reminder"}
            ]
        }
        response = self.client.post(
            "/api/reminders/send/",
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        send_sms.assert_not_called()

    def test_sending_reminders_requires_sign_in(self):
        self.client.logout()

        response = self.client.post(
            "/api/reminders/send/",
            data=json.dumps(self.payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)


class SMSPhoneFormattingTests(TestCase):
    def test_converts_local_and_country_prefixed_numbers(self):
        self.assertEqual(to_international("0712 345 678"), "+254712345678")
        self.assertEqual(to_international("+254 712-345-678"), "+254712345678")

    def test_rejects_non_kenyan_or_malformed_numbers(self):
        with self.assertRaises(ValueError):
            to_international("not-a-phone")
        with self.assertRaises(ValueError):
            to_international("254312345678")


class LedgerAPITests(TestCase):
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
        self.client.force_login(user)

    def post_json(self, path, payload):
        return self.client.post(
            path,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def create_customer(self, name="Mary"):
        response = self.post_json(
            "/api/customers/",
            {"name": name, "phone": "+254712345678", "notes": ""},
        )
        self.assertEqual(response.status_code, 201)
        return response.json()["customer"]

    def create_risk_sale(self, customer, amount, due_date, created_at):
        return CreditSale.objects.create(
            customer=customer,
            items="Shop goods",
            amount=amount,
            due_date=due_date,
            created_at=created_at,
        )

    def create_confirmed_repayment(self, customer, amount, confirmed_at):
        return MpesaPayment.objects.create(
            shop=self.shop,
            customer=customer,
            amount=amount,
            phone=customer.phone,
            status=MpesaPayment.Status.CONFIRMED,
            created_at=confirmed_at,
            confirmed_at=confirmed_at,
        )

    @staticmethod
    def at_noon(day):
        return timezone.make_aware(datetime.combine(day, time(12, 0)))

    def test_customer_and_credit_sale_are_persisted_with_updated_balance(self):
        customer = self.create_customer()

        response = self.post_json(
            "/api/sales/",
            {
                "customerId": customer["id"],
                "items": "Rice and cooking oil",
                "amount": 350,
                "dueDate": "2026-12-20",
            },
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["customer"]["balance"], 350)
        ledger = self.client.get("/api/ledger/").json()
        self.assertEqual(len(ledger["customers"]), 1)
        self.assertEqual(len(ledger["sales"]), 1)
        self.assertEqual(ledger["sales"][0]["customerId"], customer["id"])
        self.assertEqual(ShopCustomer.objects.get(pk=customer["id"]).balance, 350)

    def test_legacy_browser_ledger_imports_once_and_preserves_history(self):
        legacy = {
            "customers": [
                {
                    "id": "c123",
                    "name": "Mary",
                    "phone": "+254712345678",
                    "notes": "",
                    "balance": 180,
                    "risk": "reliable",
                    "creditLimit": 5000,
                    "color": "peach",
                }
            ],
            "sales": [
                {
                    "id": "s123",
                    "customerId": "c123",
                    "items": "Sugar",
                    "amount": 180,
                    "dueDate": "",
                    "createdAt": "2026-12-01T10:00:00.000Z",
                }
            ],
            "payments": [],
        }

        response = self.post_json("/api/ledger/import/", {"ledger": legacy})

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["imported"])
        self.assertEqual(response.json()["ledger"]["customers"][0]["balance"], 180)
        self.assertEqual(len(response.json()["ledger"]["sales"]), 1)

        legacy["customers"][0]["balance"] = 900
        repeat = self.post_json("/api/ledger/import/", {"ledger": legacy})

        self.assertEqual(repeat.status_code, 200)
        self.assertFalse(repeat.json()["imported"])
        self.assertEqual(repeat.json()["ledger"]["customers"][0]["balance"], 180)
        self.assertEqual(CreditSale.objects.count(), 1)
        self.assertEqual(MpesaPayment.objects.count(), 0)

    def test_legacy_demo_receipts_are_not_treated_as_confirmed_payments(self):
        legacy = {
            "customers": [{
                "id": "c123",
                "name": "Mary",
                "phone": "+254712345678",
                "balance": 0,
            }],
            "sales": [],
            "payments": [{
                "customerId": "c123",
                "amount": 100,
                "receipt": "DEMO-12345",
                "debt": 0,
            }],
        }

        response = self.post_json("/api/ledger/import/", {"ledger": legacy})

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.json()["ledger"]["payments"][0]["status"],
            MpesaPayment.Status.UNKNOWN,
        )

    def test_sales_cannot_access_another_shop_customer(self):
        customer = ShopCustomer.objects.create(
            shop=ShopProfile.objects.create(
                user=get_user_model().objects.create_user(
                    username="+254722222222",
                    password="SecurePassword!123",
                ),
                shop_name="Other Shop",
                owner_name="Other",
                phone="+254722222222",
                location="Nairobi",
            ),
            name="Other customer",
        )

        response = self.post_json(
            "/api/sales/",
            {"customerId": str(customer.pk), "items": "Bread", "amount": 20, "dueDate": ""},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(CreditSale.objects.count(), 0)

    def test_risk_assessments_for_four_customer_histories(self):
        today = timezone.localdate()

        on_time = self.create_customer("On time")
        due_date = today - timedelta(days=2)
        self.create_risk_sale(
            ShopCustomer.objects.get(pk=on_time["id"]),
            100,
            due_date,
            self.at_noon(due_date - timedelta(days=10)),
        )
        self.create_confirmed_repayment(
            ShopCustomer.objects.get(pk=on_time["id"]),
            100,
            self.at_noon(due_date),
        )

        late = self.create_customer("Usually late")
        due_date = today - timedelta(days=12)
        self.create_risk_sale(
            ShopCustomer.objects.get(pk=late["id"]),
            100,
            due_date,
            self.at_noon(due_date - timedelta(days=10)),
        )
        self.create_confirmed_repayment(
            ShopCustomer.objects.get(pk=late["id"]),
            100,
            self.at_noon(due_date + timedelta(days=6)),
        )

        overdue = self.create_customer("Currently overdue")
        overdue_customer = ShopCustomer.objects.get(pk=overdue["id"])
        past_due_date = today - timedelta(days=30)
        self.create_risk_sale(
            overdue_customer,
            100,
            past_due_date,
            self.at_noon(past_due_date - timedelta(days=10)),
        )
        self.create_confirmed_repayment(
            overdue_customer,
            100,
            self.at_noon(past_due_date + timedelta(days=6)),
        )
        self.create_risk_sale(
            overdue_customer,
            3500,
            today - timedelta(days=10),
            self.at_noon(today - timedelta(days=20)),
        )
        MpesaPayment.objects.create(
            shop=self.shop,
            customer=overdue_customer,
            amount=3500,
            phone=overdue_customer.phone,
            status=MpesaPayment.Status.PENDING,
            created_at=self.at_noon(today - timedelta(days=5)),
        )
        overdue_customer.balance = 3500
        overdue_customer.save(update_fields=("balance",))

        new_customer = self.create_customer("New")
        assessments = {
            customer["name"]: customer["riskAssessment"]
            for customer in self.client.get("/api/ledger/").json()["customers"]
        }

        self.assertEqual(
            assessments["On time"],
            {
                "level": "reliable",
                "score": 100,
                "limit": 3000,
                "reasons": ["Always pays on time"],
            },
        )
        self.assertEqual(assessments["Usually late"]["level"], "careful")
        self.assertEqual(assessments["Usually late"]["score"], 56)
        self.assertEqual(assessments["Usually late"]["limit"], 1500)
        self.assertEqual(assessments["Currently overdue"]["level"], "risky")
        self.assertEqual(assessments["Currently overdue"]["score"], 16)
        self.assertEqual(assessments["New"]["level"], "new")
        self.assertIsNone(assessments["New"]["score"])
        self.assertEqual(assessments["New"]["limit"], 1000)
        self.assertEqual(assessments["New"]["reasons"], ["No history yet"])

    def test_risk_assessment_formula_preserves_the_requested_new_customer_result(self):
        self.assertEqual(
            risk_assessment([], 0, 0),
            {"level": "new", "score": None, "limit": 1000, "reasons": ["No history yet"]},
        )

    def test_customer_20_days_overdue_is_risky_with_score_49(self):
        self.assertEqual(risk_assessment([], 10, 1000)["level"], "careful")
        self.assertEqual(risk_assessment([], 14, 1000)["level"], "risky")
        self.assertEqual(risk_assessment([], 14, 1000)["score"], 49)

        today = timezone.localdate()
        customer = self.create_customer("Twenty days overdue")
        sale_customer = ShopCustomer.objects.get(pk=customer["id"])
        self.create_risk_sale(
            sale_customer,
            1000,
            today - timedelta(days=20),
            self.at_noon(today - timedelta(days=30)),
        )
        sale_customer.balance = 1000
        sale_customer.save(update_fields=("balance",))

        customer_data = next(
            item for item in self.client.get("/api/ledger/").json()["customers"]
            if item["id"] == customer["id"]
        )

        self.assertEqual(
            customer_data["riskAssessment"],
            {
                "level": "risky",
                "score": 49,
                "limit": 500,
                "reasons": ["Now 20 days overdue"],
            },
        )
