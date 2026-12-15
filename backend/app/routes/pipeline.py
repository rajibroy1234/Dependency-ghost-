from __future__ import annotations

import os
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask

from app.auth.dependencies import get_current_user
from app.db.models import User
from app.pipeline.reconstruction import PipelineError, generate_marker_board_pdf

router = APIRouter(tags=["calibration"])


def _remove_file(path: str) -> None:
    try:
        os.unlink(path)
    except FileNotFoundError:
        pass


@router.get("/calibration/aruco-board.pdf")
def download_calibration_board(_: User = Depends(get_current_user)) -> FileResponse:
    fd, path = tempfile.mkstemp(prefix="ghost-canvas-aruco-", suffix=".pdf")
    os.close(fd)
    try:
        marker_mm = float(os.getenv("ARUCO_MARKER_MM", "40"))
        generate_marker_board_pdf(Path(path), marker_mm=marker_mm, gap_mm=marker_mm * 0.25)
    except (RuntimeError, PipelineError) as exc:
        _remove_file(path)
        raise HTTPException(status_code=503, detail=f"Calibration board generation unavailable: {exc}") from exc
    return FileResponse(
        path,
        media_type="application/pdf",
        filename="ghost-canvas-aruco-board.pdf",
        background=BackgroundTask(_remove_file, path),
    )
