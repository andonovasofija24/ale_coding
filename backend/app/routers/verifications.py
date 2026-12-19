"""
Admin: the documents people uploaded to prove who they are (an index, a staff or an academy document).

  GET  /admin/verifications?status=pending     the queue, with what they typed and what the AI read
  GET  /admin/verifications/{id}/document      the picture (only while the request waits)
  POST /admin/verifications/{id}/decide        approve / reject (with a reason the person sees in the app)

The picture and what the AI read from it are deleted as soon as the admin decides; only the outcome stays.
"""
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_admin
from app.database import get_db
from app.models.user import User, VerificationRequest
from app.services import mailer, observability

router = APIRouter(prefix="/admin/verifications", tags=["admin-verifications"])


class DecideIn(BaseModel):
    approve: bool
    reason: str = Field("", max_length=500)


def _out(vr: VerificationRequest, u: User) -> dict:
    return {"id": str(vr.id), "kind": vr.kind, "status": vr.status, "reason": vr.reason,
            "created_at": vr.created_at.isoformat() + "Z",
            "decided_at": vr.decided_at.isoformat() + "Z" if vr.decided_at else None,
            "claimed": vr.claimed or {}, "ai_check": vr.ai_check or {}, "has_document": vr.document is not None,
            "user": {"id": str(u.id), "name": u.name, "email": u.email, "category": u.category,
                     "staff_position": u.staff_position, "institution": u.institution}}


@router.get("")
async def queue(status: str = "pending", db: AsyncSession = Depends(get_db), _: User = Depends(get_current_admin)):
    stmt = select(VerificationRequest, User).join(User, User.id == VerificationRequest.user_id)
    if status != "all":
        stmt = stmt.where(VerificationRequest.status == status)
    rows = (await db.execute(stmt.order_by(VerificationRequest.created_at.desc()).limit(200))).all()
    pending = len((await db.execute(select(VerificationRequest.id).where(VerificationRequest.status == "pending"))).all())
    return {"requests": [_out(vr, u) for vr, u in rows], "pending": pending}


@router.get("/{rid}/document")
async def document(rid: uuid.UUID, db: AsyncSession = Depends(get_db), admin: User = Depends(get_current_admin)):
    vr = await db.get(VerificationRequest, rid)
    if vr is None or vr.document is None:
        raise HTTPException(status_code=404, detail="Not found")
    await observability.activity("verification_document_viewed", request=str(vr.id))   # who looked, for the record
    return Response(vr.document, media_type=vr.document_type or "image/jpeg",
                    headers={"Cache-Control": "no-store", "Content-Disposition": "inline"})


async def apply_decision(db, vr: VerificationRequest, user: User, approve: bool, reason: str, admin: User | None) -> None:
    """Approve / reject, delete the picture and what was read, and update the account."""
    from app.routers.auth import _settle
    vr.status = "approved" if approve else "rejected"
    vr.reason = "" if approve else reason.strip()
    vr.decided_at, vr.decided_by = datetime.utcnow(), admin.id if admin else None
    vr.document = None
    check = dict(vr.ai_check or {})
    check.pop("read", None)
    vr.ai_check = check
    if approve:
        user.verification = "verified"
        _settle(user)
    else:
        user.verification = "rejected"
    # the person sees the outcome on the home page and on "Потврда на сметката"; while the platform sends e-mail,
    # also by e-mail (with the reason, when rejected)
    if mailer.enabled():
        if approve:
            lines = [f"Здраво {user.name},", "Документот е прегледан и сметката на ALE е потврдена. "
                     + ("Ги имате алатките за наставник." if user.role == "teacher" else "Сега имате пристап до сè на платформата.")]
        else:
            lines = [f"Здраво {user.name},", f"Документот не е прифатен. Причина: {vr.reason}",
                     "Може да испратите нов документ од страницата „Потврда на сметката“."]
        await mailer.send(user.email, "Сметката на ALE е потврдена" if approve else "Документот за ALE не е прифатен",
                          lines, ("Отвори ALE", await mailer.link("/verification")))


@router.post("/{rid}/decide")
async def decide(rid: uuid.UUID, body: DecideIn, db: AsyncSession = Depends(get_db),
                 admin: User = Depends(get_current_admin)):
    vr = await db.get(VerificationRequest, rid)
    if vr is None:
        raise HTTPException(status_code=404, detail="Not found")
    if vr.status != "pending":
        raise HTTPException(status_code=409, detail="verif.decided")
    if not body.approve and not body.reason.strip():
        raise HTTPException(status_code=422, detail="verif.reasonNeeded")
    user = await db.get(User, vr.user_id)
    await apply_decision(db, vr, user, body.approve, body.reason, admin)
    await db.commit()
    await observability.activity("verification_decided", member=user.id, approve=body.approve, kind=vr.kind)
    return _out(vr, user)
