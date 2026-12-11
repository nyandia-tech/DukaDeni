import logging
import re

import africastalking
from django.conf import settings

logger = logging.getLogger(__name__)


def to_international(phone):
    phone = str(phone).strip()
    if not re.fullmatch(r"\+?[\d\s()-]+", phone):
        raise ValueError("Enter a valid Kenyan mobile number.")
    digits = "".join(ch for ch in phone if ch.isdigit())
    if digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 9 and digits[0] in "17":
        digits = "254" + digits
    if len(digits) != 12 or not digits.startswith(("2547", "2541")):
        raise ValueError("Enter a valid Kenyan mobile number.")
    return f"+{digits}"


def send_sms(phone, message):
    if not settings.AT_API_KEY:
        return {"ok": False, "error": "SMS is not set up yet."}
    try:
        africastalking.initialize(settings.AT_USERNAME, settings.AT_API_KEY)
        response = africastalking.SMS.send(
            message, [to_international(phone)], settings.AT_SENDER_ID or None
        )
        recipients = response.get("SMSMessageData", {}).get("Recipients", [])
        status = recipients[0].get("status") if recipients else None
        if status == "Success":
            return {"ok": True, "error": ""}
        return {"ok": False, "error": status or "The SMS provider did not confirm delivery."}
    except Exception:
        logger.exception("Could not send SMS through Africa's Talking.")
        return {"ok": False, "error": "The SMS provider could not send the message."}