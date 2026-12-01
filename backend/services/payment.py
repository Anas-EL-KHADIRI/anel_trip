"""
ANEL Trips — Payment Processing Service
Supports:
  1. Real Stripe Checkout Session when STRIPE_SECRET_KEY is configured in .env
  2. Built-in Payment Gateway Simulator with real Luhn card validation,
     brand detection (Visa / Mastercard / Amex / Discover), expiry & CVV checks.
"""

from __future__ import annotations

import os
import re
import secrets
from datetime import datetime

import requests


def is_stripe_configured() -> bool:
    return bool(os.getenv("STRIPE_SECRET_KEY", "").strip().startswith("sk_"))


def detect_card_brand(digits: str) -> str:
    if digits.startswith("4"):
        return "Visa"
    if re.match(r"^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)", digits):
        return "Mastercard"
    if digits.startswith(("34", "37")):
        return "American Express"
    if digits.startswith(("6011", "65")):
        return "Discover"
    return "Card"


def luhn_check(digits: str) -> bool:
    if not digits.isdigit() or not (13 <= len(digits) <= 19):
        return False
    total = 0
    reverse_digits = digits[::-1]
    for i, ch in enumerate(reverse_digits):
        n = int(ch)
        if i % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def validate_and_charge_card(
    card_number: str,
    card_expiry: str,
    card_cvv: str,
    amount_usd: int,
) -> dict:
    """Validate card details server-side and issue a payment transaction record."""
    digits = re.sub(r"\D", "", card_number or "")
    if not luhn_check(digits):
        raise ValueError("Invalid card number (failed Luhn check). Try test card 4242 4242 4242 4242.")

    exp_match = re.match(r"^\s*(0[1-9]|1[0-2])\s*/\s*(\d{2}|\d{4})\s*$", card_expiry or "")
    if not exp_match:
        raise ValueError("Invalid expiry format. Use MM/YY (e.g. 12/28).")

    exp_month = int(exp_match.group(1))
    exp_year = int(exp_match.group(2))
    if exp_year < 100:
        exp_year += 2000

    now = datetime.now()
    if (exp_year, exp_month) < (now.year, now.month):
        raise ValueError("Card has expired. Please use a future expiry date.")

    cvv = re.sub(r"\D", "", card_cvv or "")
    brand = detect_card_brand(digits)
    expected_cvv_len = 4 if brand == "American Express" else 3
    if len(cvv) != expected_cvv_len:
        raise ValueError(f"Invalid CVV: {brand} requires {expected_cvv_len} digits.")

    txn_id = "TXN-" + secrets.token_hex(6).upper()
    return {
        "payment_status": "paid",
        "payment_method": "card_gateway",
        "card_brand": brand,
        "card_last4": digits[-4:],
        "transaction_id": txn_id,
        "amount_usd": amount_usd,
    }


def create_stripe_checkout_session(
    booking_ref: str,
    country_name: str,
    cabin_class: str,
    travelers: int,
    total_usd: int,
    passenger_email: str,
    base_url: str,
) -> dict:
    """Optional real Stripe Checkout Session via Stripe REST API."""
    secret_key = os.getenv("STRIPE_SECRET_KEY", "").strip()
    resp = requests.post(
        "https://api.stripe.com/v1/checkout/sessions",
        auth=(secret_key, ""),
        data={
            "mode": "payment",
            "customer_email": passenger_email,
            "success_url": f"{base_url}/index.html?payment=success&ref={booking_ref}",
            "cancel_url": f"{base_url}/index.html?payment=cancelled&ref={booking_ref}",
            "line_items[0][quantity]": "1",
            "line_items[0][price_data][currency]": "usd",
            "line_items[0][price_data][unit_amount]": str(total_usd * 100),
            "line_items[0][price_data][product_data][name]": f"ANEL Trips Flight to {country_name} ({cabin_class}, {travelers} pax)",
            "metadata[booking_ref]": booking_ref,
        },
        timeout=15,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"Stripe API error: {resp.text}")
    data = resp.json()
    return {"checkout_url": data["url"], "session_id": data["id"]}
