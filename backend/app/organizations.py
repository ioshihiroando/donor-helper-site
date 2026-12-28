import hashlib
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from sqlalchemy.orm import Session

from app.auth import ADMIN_API_KEY, require_admin_key
from app.database import get_db
from app.models import Event, Organization
from app.schemas import EventResponse, OrganizationProfile, OrganizationResponse

router = APIRouter(prefix="/api/admin", tags=["Организации"])
admin_only = [Depends(require_admin_key)]


def hash_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def current_organization(
    response: Response,
    x_admin_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> Organization | None:
    """None означает проверенный ключ главного администратора."""
    response.headers["Cache-Control"] = "no-store"
    if x_admin_key and ADMIN_API_KEY and secrets.compare_digest(
        x_admin_key.encode(), ADMIN_API_KEY.encode()
    ):
        return None
    if x_admin_key:
        org = db.query(Organization).filter_by(key_hash=hash_key(x_admin_key)).first()
        if org:
            return org
    raise HTTPException(403, "Ключ неверный или отозван")


def find_organization(db, org_id):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(404, "Организация не найдена")
    return org


@router.get("/session")
def session(org: Organization | None = Depends(current_organization)):
    if org is None:
        return {"role": "admin"}
    return {"role": "organization", "profile": OrganizationResponse.model_validate(org)}


@router.get("/events", response_model=list[EventResponse])
def list_events(
    org: Organization | None = Depends(current_organization),
    db: Session = Depends(get_db),
):
    query = db.query(Event)
    if org:
        query = query.filter_by(organization_id=org.id)
    return query.order_by(Event.starts_at).all()


@router.get("/organizations", dependencies=admin_only, response_model=list[OrganizationResponse])
def organizations(db: Session = Depends(get_db)):
    return db.query(Organization).order_by(Organization.name).all()


@router.post("/organizations", dependencies=admin_only, response_model=OrganizationResponse, status_code=201)
def create_organization(profile: OrganizationProfile, db: Session = Depends(get_db)):
    org = Organization(**profile.model_dump())
    db.add(org)
    db.commit()
    db.refresh(org)
    return org


@router.put("/organizations/{org_id}", response_model=OrganizationResponse)
def edit_profile(
    org_id: int,
    profile: OrganizationProfile,
    org: Organization | None = Depends(current_organization),
    db: Session = Depends(get_db),
):
    if org and org.id != org_id:
        raise HTTPException(403, "Можно изменить только свой профиль")
    target = find_organization(db, org_id)
    for field, value in profile.model_dump().items():
        setattr(target, field, value)
    db.commit()
    db.refresh(target)
    return target


@router.post("/organizations/{org_id}/key", dependencies=admin_only)
def issue_key(org_id: int, response: Response, db: Session = Depends(get_db)):
    org = find_organization(db, org_id)
    key = secrets.token_urlsafe(32)
    org.key_hash = hash_key(key)
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return {"key": key}


@router.delete("/organizations/{org_id}/key", dependencies=admin_only)
def revoke_key(org_id: int, db: Session = Depends(get_db)):
    org = find_organization(db, org_id)
    org.key_hash = None
    db.commit()
    return {"detail": "Доступ отключён"}
