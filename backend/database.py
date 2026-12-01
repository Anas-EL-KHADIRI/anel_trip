"""
ANEL Trips — SQLite Database Layer & Seed Data
Real relational storage for users, sessions, bookings/payments,
saved destinations, contact messages, and newsletter subscribers.
"""

from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from werkzeug.security import generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("ANEL_DB_PATH", str(BASE_DIR / "anel_trips.db")))

# Authoritative server-side destination pricing & metadata (never trust client price)
COUNTRIES_CATALOG: dict[str, dict] = {
    "japan": {"name": "Japan", "capital": "Tokyo", "region": "Asia", "flight_price": 890},
    "china": {"name": "China", "capital": "Beijing", "region": "Asia", "flight_price": 820},
    "vatican": {"name": "Vatican City", "capital": "Vatican City", "region": "Europe", "flight_price": 460},
    "brazil": {"name": "Brazil", "capital": "Brasília", "region": "Americas", "flight_price": 940},
    "france": {"name": "France", "capital": "Paris", "region": "Europe", "flight_price": 410},
    "greek": {"name": "Greece", "capital": "Athens", "region": "Europe", "flight_price": 490},
    "italy": {"name": "Italy", "capital": "Rome", "region": "Europe", "flight_price": 440},
    "maldives": {"name": "Maldives", "capital": "Malé", "region": "Asia", "flight_price": 1120},
    "morocco": {"name": "Morocco", "capital": "Rabat", "region": "Middle East & North Africa", "flight_price": 320},
    "nepal": {"name": "Nepal", "capital": "Kathmandu", "region": "Asia", "flight_price": 870},
    "russia": {"name": "Russia", "capital": "Moscow", "region": "Europe", "flight_price": 680},
    "palestine": {"name": "Palestine", "capital": "Jerusalem", "region": "Middle East & North Africa", "flight_price": 580},
    "syria": {"name": "Syria", "capital": "Damascus", "region": "Middle East & North Africa", "flight_price": 610},
}

CABIN_MULTIPLIERS: dict[str, float] = {
    "Economy": 1.0,
    "Business": 1.85,
    "First Class": 2.9,
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                email TEXT UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS saved_destinations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                country_slug TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(user_id, country_slug),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS bookings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                booking_ref TEXT NOT NULL UNIQUE,
                user_id INTEGER,
                country_slug TEXT NOT NULL,
                country_name TEXT NOT NULL,
                passenger_name TEXT NOT NULL,
                passenger_email TEXT NOT NULL,
                depart_date TEXT NOT NULL,
                return_date TEXT NOT NULL,
                travelers INTEGER NOT NULL,
                cabin_class TEXT NOT NULL,
                unit_price INTEGER NOT NULL,
                total_price INTEGER NOT NULL,
                payment_status TEXT NOT NULL DEFAULT 'paid',
                payment_method TEXT NOT NULL DEFAULT 'card',
                card_brand TEXT,
                card_last4 TEXT,
                transaction_id TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'confirmed',
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS contact_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                topic TEXT NOT NULL,
                message TEXT NOT NULL,
                email_sent INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'unread',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS subscribers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                interest TEXT NOT NULL,
                email_sent INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
            CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_destinations(user_id);
            """
        )

        # Seed default Admin & Demo Explorer accounts if missing
        now = utc_now_iso()
        seed_users = [
            ("Anas El Khadiri", "admin", "admin@aneltrips.com", "admin123", "admin"),
            ("Anas Explorer", "explorer", "explorer@aneltrips.com", "explorer123", "user"),
        ]
        for full_name, username, email, raw_pw, role in seed_users:
            existing = conn.execute(
                "SELECT id FROM users WHERE username = ?", (username,)
            ).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT INTO users (full_name, username, email, password_hash, role, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        full_name,
                        username,
                        email,
                        generate_password_hash(raw_pw, method="pbkdf2:sha256"),
                        role,
                        now,
                    ),
                )
        conn.commit()
    finally:
        conn.close()
