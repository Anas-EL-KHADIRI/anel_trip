"""
ANEL Trips — Production-Style FastAPI Full-Stack Backend
Serves REST APIs (/api/*), Swagger docs (/docs), and the frontend safely.
"""

from __future__ import annotations

import re
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from werkzeug.security import check_password_hash, generate_password_hash

from backend.database import (
    CABIN_MULTIPLIERS,
    COUNTRIES_CATALOG,
    get_connection,
    init_db,
    utc_now_iso,
)
from backend.schemas import (
    AdminMessageUpdate,
    CheckoutRequest,
    ContactRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    SubscribeRequest,
)
from backend.services.mailer import (
    is_smtp_configured,
    send_booking_receipt,
    send_contact_notification,
    send_welcome_newsletter,
)
from backend.services.payment import (
    create_stripe_checkout_session,
    is_stripe_configured,
    validate_and_charge_card,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

SESSION_COOKIE = "anel_session"
SESSION_DAYS = 14
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="ANEL Trips API",
    description="Full-stack REST API for ANEL Trips (Auth, Bookings, Payments, Saved Trips, Contacts, Newsletter, Admin).",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Auth & Session Helpers
# ---------------------------------------------------------------------------

def _validate_email(email: str) -> str:
    cleaned = email.strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return cleaned


def _create_session(conn, user_id: int, response: Response) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(days=SESSION_DAYS)
    conn.execute(
        "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        (token, user_id, expires.isoformat(), now.isoformat()),
    )
    conn.commit()
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=SESSION_DAYS * 86400,
        path="/",
    )
    return token


def _extract_token(request: Request) -> Optional[str]:
    cookie_token = request.cookies.get(SESSION_COOKIE)
    if cookie_token:
        return cookie_token
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return None


def get_optional_user(request: Request) -> Optional[dict]:
    token = _extract_token(request)
    if not token:
        return None
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT u.id, u.full_name, u.username, u.email, u.role, u.created_at, s.expires_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        if not row:
            return None
        if datetime.fromisoformat(row["expires_at"]) < datetime.now(timezone.utc):
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
            return None
        return {
            "id": row["id"],
            "full_name": row["full_name"],
            "username": row["username"],
            "email": row["email"],
            "role": row["role"],
            "created_at": row["created_at"],
        }
    finally:
        conn.close()


def require_user(user: Optional[dict] = Depends(get_optional_user)) -> dict:
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    return user


def require_admin(user: dict = Depends(require_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin privileges required.")
    return user


# ---------------------------------------------------------------------------
# Health & Status
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health_check():
    conn = get_connection()
    try:
        counts = {
            "users": conn.execute("SELECT COUNT(*) FROM users").fetchone()[0],
            "bookings": conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0],
            "messages": conn.execute("SELECT COUNT(*) FROM contact_messages").fetchone()[0],
            "subscribers": conn.execute("SELECT COUNT(*) FROM subscribers").fetchone()[0],
        }
    finally:
        conn.close()
    return {
        "status": "ok",
        "service": "ANEL Trips Full-Stack API",
        "database": "sqlite",
        "email_mode": "smtp" if is_smtp_configured() else "local_outbox",
        "payment_mode": "stripe" if is_stripe_configured() else "card_gateway",
        "counts": counts,
    }


# ---------------------------------------------------------------------------
# Authentication Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest, response: Response):
    username = payload.username.strip()
    full_name = payload.full_name.strip()
    email = _validate_email(payload.email) if payload.email else None

    if not re.match(r"^[a-zA-Z0-9._-]{3,40}$", username):
        raise HTTPException(
            status_code=400,
            detail="Username must be 3–40 characters (letters, numbers, ., _, -).",
        )

    conn = get_connection()
    try:
        if conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone():
            raise HTTPException(status_code=409, detail="That username is already taken.")
        if email and conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with that email already exists.")

        pw_hash = generate_password_hash(payload.password, method="pbkdf2:sha256")
        now = utc_now_iso()
        cur = conn.execute(
            """
            INSERT INTO users (full_name, username, email, password_hash, role, created_at)
            VALUES (?, ?, ?, ?, 'user', ?)
            """,
            (full_name, username, email, pw_hash, now),
        )
        user_id = cur.lastrowid
        token = _create_session(conn, user_id, response)
        return {
            "ok": True,
            "token": token,
            "user": {
                "id": user_id,
                "full_name": full_name,
                "username": username,
                "email": email,
                "role": "user",
            },
        }
    finally:
        conn.close()


@app.post("/api/auth/login")
def login(payload: LoginRequest, response: Response):
    identifier = payload.username.strip()
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? OR email = ?",
            (identifier, identifier),
        ).fetchone()
        if not row or not check_password_hash(row["password_hash"], payload.password):
            raise HTTPException(status_code=401, detail="Invalid username or password.")

        token = _create_session(conn, row["id"], response)
        return {
            "ok": True,
            "token": token,
            "user": {
                "id": row["id"],
                "full_name": row["full_name"],
                "username": row["username"],
                "email": row["email"],
                "role": row["role"],
            },
        }
    finally:
        conn.close()


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    token = _extract_token(request)
    if token:
        conn = get_connection()
        try:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
        finally:
            conn.close()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@app.get("/api/auth/me")
