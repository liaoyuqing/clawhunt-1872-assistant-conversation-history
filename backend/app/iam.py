"""S2-IAM integration stub.

The real platform resolves the caller from an S2-IAM access token and hands the
backend a principal (user id, org, site, role). S2-IAM is a separate work item
and is not part of this ticket, so the dependency below is a documented stub:
it reads the same principal fields from trusted request headers that a gateway
would inject after validating the token.

Integration point: replace the get_principal dependency with the S2-IAM token
exchange (client id / secret read from IAM_CLIENT_ID and IAM_CLIENT_SECRET) and
keep the returned Principal shape unchanged. Nothing else in this module changes.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, status

ROLE_USER = "user"
ROLE_SUPERVISOR = "supervisor"
ROLE_ADMIN = "admin"
ROLE_AUDIT = "audit"

KNOWN_ROLES = {ROLE_USER, ROLE_SUPERVISOR, ROLE_ADMIN, ROLE_AUDIT}


@dataclass(frozen=True)
class Principal:
    user_id: uuid.UUID
    org_id: uuid.UUID
    site_id: uuid.UUID
    role: str


def _parse_uuid(value: str, header_name: str) -> uuid.UUID:
    try:
        return uuid.UUID(value)
    except (ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_principal", "header": header_name},
        ) from exc


def get_principal(
    x_actor_id: str = Header(..., alias="X-Actor-Id"),
    x_actor_role: str = Header(ROLE_USER, alias="X-Actor-Role"),
    x_org_id: str = Header(
        "00000000-0000-0000-0000-000000000001", alias="X-Org-Id"
    ),
    x_site_id: str = Header(
        "00000000-0000-0000-0000-000000000002", alias="X-Site-Id"
    ),
) -> Principal:
    role = (x_actor_role or ROLE_USER).strip().lower()
    if role not in KNOWN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_role", "role": role},
        )
    return Principal(
        user_id=_parse_uuid(x_actor_id, "X-Actor-Id"),
        org_id=_parse_uuid(x_org_id, "X-Org-Id"),
        site_id=_parse_uuid(x_site_id, "X-Site-Id"),
        role=role,
    )


def require_audit_role(
    principal: Principal = Depends(get_principal),
) -> Principal:
    """Guard for the audit-only read path. Not exposed by this ticket."""

    if principal.role != ROLE_AUDIT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "audit_role_required"},
        )
    return principal
