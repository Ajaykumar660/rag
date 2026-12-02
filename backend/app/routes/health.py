from fastapi import APIRouter

from app.models.schemas import HealthResponse
from app.services.stats_service import StatsService


router = APIRouter(prefix="/api", tags=["Health"])


@router.get("/health", response_model=HealthResponse)
def health_check():
    service = StatsService()
    return service.get_health()
