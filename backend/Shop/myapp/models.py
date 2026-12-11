import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone


class ShopProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="shop_profile",
    )
    shop_name = models.CharField(max_length=120)
    owner_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=16, unique=True)
    location = models.CharField(max_length=180)
    mpesa_number = models.CharField(max_length=16, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.shop_name


class ShopCustomer(models.Model):
    class Risk(models.TextChoices):
        RELIABLE = "reliable", "Reliable"
        CAREFUL = "careful", "Be careful"
        RISKY = "risky", "Risky"

    class Color(models.TextChoices):
        MINT = "mint", "Mint"
        PEACH = "peach", "Peach"
        LAVENDER = "lavender", "Lavender"
        BLUE = "blue", "Blue"
        ROSE = "rose", "Rose"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    shop = models.ForeignKey(ShopProfile, on_delete=models.CASCADE, related_name="customers")
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=16, blank=True)
    notes = models.CharField(max_length=500, blank=True)
    balance = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    credit_limit = models.DecimalField(max_digits=12, decimal_places=2, default=5000)
    risk = models.CharField(max_length=12, choices=Risk.choices, default=Risk.RELIABLE)
    color = models.CharField(max_length=12, choices=Color.choices, default=Color.MINT)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.CheckConstraint(condition=Q(balance__gte=0), name="customer_balance_nonnegative"),
            models.CheckConstraint(condition=Q(credit_limit__gte=0), name="customer_credit_limit_nonnegative"),
        ]

    def __str__(self):
        return self.name


class CreditSale(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    customer = models.ForeignKey(ShopCustomer, on_delete=models.CASCADE, related_name="sales")
    items = models.CharField(max_length=240)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    due_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="credit_sale_amount_positive"),
        ]

    def __str__(self):
        return f"{self.customer.name}: {self.amount}"


class MpesaPayment(models.Model):
    class Status(models.TextChoices):
        INITIATING = "initiating", "Initiating"
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        FAILED = "failed", "Failed"
        UNKNOWN = "unknown", "Unknown"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    shop = models.ForeignKey(ShopProfile, on_delete=models.CASCADE, related_name="mpesa_payments")
    customer = models.ForeignKey(ShopCustomer, on_delete=models.CASCADE, related_name="payments")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    phone = models.CharField(max_length=16)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.INITIATING)
    idempotency_key = models.CharField(max_length=80, blank=True)
    checkout_request_id = models.CharField(max_length=128, null=True, blank=True, unique=True)
    merchant_request_id = models.CharField(max_length=128, blank=True)
    receipt_code = models.CharField(max_length=64, null=True, blank=True, unique=True)
    result_code = models.CharField(max_length=32, blank=True)
    result_description = models.TextField(blank=True)
    balance_after = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="mpesa_payment_amount_positive"),
            models.UniqueConstraint(
                fields=("shop", "idempotency_key"),
                condition=~Q(idempotency_key=""),
                name="unique_shop_payment_idempotency_key",
            ),
        ]
