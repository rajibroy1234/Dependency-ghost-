from __future__ import annotations

import io
import os
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.db.database import get_db
from app.db.models import Job, Photo, Project, User

register_heif_opener()

router = APIRouter(tags=["projects"])
MAX_FILES = 30
MAX_FILE_BYTES = 20 * 1024 * 1024
IMAGE_FORMATS = {
    "JPEG": ("image/jpeg", ".jpg"),
    "PNG": ("image/png", ".png"),
    "WEBP": ("image/webp", ".webp"),
    "BMP": ("image/bmp", ".bmp"),
    "TIFF": ("image/tiff", ".tiff"),
}
STORAGE_DIR = Path(os.getenv("STORAGE_DIR", "./private_storage")).expanduser().resolve()


class ProjectCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)


def _project_dict(project: Project) -> dict:
    jobs = sorted(project.jobs, key=lambda item: item.created_at)
    current = jobs[-1] if jobs else None
    result = STORAGE_DIR / "projects" / project.id / "reconstruction.glb"
    ready = bool(current and current.status == "ready" and result.is_file())
    return {
        "id": project.id,
        "title": project.title,
        "created_at": project.created_at.isoformat(),
        "photo_count": len(project.photos),
        "status": current.status if current else ("uploaded" if project.photos else "draft"),
        "result_url": f"/api/projects/{project.id}/result" if ready else None,
        "warning": current.error if current and current.status == "ready" else None,
    }


def _owned_project(db: Session, project_id: str, user_id: str) -> Project:
    project = db.scalar(select(Project).where(Project.id == project_id, Project.owner_id == user_id))
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.get("/projects")
def list_projects(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    projects = db.scalars(select(Project).where(Project.owner_id == user.id).order_by(Project.created_at.desc())).all()
    return [_project_dict(project) for project in projects]


@router.post("/projects", status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Title cannot be blank")
    project = Project(owner_id=user.id, title=title)
    db.add(project)
    db.commit()
    db.refresh(project)
    return _project_dict(project)


def _validate_image(data: bytes) -> tuple[bytes, str, str]:
    try:
        with Image.open(io.BytesIO(data)) as image:
            image_format = image.format
            image.verify()
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=415, detail="File is not a valid, supported image")
    if image_format in IMAGE_FORMATS:
        media_type, extension = IMAGE_FORMATS[image_format]
        return data, media_type, extension
    try:
        with Image.open(io.BytesIO(data)) as image:
            image.seek(0)
            normalized = ImageOps.exif_transpose(image).convert("RGB")
            output = io.BytesIO()
            normalized.save(output, format="JPEG", quality=92, optimize=True)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(status_code=415, detail="Image could not be converted for upload") from exc
    return output.getvalue(), "image/jpeg", ".jpg"


@router.post("/projects/{project_id}/photos", status_code=status.HTTP_201_CREATED)
async def upload_photos(
    project_id: str,
    images: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project = _owned_project(db, project_id, user.id)
    if not images or len(images) > MAX_FILES:
        raise HTTPException(status_code=400, detail=f"Upload between 1 and {MAX_FILES} images")
    folder = (STORAGE_DIR / "projects" / project.id).resolve()
    if not folder.is_relative_to(STORAGE_DIR):
        raise HTTPException(status_code=400, detail="Invalid storage path")
    validated: list[tuple[bytes, str, str]] = []
    for upload in images:
        data = await upload.read(MAX_FILE_BYTES + 1)
        if len(data) > MAX_FILE_BYTES:
            raise HTTPException(status_code=413, detail="Each image must be at most 20 MB")
        normalized, media, ext = _validate_image(data)
        validated.append((normalized, media, ext))
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    created: list[Photo] = []
    written: list[Path] = []
    try:
        for data, media, ext in validated:
            generated = f"{uuid.uuid4().hex}{ext}"
            destination = folder / generated
            if not destination.resolve().is_relative_to(folder):
                raise HTTPException(status_code=400, detail="Invalid storage path")
            with destination.open("xb") as output:
                output.write(data)
            os.chmod(destination, 0o600)
            written.append(destination)
            photo = Photo(project_id=project.id, storage_name=f"{project.id}/{generated}", media_type=media, size_bytes=len(data))
            db.add(photo)
            created.append(photo)
        db.commit()
    except Exception:
        db.rollback()
        for path in written:
            path.unlink(missing_ok=True)
        raise
    return {"uploaded": len(created), "photo_ids": [photo.id for photo in created]}


@router.post("/projects/{project_id}/reconstruct", status_code=status.HTTP_202_ACCEPTED)
def reconstruct(project_id: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = _owned_project(db, project_id, user.id)
    if not project.photos:
        raise HTTPException(status_code=422, detail="Upload at least one photo before starting 3D generation")
    job = Job(project_id=project.id, status="queued", progress=0)
    db.add(job)
    db.commit()
    db.refresh(job)
    from app.pipeline.runner import run_reconstruction_job
    background_tasks.add_task(run_reconstruction_job, job.id)
    return {"job_id": job.id}


@router.get("/jobs/{job_id}")
def get_job(job_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    job = db.scalar(select(Job).join(Project, Job.project_id == Project.id).where(Job.id == job_id, Project.owner_id == user.id))
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"status": job.status, "progress": job.progress, "project_id": job.project_id, "error": job.error}


@router.get("/projects/{project_id}/result")
def download_project_result(project_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = _owned_project(db, project_id, user.id)
    latest_job = max(project.jobs, key=lambda item: item.created_at, default=None)
    if latest_job is None or latest_job.status != "ready":
        raise HTTPException(status_code=404, detail="Reconstruction result is not available")
    result = (STORAGE_DIR / "projects" / project.id / "reconstruction.glb").resolve()
    if not result.is_relative_to((STORAGE_DIR / "projects").resolve()) or not result.is_file():
        raise HTTPException(status_code=404, detail="Reconstruction result is not available")
    return FileResponse(result, media_type="model/gltf-binary", filename=f"ghost-canvas-{project.id}.glb")
