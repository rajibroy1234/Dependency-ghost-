"""Synchronous CPU-bound reconstruction worker for FastAPI BackgroundTasks.

This first classical pipeline assumes every input view shows the same printed 4x4
ArUco board and the object is contained in a 190 mm square footprint above that
board. Those capture constraints are surfaced as diagnostics; no pose is fabricated.
"""
from __future__ import annotations

import logging
import os
from pathlib import Path

import numpy as np
from PIL import Image

from app.db.database import SessionLocal
from app.db.models import Job, Photo, Project
from app.pipeline.reconstruction import (
    PipelineError,
    bake_texture_atlas,
    carve_visual_hull,
    detect_board_pose,
    export_mesh_glb,
    extract_silhouette,
    extract_surface,
)
from app.routes.projects import STORAGE_DIR

logger = logging.getLogger(__name__)
MARKER_MM = float(os.getenv("ARUCO_MARKER_MM", "40"))
BOARD_EDGE_MM = MARKER_MM * 4 + MARKER_MM * 0.25 * 3
GRID_RESOLUTION = min(96, max(24, int(os.getenv("VOXEL_RESOLUTION", "48"))))


def _update(job_id: str, *, status: str | None = None, progress: int | None = None, error: str | None = None) -> None:
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        if job is None:
            return
        if status is not None:
            job.status = status
        if progress is not None:
            job.progress = max(0, min(100, int(progress)))
        if error is not None:
            job.error = error[:2000]
        db.commit()


def run_reconstruction_job(job_id: str) -> None:
    """Process a queued project and persist status; errors never become fake success."""
    try:
        _update(job_id, status="processing", progress=2)
        with SessionLocal() as db:
            job = db.get(Job, job_id)
            if job is None:
                return
            project_id = job.project_id
            project = db.get(Project, project_id)
            if project is None:
                raise PipelineError("Project no longer exists")
            photos = list(db.query(Photo).filter(Photo.project_id == project_id).order_by(Photo.created_at, Photo.id).all())
            photo_paths = [STORAGE_DIR / "projects" / photo.storage_name for photo in photos]
        if len(photo_paths) < 2:
            raise PipelineError("At least two calibrated views are needed for space carving; use 4 or more for useful coverage")

        import cv2
        images: list[np.ndarray] = []
        for path in photo_paths:
            image = cv2.imread(str(path), cv2.IMREAD_COLOR)
            if image is None:
                raise PipelineError(f"Could not decode stored source image: {path.name}")
            images.append(image)
        _update(job_id, progress=8)

        cameras = []
        masks = []
        for index, image in enumerate(images):
            try:
                pose = detect_board_pose(image, MARKER_MM, min_markers=2, max_reprojection_error_px=4.0)
            except Exception as exc:
                raise PipelineError(f"View {index + 1}: camera pose unavailable. Keep at least two clear ArUco markers in every photo. {exc}") from exc
            h, w = image.shape[:2]
            # Conservative central foreground seed. GrabCut's output is validated below;
            # callers must keep the object centered and the background uncluttered.
            x, y = int(w * .20), int(h * .12)
            rect_w, rect_h = max(1, int(w * .60)), max(1, int(h * .76))
            try:
                segmentation = extract_silhouette(image, foreground_rect=(x, y, rect_w, rect_h), min_area=max(64, (h * w) // 5000))
            except Exception as exc:
                raise PipelineError(f"View {index + 1}: silhouette extraction failed. Center the object against a plain background. {exc}") from exc
            fraction = float(segmentation.mask.mean())
            if fraction < .002 or fraction > .82:
                raise PipelineError(f"View {index + 1}: segmentation covered {fraction:.0%} of the frame; improve contrast or use a cleaner background")
            cameras.append(pose.camera)
            masks.append(segmentation.mask)
            _update(job_id, progress=10 + round(35 * (index + 1) / len(images)))

        # Board coordinates from the printable target use millimetres: 190 mm wide.
        bounds = ((0., 0., 0.), (BOARD_EDGE_MM, BOARD_EDGE_MM, BOARD_EDGE_MM))
        hull = carve_visual_hull(cameras, masks, bounds, resolution=GRID_RESOLUTION, max_voxels=GRID_RESOLUTION ** 3)
        if int(hull.occupied.sum()) < 8:
            raise PipelineError("The silhouettes have no consistent visual hull. Verify the marker board is visible in every image and the views overlap.")
        _update(job_id, progress=60)
        mesh = extract_surface(hull, smoothing_iterations=2)
        mesh.uv, mesh.texture = bake_texture_atlas(mesh, cameras, images)
        _update(job_id, progress=82)

        output_dir = STORAGE_DIR / "projects" / project_id
        output_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        output = output_dir / "reconstruction.glb"
        export_mesh_glb(mesh, output)
        if not output.is_file() or output.stat().st_size < 64:
            raise PipelineError("GLB export did not produce a valid output file")
        _update(job_id, status="ready", progress=100, error=None)
        logger.info("Reconstruction job %s completed: %s (%d vertices)", job_id, output, len(mesh.vertices))
    except Exception as exc:
        logger.exception("Reconstruction job %s failed", job_id)
        _update(job_id, status="failed", progress=100, error=str(exc) or exc.__class__.__name__)
