"""A few seconds of memory for answers that scan whole collections.

Every open page asks for the Network stats every few seconds; MongoDB should do that work once per
interval, not once per page. Values are kept per key, for `seconds`, and computed by one caller at a time.
"""

import time
from collections.abc import Callable
from threading import Lock
from typing import Any


class TtlCache:
    def __init__(self, seconds: float) -> None:
        self._seconds = seconds
        self._lock = Lock()
        self._values: dict[Any, tuple[float, Any]] = {}

    def get(self, key: Any, compute: Callable[[], Any]) -> Any:
        with self._lock:
            kept = self._values.get(key)
            if kept is not None and time.monotonic() - kept[0] < self._seconds:
                return kept[1]
            value = compute()
            self._values[key] = (time.monotonic(), value)
            return value
