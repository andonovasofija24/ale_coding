"""
E-mail from the platform: confirming the address at sign-up and a link for a forgotten password.

Sent through any SMTP account (settings.SMTP_*): e.g. a Gmail account made for the platform ("ALE Admin"), with an
app password. The messages are built the way spam filters expect transactional mail: a plain-text and an HTML part
with the same content, a real Message-ID and Date, From = the account that sends, no images, no link shorteners,
one clear link that is also written out in full, and "Auto-Submitted" so auto-replies don't answer.

The links lead to `public_url()`: FRONTEND_URL when it is a real address, otherwise — while the app runs on a laptop
behind `docker compose --profile public` — the address of the Cloudflare quick tunnel, read from the tunnel itself.

Without SMTP_HOST nothing is sent (`enabled()` is False): accounts are confirmed at once and only the secret word
resets a password. Tests set FAKE mode by leaving SMTP_HOST empty and calling `send` — the message goes to OUTBOX.
"""
import html
import logging
import time
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid

import httpx
from fastapi.concurrency import run_in_threadpool

from app.config import settings

log = logging.getLogger("ale.mail")
OUTBOX: list[dict] = []   # log mode only: the last messages (tests read the links from here)


def _build(to: str, subject: str, lines: list[str], button: tuple[str, str] | None, footer: str) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = subject
    sender = settings.MAIL_FROM or settings.SMTP_USER or "ale@localhost"
    msg["From"] = formataddr((settings.MAIL_FROM_NAME, sender))
    msg["To"] = to
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain=sender.rpartition("@")[2] or None)
    msg["Auto-Submitted"] = "auto-generated"
    text = "\n\n".join(lines)
    if button:
        text += f"\n\n{button[0]}:\n{button[1]}"
    text += f"\n\n--\n{footer}\n"
    msg.set_content(text)
    paras = "".join(f'<p style="margin:0 0 14px">{html.escape(p)}</p>' for p in lines)
    btn = ""
    if button:
        label, url = html.escape(button[0]), html.escape(button[1], quote=True)
        # a "bulletproof" button: a table cell that is itself the link area, so every mail app (Gmail on iPhone too)
        # makes the whole button tappable
        btn = (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0"><tr>'
               f'<td align="center" bgcolor="#2747C9" style="border-radius:8px">'
               f'<a href="{url}" target="_blank" rel="noopener" style="display:block;padding:12px 22px;color:#ffffff;'
               f'text-decoration:none;font-weight:600;font-family:Arial,Helvetica,sans-serif;border-radius:8px">{label}</a>'
               f'</td></tr></table>'
               f'<p style="margin:0 0 14px;font-size:13px;color:#555">Ако копчето не работи (на пр. додека пораката е во Spam — кликнете „Not spam“), отворете ја врската:<br>'
               f'<a href="{url}" style="color:#2747C9;word-break:break-all">{url}</a></p>')
    msg.add_alternative(
        '<!DOCTYPE html><html lang="mk"><head><meta charset="utf-8"><title>' + html.escape(subject) + '</title></head>'
        '<body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1d1f24">'
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">'
        '<p style="margin:0 0 18px;font-size:18px;font-weight:700;color:#2747C9">ALE · ФИНКИ</p>'
        f'{paras}{btn}'
        f'<p style="margin:24px 0 0;font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px">{html.escape(footer)}</p>'
        '</div></body></html>', subtype="html")
    return msg


def _send_smtp(msg: EmailMessage) -> None:
    ctx = ssl.create_default_context()
    if settings.SMTP_SECURITY == "ssl":
        server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20, context=ctx)
    else:
        server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
    with server:
        if settings.SMTP_SECURITY == "starttls":
            server.starttls(context=ctx)
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


def enabled() -> bool:
    """Does the platform send e-mail? (SMTP configured.) Without it nobody waits for a link."""
    return bool(settings.SMTP_HOST)


async def send(to: str, subject: str, lines: list[str], button: tuple[str, str] | None = None,
               footer: str = "Оваа порака е испратена автоматски од платформата ALE. Не одговарајте на неа.") -> bool:
    """Send one message; False when it could not be sent (the caller decides whether to tell the person)."""
    msg = _build(to, subject, lines, button, footer)
    if not enabled():
        OUTBOX.append({"to": to, "subject": subject, "text": msg.get_body(("plain",)).get_content()})
        del OUTBOX[:-50]
        log.warning("E-mail not sent (SMTP_HOST is empty) to %s: %s%s", to, subject,
                    f" — {button[1]}" if button else "")
        return True
    try:
        await run_in_threadpool(_send_smtp, msg)
        return True
    except Exception as e:  # never the password: smtplib errors don't contain it
        log.error("E-mail to %s failed: %s", to, type(e).__name__ + ": " + str(e)[:200])
        return False


_tunnel = {"url": "", "at": 0.0}


def _local(url: str) -> bool:
    host = url.split("://", 1)[-1].split("/", 1)[0].split(":", 1)[0].lower()
    return host in ("localhost", "127.0.0.1", "0.0.0.0", "") or host.endswith(".local")


async def public_url() -> str:
    """Where a link in an e-mail should lead: FRONTEND_URL when it is reachable from other devices; while the app
    runs locally, the public address of the tunnel (asked from cloudflared, remembered for a minute)."""
    base = settings.FRONTEND_URL.rstrip("/")
    if not _local(base) or not settings.TUNNEL_METRICS_URL:
        return base
    if _tunnel["url"] and time.time() - _tunnel["at"] < 60:
        return _tunnel["url"]
    try:
        async with httpx.AsyncClient(timeout=3) as c:
            host = (await c.get(settings.TUNNEL_METRICS_URL.rstrip("/") + "/quicktunnel")).json().get("hostname", "")
        if host:
            _tunnel.update(url="https://" + host, at=time.time())
            return _tunnel["url"]
    except Exception as e:  # the tunnel isn't up (yet): the local address, and the log says so
        log.warning("No tunnel address (%s): links lead to %s", type(e).__name__, base)
    return base


async def link(path: str) -> str:
    return (await public_url()) + path
