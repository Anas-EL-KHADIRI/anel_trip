"""
ANEL Trips — Pydantic Request & Response Schemas
"""

from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    username: str = Field(..., min_length=3, max_length=40)
    email: Optional[str] = Field(default=None, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    password: str = Field(..., min_length=1, max_length=128)


class ResetPasswordRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=80)
    new_password: str = Field(..., min_length=6, max_length=128)


class CheckoutRequest(BaseModel):
    country_slug: str = Field(..., min_length=2, max_length=40)
    passenger_name: str = Field(..., min_length=2, max_length=100)
    passenger_email: str = Field(..., min_length=5, max_length=120)
    depart_date: str = Field(..., min_length=8, max_length=20)
    return_date: str = Field(..., min_length=8, max_length=20)
    travelers: int = Field(..., ge=1, le=9)
    cabin_class: str = Field(..., min_length=3, max_length=30)
    payment_mode: str = Field(default="card", max_length=20)
    card_holder: Optional[str] = Field(default=None, max_length=100)
    card_number: Optional[str] = Field(default=None, max_length=30)
    card_expiry: Optional[str] = Field(default=None, max_length=10)
    card_cvv: Optional[str] = Field(default=None, max_length=6)


class ContactRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=120)
    topic: str = Field(..., min_length=2, max_length=80)
    message: str = Field(..., min_length=5, max_length=3000)


class SubscribeRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    interest: str = Field(default="All Destinations", max_length=80)


class AdminMessageUpdate(BaseModel):
    status: str = Field(..., pattern="^(unread|read|replied)$")
