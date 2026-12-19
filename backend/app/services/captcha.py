"""Cloudflare Turnstile ("I am not a robot", usually without any puzzle): checked at sign-up and for a forgotten
password. Off when TURNSTILE_SECRET_KEY is empty (local development)."""
import logging

import httpx

from app.config import settings

log = logging.getLogger("ale.captcha")


def enabled() -> bool:
    return bool(settings.TURNSTILE_SECRET_KEY and settings.TURNSTILE_SITE_KEY)


async def human(token: str, ip: str | None = None) -> bool:
    if not enabled():
        return True
    if not token:
        return False
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post("https://challenges.cloudflare.com/turnstile/v0/siteverify",
                                  data={"secret": settings.TURNSTILE_SECRET_KEY, "response": token,
                                        **({"remoteip": ip} if ip else {})})
        return bool(r.json().get("success"))
    except (httpx.HTTPError, ValueError) as e:
        log.error("Turnstile check failed: %s", type(e).__name__)
        return False   # fail closed: a bot must not get through when Cloudflare can't be asked