def me(user: Optional[dict] = Depends(get_optional_user)):
    if not user:
        return {"authenticated": False, "user": None, "saved_slugs": [], "bookings": []}
    conn = get_connection()
    try:
        saved = [
            r["country_slug"]
            for r in conn.execute(
                "SELECT country_slug FROM saved_destinations WHERE user_id = ? ORDER BY created_at DESC",
                (user["id"],),
            ).fetchall()
        ]
        bookings = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC",
                (user["id"],),
            ).fetchall()
        ]
        return {
            "authenticated": True,
            "user": user,
            "saved_slugs": saved,
            "bookings": bookings,
        }
    finally:
        conn.close()


@app.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordRequest):
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT id, username FROM users WHERE username = ? OR email = ?",
            (payload.username.strip(), payload.username.strip()),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="No account found with that username or email.")
        pw_hash = generate_password_hash(payload.new_password, method="pbkdf2:sha256")
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (pw_hash, row["id"]))
        conn.commit()
        return {"ok": True, "message": f"Password updated for {row['username']}."}
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Saved Destinations
# ---------------------------------------------------------------------------

@app.get("/api/saved")
def list_saved(user: dict = Depends(require_user)):
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT country_slug FROM saved_destinations WHERE user_id = ? ORDER BY created_at DESC",
            (user["id"],),
        ).fetchall()
        return {"saved_slugs": [r["country_slug"] for r in rows]}
    finally:
        conn.close()


@app.post("/api/saved/{slug}/toggle")
def toggle_saved(slug: str, user: dict = Depends(require_user)):
    slug_clean = slug.strip().lower()
    if slug_clean not in COUNTRIES_CATALOG:
        raise HTTPException(status_code=404, detail="Unknown destination.")

    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT id FROM saved_destinations WHERE user_id = ? AND country_slug = ?",
            (user["id"], slug_clean),
        ).fetchone()
        if existing:
            conn.execute("DELETE FROM saved_destinations WHERE id = ?", (existing["id"],))
            saved = False
        else:
            conn.execute(
                "INSERT INTO saved_destinations (user_id, country_slug, created_at) VALUES (?, ?, ?)",
                (user["id"], slug_clean, utc_now_iso()),
            )
            saved = True
        conn.commit()
        rows = conn.execute(
            "SELECT country_slug FROM saved_destinations WHERE user_id = ? ORDER BY created_at DESC",
            (user["id"],),
        ).fetchall()
        return {"ok": True, "saved": saved, "saved_slugs": [r["country_slug"] for r in rows]}
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Bookings & Real Payment Processing
# ---------------------------------------------------------------------------

