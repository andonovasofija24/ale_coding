"""Simple per-key limits in memory (per backend process): how often a link / code may be asked for, so nobody can
flood someone's inbox or phone, or spend the platform's SMS credit."""
import time
from collections import defaultdict, deque

_hits: dict[str, deque] = defaultdict(deque)


def allow(key: str, limit: int, window: int) -> int:
    """0 = allowed (and counted); otherwise seconds to wait."""
    q, now = _hits[key], time.monotonic()
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        return int(window - (now - q[0])) + 1
    q.append(now)
    return 0
