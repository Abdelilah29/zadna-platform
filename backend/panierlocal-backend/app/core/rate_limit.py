import math
import time
from collections import defaultdict, deque
from threading import Lock

from app.core.config import get_settings
from app.core.errors import AppError


class LoginRateLimiter:
    """In-memory sliding-window rate limiter per (client_ip, email).
    Acceptable for single-instance deployment (documented in ADR-3).
    """

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._attempts: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check_and_record(self, ip: str, email: str) -> None:
        limit = get_settings().LOGIN_RATE_LIMIT
        key = (ip or "unknown", email.strip().lower())
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            dq = self._attempts[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, math.ceil(self.window_seconds - (now - dq[0])))
                raise AppError(
                    status_code=429,
                    code="RATE_LIMITED",
                    message="Too many login attempts. Please try again later.",
                    details={"retry_after_seconds": retry_after},
                )
            dq.append(now)

    def reset(self) -> None:
        with self._lock:
            self._attempts.clear()


login_rate_limiter = LoginRateLimiter(window_seconds=60)