@app.get("/api/bookings")
def list_bookings(user: dict = Depends(require_user)):
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC",
            (user["id"],),
        ).fetchall()
        return {"bookings": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.post("/api/bookings/checkout", status_code=201)
def checkout_booking(
    payload: CheckoutRequest,
    request: Request,
    user: Optional[dict] = Depends(get_optional_user),
):
    slug = payload.country_slug.strip().lower()
    if slug not in COUNTRIES_CATALOG:
        raise HTTPException(status_code=404, detail="Destination not found.")

    if payload.cabin_class not in CABIN_MULTIPLIERS:
        raise HTTPException(status_code=400, detail="Invalid cabin class.")

    if payload.return_date < payload.depart_date:
        raise HTTPException(status_code=400, detail="Return date must be on or after departure date.")

    passenger_email = _validate_email(payload.passenger_email)
    country = COUNTRIES_CATALOG[slug]
    unit_price = country["flight_price"]
    total_price = round(unit_price * payload.travelers * CABIN_MULTIPLIERS[payload.cabin_class])
    booking_ref = "ANEL-" + secrets.token_hex(3).upper()

    # Optional real Stripe Checkout redirect mode
    if payload.payment_mode == "stripe" and is_stripe_configured():
        base_url = str(request.base_url).rstrip("/")
        stripe_res = create_stripe_checkout_session(
            booking_ref=booking_ref,
            country_name=country["name"],
            cabin_class=payload.cabin_class,
            travelers=payload.travelers,
            total_usd=total_price,
            passenger_email=passenger_email,
            base_url=base_url,
        )
        payment_info = {
            "payment_status": "pending_stripe",
            "payment_method": "stripe",
            "card_brand": "Stripe",
            "card_last4": "STRP",
            "transaction_id": stripe_res["session_id"],
        }
        checkout_url = stripe_res["checkout_url"]
    else:
        try:
            payment_info = validate_and_charge_card(
                card_number=payload.card_number or "",
                card_expiry=payload.card_expiry or "",
                card_cvv=payload.card_cvv or "",
                amount_usd=total_price,
            )
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        checkout_url = None

    now = utc_now_iso()
    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO bookings (
                booking_ref, user_id, country_slug, country_name,
                passenger_name, passenger_email, depart_date, return_date,
                travelers, cabin_class, unit_price, total_price,
                payment_status, payment_method, card_brand, card_last4,
                transaction_id, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)
            """,
            (
                booking_ref,
                user["id"] if user else None,
                slug,
                country["name"],
                payload.passenger_name.strip(),
                passenger_email,
                payload.depart_date,
                payload.return_date,
                payload.travelers,
                payload.cabin_class,
                unit_price,
                total_price,
                payment_info["payment_status"],
                payment_info["payment_method"],
                payment_info["card_brand"],
                payment_info["card_last4"],
                payment_info["transaction_id"],
                now,
            ),
        )
        conn.commit()
        booking_row = dict(
            conn.execute("SELECT * FROM bookings WHERE booking_ref = ?", (booking_ref,)).fetchone()
        )
    finally:
        conn.close()

    email_result = send_booking_receipt(booking_row)
    return {
        "ok": True,
        "booking": booking_row,
        "email": email_result,
        "stripe_checkout_url": checkout_url,
    }


@app.post("/api/bookings/{ref}/cancel")
def cancel_booking(ref: str, user: dict = Depends(require_user)):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM bookings WHERE booking_ref = ?", (ref,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Booking not found.")
        if row["user_id"] != user["id"] and user["role"] != "admin":
            raise HTTPException(status_code=403, detail="You cannot cancel another user's booking.")
        conn.execute(
            "UPDATE bookings SET status = 'cancelled', payment_status = 'refunded' WHERE booking_ref = ?",
            (ref,),
        )
        conn.commit()
        return {"ok": True, "booking_ref": ref, "status": "cancelled", "payment_status": "refunded"}
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Contacts & Newsletter Subscriptions
# ---------------------------------------------------------------------------

@app.post("/api/contacts", status_code=201)
def create_contact_message(payload: ContactRequest):
    email = _validate_email(payload.email)
    email_res = send_contact_notification(
        name=payload.name.strip(),
        email=email,
        topic=payload.topic.strip(),
        message=payload.message.strip(),
    )
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO contact_messages (name, email, topic, message, email_sent, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'unread', ?)
            """,
            (
                payload.name.strip(),
                email,
                payload.topic.strip(),
                payload.message.strip(),
                1 if email_res["sent"] else 0,
                utc_now_iso(),
            ),
        )
        conn.commit()
        return {
            "ok": True,
            "id": cur.lastrowid,
            "email": email_res,
        }
    finally:
        conn.close()


