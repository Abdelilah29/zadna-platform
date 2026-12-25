from fastapi import APIRouter

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check() -> dict[str, str]:
    """Liveness probe. No database access (contract section 9.4)."""
    return {"status": "ok"}
