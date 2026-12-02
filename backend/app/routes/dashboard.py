from fastapi import APIRouter

from app.models.schemas import DashboardStatsResponse
from app.services.stats_service import StatsService


router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats():
    service = StatsService()
    return service.get_dashboard_stats()