@app.post("/api/subscribe", status_code=201)
def subscribe_newsletter(payload: SubscribeRequest):
    email = _validate_email(payload.email)
    interest = payload.interest.strip() or "All Destinations"
    email_res = send_welcome_newsletter(email, interest)

    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM subscribers WHERE email = ?", (email,)).fetchone()
        if existing:
            conn.execute(
                "UPDATE subscribers SET interest = ?, email_sent = ? WHERE id = ?",
                (interest, 1 if email_res["sent"] else 0, existing["id"]),
            )
            action = "updated"
        else:
            conn.execute(
                "INSERT INTO subscribers (email, interest, email_sent, created_at) VALUES (?, ?, ?, ?)",
                (email, interest, 1 if email_res["sent"] else 0, utc_now_iso()),
            )
            action = "subscribed"
        conn.commit()
        return {"ok": True, "action": action, "email": email, "interest": interest, "delivery": email_res}
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Admin Dashboard API
# ---------------------------------------------------------------------------

@app.get("/api/admin/overview")
def admin_overview(_admin: dict = Depends(require_admin)):
    conn = get_connection()
    try:
        bookings = [
            dict(r) for r in conn.execute("SELECT * FROM bookings ORDER BY created_at DESC").fetchall()
        ]
        messages = [
            dict(r) for r in conn.execute("SELECT * FROM contact_messages ORDER BY created_at DESC").fetchall()
        ]
        subscribers = [
            dict(r) for r in conn.execute("SELECT * FROM subscribers ORDER BY created_at DESC").fetchall()
        ]
        users = [
            dict(r)
            for r in conn.execute(
                "SELECT id, full_name, username, email, role, created_at FROM users ORDER BY created_at DESC"
            ).fetchall()
        ]

        total_revenue = sum(
            b["total_price"] for b in bookings if b["payment_status"] == "paid" and b["status"] == "confirmed"
        )
        unread_messages = sum(1 for m in messages if m["status"] == "unread")

        return {
            "kpis": {
                "total_revenue": total_revenue,
                "confirmed_bookings": sum(1 for b in bookings if b["status"] == "confirmed"),
                "total_users": len(users),
                "unread_messages": unread_messages,
                "total_subscribers": len(subscribers),
            },
            "system": {
                "email_mode": "smtp" if is_smtp_configured() else "local_outbox",
                "payment_mode": "stripe" if is_stripe_configured() else "card_gateway",
            },
            "bookings": bookings,
            "messages": messages,
            "subscribers": subscribers,
            "users": users,
        }
    finally:
        conn.close()


@app.patch("/api/admin/messages/{msg_id}")
def admin_update_message(msg_id: int, payload: AdminMessageUpdate, _admin: dict = Depends(require_admin)):
    conn = get_connection()
    try:
        cur = conn.execute(
            "UPDATE contact_messages SET status = ? WHERE id = ?",
            (payload.status, msg_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Message not found.")
        conn.commit()
        return {"ok": True, "id": msg_id, "status": payload.status}
    finally:
        conn.close()


@app.delete("/api/admin/messages/{msg_id}")
def admin_delete_message(msg_id: int, _admin: dict = Depends(require_admin)):
    conn = get_connection()
    try:
        cur = conn.execute("DELETE FROM contact_messages WHERE id = ?", (msg_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Message not found.")
        conn.commit()
        return {"ok": True, "deleted_id": msg_id}
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Safe Static Frontend Serving (never exposes backend/ or .env)
# ---------------------------------------------------------------------------

app.mount("/assets", StaticFiles(directory=str(PROJECT_ROOT / "assets")), name="assets")
app.mount("/css", StaticFiles(directory=str(PROJECT_ROOT / "css")), name="css")
app.mount("/js", StaticFiles(directory=str(PROJECT_ROOT / "js")), name="js")

ALLOWED_PAGES = {
    "index.html",
    "country.html",
    "contacts.html",
    "about-us.html",
    "login.html",
    "signin.html",
    "admin.html",
}


@app.get("/", include_in_schema=False)
def serve_root():
    return FileResponse(PROJECT_ROOT / "index.html")


@app.get("/{page_name}", include_in_schema=False)
def serve_html_page(page_name: str):
    if page_name in ALLOWED_PAGES:
        return FileResponse(PROJECT_ROOT / page_name)
    raise HTTPException(status_code=404, detail="Page not found.")
