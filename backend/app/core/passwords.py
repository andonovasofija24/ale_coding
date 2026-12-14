"""Strong passwords for students' and teachers' accounts (the admin's comes from .env and is not checked here).

A password is strong when it has at least MIN_LENGTH characters, lower- and upper-case letters, a digit and a
symbol, doesn't contain the person's name or e-mail, and isn't a well-known password with a few characters added
("Password123!", "Finki2026!", "Qwerty12#"). The same rules are shown live in the app (frontend/src/lib/password.ts).
"""
import re

MIN_LENGTH = 12

# Words that leaked password lists are full of (lower-case, without digits / symbols) — and this faculty's.
_COMMON = {
    "password", "passw0rd", "pass", "qwerty", "qwertz", "azerty", "asdf", "asdfgh", "zxcvbn", "abc", "abcd", "abcdef",
    "admin", "administrator", "root", "user", "guest", "test", "demo", "login", "welcome", "letmein", "changeme",
    "iloveyou", "love", "monkey", "dragon", "sunshine", "princess", "football", "baseball", "soccer", "master",
    "shadow", "superman", "batman", "trustno", "hello", "freedom", "whatever", "starwars", "secret", "default",
    "finki", "ukim", "student", "students", "profesor", "professor", "skopje", "makedonija", "macedonia", "lozinka",
    "fakultet", "ale", "google", "github", "microsoft", "apple", "samsung", "facebook", "instagram",
}


def problems(password: str, email: str = "", name: str = "") -> list[str]:
    """What makes the password weak (empty list = strong): codes the app translates (auth.pw.*)."""
    p = password or ""
    out = []
    if len(p) < MIN_LENGTH:
        out.append("length")
    if not re.search(r"[a-zа-шѓѕјљњќџ]", p):
        out.append("lower")
    if not re.search(r"[A-ZА-ШЃЅЈЉЊЌЏ]", p):
        out.append("upper")
    if not re.search(r"\d", p):
        out.append("digit")
    if not re.search(r"[^\w\s]|_", p):
        out.append("symbol")
    low = p.lower()
    personal = [email.split("@")[0].lower()] if email else []
    personal += [w.lower() for w in re.split(r"[\s.\-_]+", name or "") if len(w) >= 3]
    personal += [w for w in re.split(r"[.\-_+]+", personal[0]) if len(w) >= 3] if personal else []
    if any(w and len(w) >= 3 and w in low for w in personal):
        out.append("personal")
    # a common word with digits / symbols around it, or a run like "aaaa" / "1234"
    core = re.sub(r"[\d\W_]+", "", low)
    if core in _COMMON or any(core.startswith(w) and len(core) - len(w) <= 2 for w in _COMMON if len(w) >= 5):
        out.append("common")
    elif re.search(r"(.)\1{3,}", p) or re.search(r"(0123|1234|2345|3456|4567|5678|6789|abcd|qwer)", low):
        out.append("common")
    return out
