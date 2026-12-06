"""SMTP adapter. Never log message bodies, credentials or reset links."""
import smtplib
from email.message import EmailMessage
from app.core.config import settings


def send_password_reset(recipient: str, link: str) -> None:
    message = EmailMessage()
    message["From"] = settings.mail_from
    message["To"] = recipient
    message["Subject"] = "Restablecer tu contraseña de KLKChan"
    message.set_content(f"Abre este enlace para definir tu nueva contraseña:\n{link}\n\nSi no lo solicitaste, ignora este correo.")
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
        if settings.smtp_starttls:
            smtp.starttls()
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(message)
