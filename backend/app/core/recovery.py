"""
A forgotten password, without e-mail: at sign-up the person chooses a secret word of a kind they will remember (a
hobby, a pet, a book, a favourite subject…). With their e-mail and that word they can set a new password.

The word is stored like a password (hashed: core/security.hash_password), after normalising it so that "Шах",
" шах " and "ШАХ" are the same word. Wrong words are limited per e-mail (and per address) so it can't be guessed.
"""
import time
import unicodedata
from collections import defaultdict, deque

QUESTIONS = ("hobby", "pet", "book", "subject", "place", "person", "other")
MIN_LEN = 3
MAX_TRIES = 5            # wrong words in WINDOW seconds, per e-mail
WINDOW = 15 * 60

_tries: dict[str, deque] = defaultdict(deque)


def normalize(word: str) -> str:
    w = unicodedata.normalize("NFKC", word or "").casefold()
    return " ".join(w.split())


def valid(question: str, word: str) -> bool:
    return question in QUESTIONS and len(normalize(word)) >= MIN_LEN


def locked_for(key: str) -> int:
    """Seconds until this e-mail may try again (0 = may try now)."""
    q, now = _tries[key], time.monotonic()
    while q and now - q[0] > WINDOW:
        q.popleft()
    return int(WINDOW - (now - q[0])) + 1 if len(q) >= MAX_TRIES else 0


def failed(key: str) -> None:
    _tries[key].append(time.monotonic())


def succeeded(key: str) -> None:
    _tries.pop(key, None)


def decoy_question(email: str) -> str:
    """For an e-mail with no account (or no word): a question all the same, always the same one for that e-mail, so
    the answer doesn't tell who has an account here."""
    return QUESTIONS[sum(ord(c) for c in (email or "").lower()) % (len(QUESTIONS) - 1)]
