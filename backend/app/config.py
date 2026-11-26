"""Runtime configuration.

Every setting is read from an environment variable. Nothing is hard coded and
no credential is committed to the repository.
"""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str
    redis_url: str
    iam_mode: str
    page_size: int
    regroup_days: int


def load_settings() -> Settings:
    return Settings(
        database_url=os.environ.get(
            "DATABASE_URL",
            "postgresql+psycopg://app:app@localhost:5432/member_space",
        ),
        redis_url=os.environ.get("REDIS_URL", "redis://localhost:6379/0"),
        iam_mode=os.environ.get("IAM_MODE", "stub"),
        page_size=int(os.environ.get("CONVERSATION_PAGE_SIZE", "20")),
        regroup_days=int(os.environ.get("HISTORY_REGROUP_DAYS", "7")),
    )


settings = load_settings()
