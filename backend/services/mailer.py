"""
ANEL Trips — Email Delivery Service
Sends real emails via SMTP when SMTP_HOST/SMTP_USER/SMTP_PASS are set in .env.
Otherwise saves rich HTML emails locally into backend/outbox/ so you can preview them.
"""

from __future__ import annotations

import os
import re
import smtplib
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

OUTBOX_DIR = Path(__file__).resolve().parent.parent / "outbox"


def is_smtp_configured() -> bool:
    return bool(
        os.getenv("SMTP_HOST")
        and os.getenv("SMTP_USER")
        and os.getenv("SMTP_PASS")
    )


def _save_to_outbox(to_email: str, subject: str, html_body: str) -> Path:
    OUTBOX_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
    safe_subj = re.sub(r"[^a-zA-Z0-9_-]+", "_", subject)[:40]
    path = OUTBOX_DIR / f"{ts}_{safe_subj}.html"
    banner = (
        f"<!-- Local Outbox Preview | To: {to_email} | Subject: {subject} -->\n"
        f"<div style='background:#161a2c;color:#f5f7fb;padding:12px 18px;font-family:sans-serif;font-size:13px;"
        f"border-bottom:3px solid #f1683a;'>"
        f"<strong>ANEL Trips Local Outbox Preview</strong> &nbsp;|&nbsp; "
        f"<b>To:</b> {to_email} &nbsp;|&nbsp; <b>Subject:</b> {subject}</div>\n"
    )
    path.write_text(banner + html_body, encoding="utf-8")
    return path


def send_email(to_email: str, subject: str, html_body: str) -> dict:
    """Send an HTML email via SMTP if configured, else save to backend/outbox/."""
    if is_smtp_configured():
        host = os.getenv("SMTP_HOST", "")
        port = int(os.getenv("SMTP_PORT", "587"))
        user = os.getenv("SMTP_USER", "")
        password = os.getenv("SMTP_PASS", "")
        sender = os.getenv("SMTP_FROM", user)

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"ANEL Trips <{sender}>"
        msg["To"] = to_email
        msg.attach(MIMEText(html_body, "html", "utf-8"))

        try:
            with smtplib.SMTP(host, port, timeout=15) as server:
                server.starttls()
                server.login(user, password)
                server.sendmail(sender, [to_email], msg.as_string())
            return {"sent": True, "mode": "smtp", "detail": f"Sent to {to_email} via SMTP"}
        except Exception as exc:
            path = _save_to_outbox(to_email, subject, html_body)
            return {
                "sent": False,
                "mode": "outbox_fallback",
                "detail": f"SMTP failed ({exc}); saved preview to {path.name}",
            }

    path = _save_to_outbox(to_email, subject, html_body)
    return {"sent": True, "mode": "outbox", "detail": f"Saved preview to backend/outbox/{path.name}"}


def send_contact_notification(name: str, email: str, topic: str, message: str) -> dict:
    admin_inbox = os.getenv("ADMIN_EMAIL", os.getenv("SMTP_USER", "admin@aneltrips.com"))
    html = f"""
    <div style="font-family:Poppins,Arial,sans-serif;max-width:600px;margin:24px auto;background:#0e101c;color:#f5f7fb;border-radius:16px;padding:28px;border:1px solid #2b2f45;">
      <p style="color:#f1683a;font-size:12px;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">ANEL TRIPS CONTACT MESSAGE</p>
      <h2 style="margin:0 0 18px;">New Inquiry: {topic}</h2>
      <p><strong>From:</strong> {name} ({email})</p>
      <div style="background:#161a2c;padding:16px;border-radius:12px;margin:16px 0;white-space:pre-wrap;line-height:1.6;">{message}</div>
      <p style="font-size:12px;color:#9aa3bc;">Saved in ANEL Trips SQLite database &amp; visible in Admin Dashboard.</p>
    </div>
    """
    return send_email(admin_inbox, f"[ANEL Trips] {topic} from {name}", html)


def send_booking_receipt(booking: dict) -> dict:
    html = f"""
    <div style="font-family:Poppins,Arial,sans-serif;max-width:600px;margin:24px auto;background:#0e101c;color:#f5f7fb;border-radius:16px;padding:28px;border:1px solid #2b2f45;">
      <p style="color:#f1683a;font-size:12px;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">ANEL TRIPS E-TICKET &amp; RECEIPT</p>
      <h2 style="margin:0 0 8px;">Flight Confirmed to {booking['country_name']}!</h2>
      <p style="color:#b3b9cc;margin:0 0 20px;">Booking Reference: <strong style="color:#fff;">{booking['booking_ref']}</strong></p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;color:#9aa3bc;">Passenger</td><td style="padding:8px 0;text-align:right;"><strong>{booking['passenger_name']}</strong></td></tr>
        <tr><td style="padding:8px 0;color:#9aa3bc;">Dates</td><td style="padding:8px 0;text-align:right;">{booking['depart_date']} → {booking['return_date']}</td></tr>
        <tr><td style="padding:8px 0;color:#9aa3bc;">Cabin &amp; Travelers</td><td style="padding:8px 0;text-align:right;">{booking['cabin_class']} · {booking['travelers']} traveler(s)</td></tr>
        <tr><td style="padding:8px 0;color:#9aa3bc;">Payment</td><td style="padding:8px 0;text-align:right;">{booking['card_brand'] or 'Card'} •••• {booking['card_last4'] or '4242'} ({booking['transaction_id']})</td></tr>
        <tr style="border-top:1px solid #2b2f45;"><td style="padding:12px 0;color:#fff;"><strong>Total Paid</strong></td><td style="padding:12px 0;text-align:right;color:#22c55e;font-size:18px;"><strong>${booking['total_price']:,}</strong></td></tr>
      </table>
    </div>
    """
    return send_email(booking["passenger_email"], f"Your ANEL Trips Boarding Pass ({booking['booking_ref']})", html)


def send_welcome_newsletter(email: str, interest: str) -> dict:
    html = f"""
    <div style="font-family:Poppins,Arial,sans-serif;max-width:600px;margin:24px auto;background:#0e101c;color:#f5f7fb;border-radius:16px;padding:28px;border:1px solid #2b2f45;">
      <p style="color:#f1683a;font-size:12px;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">ANEL TRIPS NEWSLETTER</p>
      <h2 style="margin:0 0 12px;">Welcome Aboard!</h2>
      <p style="color:#d6dbea;">Thanks for subscribing to ANEL Trips! We'll send you curated cultural guides and flight drops focused on <strong>{interest}</strong>.</p>
    </div>
    """
    return send_email(email, "Welcome to ANEL Trips Travel Drops!", html)
