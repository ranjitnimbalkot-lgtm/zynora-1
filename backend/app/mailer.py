"""Optional SMTP delivery. Without SMTP config, dev tokens are returned in the API response."""
from __future__ import annotations

import smtplib
from email.message import EmailMessage

from .config import settings


def send_mail(to: str, subject: str, body: str) -> bool:
    if not settings.smtp_host or not settings.smtp_user:
        return False
    msg = EmailMessage()
    msg["From"] = settings.smtp_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
            client.starttls()
            client.login(settings.smtp_user, settings.smtp_password)
            client.send_message(msg)
        return True
    except Exception:
        return False
