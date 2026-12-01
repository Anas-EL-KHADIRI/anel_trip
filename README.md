# ANEL Trips — Full-Stack World Cultural Explorer

Upgraded full-stack recreation of Anas El Khadiri's first JavaScript project (**ANEL Trips**), combining a responsive vanilla HTML/CSS/JS frontend with a **FastAPI + SQLite** backend.

## Features
- **Full-Screen Animated Carousel & 13-Country Atlas** (`index.html`) — Search, region filters, keyboard/swipe navigation, and synced bookmarks.
- **Dynamic Cultural Encyclopedia** (`country.html?c=<slug>`) — All 13 countries across 4 pillars (*Clothing*, *Traditional Music*, *Gastronomy*, *Currency*), decorated vinyl + equalizer music players for Japan, China, and Morocco, image zoom lightbox, and Cards / Classic Table view toggle.
- **Real User Authentication** (`/api/auth/*`) — PBKDF2-SHA256 salted password hashing, HttpOnly session cookies + Bearer token auth, password recovery, and role-based access (`user` & `admin`).
- **2-Step Flight Checkout & Payment Gateway** (`/api/bookings/checkout`) — Server-side price verification, Luhn card validation, brand detection, transaction IDs (`TXN-...`), printable e-ticket receipts, refunds on cancellation, and optional **Stripe Checkout** integration.
- **Contact Inbox & Newsletter** (`/api/contacts`, `/api/subscribe`) — Stored in SQLite with real **SMTP email delivery** (when `.env` is configured) or local HTML email previews in `backend/outbox/`.
- **Admin Dashboard** (`admin.html`) — Live revenue KPIs, bookings/refunds, contact inbox management (read/replied/delete), subscribers, and users.

## Quick Start
Double-click **`start.bat`** or run:
```bash
py -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```
Then open:
- **App:** http://localhost:8000
- **Admin Console:** http://localhost:8000/admin.html
- **Interactive API Docs (Swagger):** http://localhost:8000/docs

## Default Accounts
| Role | Username | Password |
| :--- | :--- | :--- |
| **Admin** | `admin` | `admin123` |
| **Demo Traveler** | `explorer` | `explorer123` |

## Enabling Real Gmail SMTP & Stripe Checkout (Optional)
1. Copy `.env.example` to `.env`.
2. Add your Gmail App Password (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) to receive real contact emails and send real e-ticket receipts.
3. Add `STRIPE_SECRET_KEY=sk_test_...` to enable the real Stripe Checkout payment option.
