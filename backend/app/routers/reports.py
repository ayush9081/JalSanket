"""Community flood reports: listing, photo upload and citizen submissions."""

from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.report import FloodReport
from app.models.timeline import TimelineEvent
from app.models.user import User
from app.schemas.report import (
    AutomatedRiskSignal,
    FloodReportCreate,
    FloodReportResponse,
    PhotoUploadRequest,
    PhotoUploadResponse,
)
from app.services.automated_risk_service import build_automated_risk_signals
from app.services.geo import haversine_km
from app.services.uploads import save_report_photo, validate_photo_url
from app.services.weather_service import fetch_weather
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/reports", tags=["Community Reports"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]

ReportStatusFilter = Literal["all", "unverified", "verified", "rejected"]
ReportCategoryFilter = Literal[
    "all", "waterlogging", "rising_water", "flooded_road", "blocked_route", "other"
]

CATEGORY_LABELS = {
    "waterlogging": "Waterlogging",
    "rising_water": "Rising water",
    "flooded_road": "Flooded road",
    "blocked_route": "Blocked route",
    "other": "Other",
}


@router.get(
    "",
    response_model=list[FloodReportResponse],
    summary="List community flood reports (newest first)",
)
def list_reports(
    db: DbSession,
    current_user: CurrentUser,
    status_filter: Annotated[ReportStatusFilter, Query(alias="status")] = "all",
    category: Annotated[ReportCategoryFilter, Query()] = "all",
    limit: Annotated[int, Query(ge=1, le=200)] = 60,
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
) -> list[FloodReportResponse]:
    # Community listing contains real citizen submissions only; seeded
    # sample_prototype rows are never shown as if they were live reports.
    stmt = select(FloodReport).where(FloodReport.data_label == "user_submitted")
    if status_filter != "all":
        stmt = stmt.where(FloodReport.status == status_filter)
    if category != "all":
        stmt = stmt.where(FloodReport.category == category)

    rows = list(
        db.scalars(
            stmt.order_by(FloodReport.created_at.desc(), FloodReport.id.desc()).limit(limit)
        )
    )
    items: list[FloodReportResponse] = []
    has_reference = lat is not None and lng is not None
    for row in rows:
        item = FloodReportResponse.model_validate(row)
        if has_reference:
            item.distance_km = round(haversine_km(lat, lng, row.lat, row.lng), 2)
        items.append(item)
    return items


@router.get(
    "/my",
    response_model=list[FloodReportResponse],
    summary="List reports submitted by the signed-in user (newest first)",
)
def list_my_reports(
    db: DbSession,
    current_user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[FloodReportResponse]:
    rows = db.scalars(
        select(FloodReport)
        .where(FloodReport.user_id == current_user.id)
        .order_by(FloodReport.created_at.desc(), FloodReport.id.desc())
        .limit(limit)
    )
    return [FloodReportResponse.model_validate(row) for row in rows]


@router.get(
    "/automated-risk",
    response_model=list[AutomatedRiskSignal],
    summary="Live automated flood/heavy-rain risk signals for an area",
    description=(
        "Returns clearly labelled live automated risk signals derived from "
        "Open-Meteo rainfall and NDMA SACHET/Open-Meteo alerts for the given "
        "coordinates. These are not user-submitted reports and are never "
        "written into the community reports table."
    ),
)
def list_automated_risk_signals(
    current_user: CurrentUser,
    lat: Annotated[float, Query(ge=-90, le=90)],
    lng: Annotated[float, Query(ge=-180, le=180)],
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> list[AutomatedRiskSignal]:
    clean_area = " ".join((area_name or "").split())[:120] or None
    snapshot = fetch_weather(lat, lng)
    return build_automated_risk_signals(
        snapshot=snapshot,
        lat=lat,
        lng=lng,
        area_name=clean_area,
    )


@router.post(
    "/photo",
    response_model=PhotoUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload an optional report photo (jpg / png / webp, max 5 MB)",
)
def upload_report_photo(
    payload: PhotoUploadRequest,
    current_user: CurrentUser,
) -> PhotoUploadResponse:
    metadata = save_report_photo(payload.filename, payload.content_type, payload.data)
    return PhotoUploadResponse(**metadata)


@router.post(
    "",
    response_model=FloodReportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a community flood report (always created as unverified)",
)
def create_report(
    payload: FloodReportCreate,
    db: DbSession,
    current_user: CurrentUser,
) -> FloodReportResponse:
    photo_url = validate_photo_url(payload.photo_url)
    created_at = datetime.now(timezone.utc)

    report = FloodReport(
        user_id=current_user.id,
        title=payload.title,
        category=payload.category,
        severity=payload.severity,
        description=payload.description,
        lat=payload.lat,
        lng=payload.lng,
        area_name=payload.area_name,
        status="unverified",  # always unverified until an administrator reviews it
        data_label="user_submitted",
        photo_url=photo_url,
        created_at=created_at,
    )
    db.add(report)
    db.flush()  # assigns report.id inside the same transaction

    category_label = CATEGORY_LABELS.get(payload.category, "Other")
    event = TimelineEvent(
        event_type="report",
        title=f"New community report: {payload.title}"[:180],
        details=(
            f"{current_user.name} submitted a {payload.severity} severity "
            f"{category_label.lower()} report for {payload.area_name}. "
            "Status: Unverified — awaiting administrator review."
        ),
        source_label="user_submitted",
        area_name=payload.area_name,
        timestamp=created_at,
    )
    db.add(event)
    db.commit()
    db.refresh(report)
    return FloodReportResponse.model_validate(report)
