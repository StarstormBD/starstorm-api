"""Finding everything of one repo in a collection whose `_id` starts with the repo's name."""

import re
from typing import Any


def of_repo(repo: str) -> dict[str, Any]:
    """Matches `_id`s of the form "owner/name|<time>" of this repo.

    The pattern is anchored and escaped, so MongoDB reads only this repo's part of the `_id` index. The
    "|" keeps "owner/name" from also matching "owner/name-2".
    """
    return {"_id": {"$regex": f"^{re.escape(repo)}\\|"}}
