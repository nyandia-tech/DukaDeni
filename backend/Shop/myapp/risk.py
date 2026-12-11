from datetime import date

from django.utils import timezone

from .models import MpesaPayment


def risk_assessment(days_late_list, overdue_days, balance):
    # Customers without repayment history and debt start at the entry limit.
    if not days_late_list and balance == 0:
        return {"level": "new", "score": None, "limit": 1000, "reasons": ["No history yet"]}
    # Average lateness reduces the score, with a maximum penalty of 40 points.
    avg_late = sum(days_late_list) / len(days_late_list) if days_late_list else 0
    # The share of late repayments adds a separate penalty, capped by its formula.
    late_share = (sum(1 for d in days_late_list if d > 0) / len(days_late_list)) if days_late_list else 0
    score = 100
    score -= min(40, avg_late * 4)
    # Current overdue days reduce the score by up to 30 points.
    score -= min(30, overdue_days * 3)
    # More frequent late repayments reduce the score by up to 20 points.
    score -= late_share * 20
    # A balance above KES 3,000 receives an additional penalty.
    if balance > 3000:
        score -= 10
    # A debt overdue by at least 14 days is always risky, capped at score 49.
    if overdue_days >= 14:
        score = min(score, 49)
    level = "reliable" if score >= 75 else "careful" if score >= 50 else "risky"
    # Each scored level maps to its fixed suggested credit limit.
    limit = {"reliable": 3000, "careful": 1500, "risky": 500}[level]
    reasons = []
    # Explain a recurring delay when average lateness reaches one day.
    if avg_late >= 1:
        reasons.append(f"Usually pays {round(avg_late)} days late")
    # Explain any current overdue balance.
    if overdue_days > 0:
        reasons.append(f"Now {overdue_days} days overdue")
    # Use a positive explanation when there are no late-payment reasons.
    if not reasons:
        reasons.append("Always pays on time")
    return {"level": level, "score": round(score), "limit": limit, "reasons": reasons}


def customer_risk_inputs(customer, today=None):
    today = today or timezone.localdate()
    events = [
        (sale.created_at, 0, sale)
        for sale in customer.sales.all()
    ]
    events.extend(
        (payment.confirmed_at or payment.created_at, 1, payment)
        for payment in customer.payments.filter(status=MpesaPayment.Status.CONFIRMED)
    )
    events.sort(key=lambda event: (event[0], event[1], str(event[2].pk)))

    unpaid_sales = []
    days_late_list = []
    for event_at, event_type, record in events:
        if event_type == 0:
            unpaid_sales.append({
                "sale": record,
                "remaining": record.amount,
            })
            unpaid_sales.sort(key=lambda debt: (
                debt["sale"].due_date is None,
                debt["sale"].due_date or date.max,
                debt["sale"].created_at,
                str(debt["sale"].pk),
            ))
            continue

        remaining_payment = record.amount
        for debt in unpaid_sales:
            if remaining_payment <= 0:
                break
            if debt["remaining"] <= 0:
                continue
            applied = min(debt["remaining"], remaining_payment)
            debt["remaining"] -= applied
            remaining_payment -= applied
            if debt["remaining"] == 0 and debt["sale"].due_date:
                paid_date = timezone.localdate(event_at)
                days_late_list.append(max(0, (paid_date - debt["sale"].due_date).days))

    open_sales = [
        debt for debt in unpaid_sales
        if debt["remaining"] > 0 and customer.balance > 0 and debt["sale"].due_date
    ]
    oldest_unpaid_due_date = open_sales[0]["sale"].due_date if open_sales else None
    overdue_days = max(0, (today - oldest_unpaid_due_date).days) if oldest_unpaid_due_date else 0
    days_until_due = (oldest_unpaid_due_date - today).days if oldest_unpaid_due_date else None
    return {
        "days_late_list": days_late_list,
        "overdue_days": overdue_days,
        "balance": customer.balance,
        "days_until_due": days_until_due,
    }


def assess_customer(customer, today=None):
    inputs = customer_risk_inputs(customer, today=today)
    assessment = risk_assessment(
        inputs["days_late_list"],
        inputs["overdue_days"],
        inputs["balance"],
    )
    return {
        **assessment,
        "overdueDays": inputs["overdue_days"],
        "daysUntilDue": inputs["days_until_due"],
    }
