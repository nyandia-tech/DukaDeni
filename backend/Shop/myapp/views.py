import json
import re

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from django.conf import settings
from rest_framework.decorators import api_view
from rest_framework.decorators import permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import ShopProfile
from . import sms


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def send_reminders(request):
    items = request.data.get("items") if isinstance(request.data, dict) else None
    if not isinstance(items, list) or not items:
        return Response({"error": "Provide at least one reminder to send."}, status=400)
    if len(items) > 100:
        return Response({"error": "Send no more than 100 reminders at a time."}, status=400)

    reminders = []
    for index, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            return Response({"error": f"Reminder {index} is invalid."}, status=400)

        name = item.get("name")
        phone = item.get("phone")
        message = item.get("message")
        if not isinstance(name, str) or not name.strip():
            return Response({"error": f"Reminder {index} needs a customer name."}, status=400)
        if not isinstance(phone, str):
            return Response({"error": f"Reminder {index} needs a valid phone number."}, status=400)
        try:
            phone = sms.to_international(phone)
        except ValueError as error:
            return Response({"error": f"Reminder {index}: {error}"}, status=400)
        if not isinstance(message, str) or not message.strip() or len(message) > 1600:
            return Response(
                {"error": f"Reminder {index} needs a message of 1–1600 characters."},
                status=400,
            )
        reminders.append((name.strip(), phone, message.strip()))

    sent, failed = 0, []
    for name, phone, message in reminders:
        result = sms.send_sms(phone, message)
        if result["ok"]:
            sent += 1
        else:
            failed.append({"name": name, "error": result["error"]})
    return Response({"sent": sent, "failed": failed, "sandbox": settings.AT_USERNAME == "sandbox"})


User = get_user_model()


def _json_body(request):
    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    return body if isinstance(body, dict) else None


def _normalize_phone(value):
    if not isinstance(value, str):
        return None
    phone = re.sub(r"[\s()-]", "", value)
    if re.fullmatch(r"0[17]\d{8}", phone):
        phone = f"+254{phone[1:]}"
    elif re.fullmatch(r"[17]\d{8}", phone):
        phone = f"+254{phone}"
    if not re.fullmatch(r"\+254[17]\d{8}", phone):
        return None
    return phone


def _user_payload(user):
    profile = user.shop_profile
    return {
        "id": user.pk,
        "phone": profile.phone,
        "ownerName": profile.owner_name,
        "shopName": profile.shop_name,
        "location": profile.location,
        "mpesaNumber": profile.mpesa_number,
    }


@require_GET
@ensure_csrf_cookie
def auth_session(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False})
    return JsonResponse({"authenticated": True, "user": _user_payload(request.user)})


@require_POST
def register_shop(request):
    body = _json_body(request)
    if body is None:
        return JsonResponse({"error": "Please send valid form details."}, status=400)

    shop_name = str(body.get("shopName", "")).strip()
    owner_name = str(body.get("ownerName", "")).strip()
    location = str(body.get("location", "")).strip()
    phone = _normalize_phone(body.get("phone"))
    password = body.get("password")

    if not shop_name or not owner_name or not location or not phone:
        return JsonResponse(
            {"error": "Enter a shop name, owner name, valid Kenyan phone number, and location."},
            status=400,
        )
    if len(shop_name) > 120 or len(owner_name) > 120 or len(location) > 180:
        return JsonResponse({"error": "One or more details are too long."}, status=400)
    if not isinstance(password, str):
        return JsonResponse({"error": "Enter a password with at least 8 characters."}, status=400)

    candidate = User(username=phone, first_name=owner_name)
    try:
        validate_password(password, user=candidate)
    except ValidationError as error:
        return JsonResponse({"error": " ".join(error.messages)}, status=400)

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=phone,
                first_name=owner_name,
                password=password,
            )
            ShopProfile.objects.create(
                user=user,
                shop_name=shop_name,
                owner_name=owner_name,
                phone=phone,
                location=location,
                mpesa_number=phone,
            )
    except IntegrityError:
        return JsonResponse(
            {"error": "An account with this phone number already exists. Please sign in."},
            status=409,
        )

    login(request, user)
    return JsonResponse({"authenticated": True, "user": _user_payload(user)}, status=201)


@require_POST
def sign_in(request):
    body = _json_body(request)
    if body is None:
        return JsonResponse({"error": "Please enter your phone number and password."}, status=400)

    phone = _normalize_phone(body.get("phone"))
    password = body.get("password")
    if phone is None or not isinstance(password, str) or not password:
        return JsonResponse({"error": "Enter a valid phone number and password."}, status=400)

    user = authenticate(request, username=phone, password=password)
    if user is None:
        return JsonResponse({"error": "That phone number and password do not match."}, status=400)
    if not hasattr(user, "shop_profile"):
        return JsonResponse({"error": "This account does not have shop details. Please contact support."}, status=409)

    login(request, user)
    return JsonResponse({"authenticated": True, "user": _user_payload(user)})


@require_POST
def sign_out(request):
    logout(request)
    return JsonResponse({"authenticated": False})


@require_POST
def update_shop(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Please sign in again to update your shop."}, status=401)

    body = _json_body(request)
    if body is None:
        return JsonResponse({"error": "Please send valid shop details."}, status=400)

    shop_name = str(body.get("shopName", "")).strip()
    owner_name = str(body.get("ownerName", "")).strip()
    location = str(body.get("location", "")).strip()
    mpesa_number = _normalize_phone(body.get("mpesaNumber"))
    if not shop_name or not owner_name or not location or not mpesa_number:
        return JsonResponse(
            {"error": "Enter a shop name, owner name, location, and valid M-Pesa number."},
            status=400,
        )
    if len(shop_name) > 120 or len(owner_name) > 120 or len(location) > 180:
        return JsonResponse({"error": "One or more details are too long."}, status=400)

    with transaction.atomic():
        profile = request.user.shop_profile
        profile.shop_name = shop_name
        profile.owner_name = owner_name
        profile.location = location
        profile.mpesa_number = mpesa_number
        profile.save(update_fields=("shop_name", "owner_name", "location", "mpesa_number"))
        request.user.first_name = owner_name
        request.user.save(update_fields=("first_name",))
    return JsonResponse({"user": _user_payload(request.user)})
