from __future__ import annotations

import io

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.database import Base, get_db
from app.main import _allowed_origins
from app.routes.auth import router as auth_router
from app.routes.pipeline import router as pipeline_router
from app.routes.projects import router as projects_router


@pytest.fixture()
def client(tmp_path, monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(engine)

    def override_db():
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    monkeypatch.setattr("app.routes.projects.STORAGE_DIR", tmp_path / "private")
    app = FastAPI()
    app.include_router(auth_router, prefix="/api")
    app.include_router(projects_router, prefix="/api")
    app.include_router(pipeline_router, prefix="/api")
    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(engine)
    engine.dispose()


def register(client: TestClient, email="owner@example.com") -> dict:
    response = client.post("/api/auth/register", json={"name": "Owner", "email": email, "password": "correct horse battery staple"})
    assert response.status_code == 201, response.text
    return response.json()


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_native_capacitor_origins_are_allowed_even_with_custom_cors_origins(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "https://example.com")

    assert "https://localhost" in _allowed_origins()
    assert "capacitor://localhost" in _allowed_origins()


def test_auth_register_login_me_refresh_and_token_type(client):
    tokens = register(client)
    assert set(tokens) == {"access_token", "refresh_token", "user"}
    assert set(tokens["user"]) == {"id", "name", "email"}
    assert client.get("/api/auth/me", headers=auth(tokens["access_token"])).json() == tokens["user"]
    assert client.get("/api/auth/me", headers=auth(tokens["refresh_token"])).status_code == 401
    login = client.post("/api/auth/login", json={"email": "OWNER@example.com", "password": "correct horse battery staple"})
    assert login.status_code == 200
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert refreshed.status_code == 200
    assert set(refreshed.json()) == {"access_token", "refresh_token"}
    assert client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "owner@example.com", "password": "wrong"}).status_code == 401


def test_calibration_board_pdf_requires_auth_and_has_pdf_signature(client):
    assert client.get("/api/calibration/aruco-board.pdf").status_code in (401, 403)
    tokens = register(client)
    response = client.get("/api/calibration/aruco-board.pdf", headers=auth(tokens["access_token"]))
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("application/pdf")
    assert response.content.startswith(b"%PDF-")


def test_projects_and_jobs_are_isolated_by_owner(client, monkeypatch):
    monkeypatch.setattr("app.pipeline.runner.run_reconstruction_job", lambda _job_id: None)
    owner = register(client)
    other = register(client, "other@example.com")
    created = client.post("/api/projects", json={"title": "Turntable"}, headers=auth(owner["access_token"]))
    assert created.status_code == 201
    project_id = created.json()["id"]
    assert len(client.get("/api/projects", headers=auth(owner["access_token"])).json()) == 1
    assert client.get("/api/projects", headers=auth(other["access_token"])).json() == []
    assert client.post(f"/api/projects/{project_id}/reconstruct", headers=auth(other["access_token"])).status_code == 404
    photo = _image_bytes("PNG")
    upload = client.post(f"/api/projects/{project_id}/photos", headers=auth(owner["access_token"]), files=[("images", ("a.png", photo, "image/png")), ("images", ("b.png", photo, "image/png"))])
    assert upload.status_code == 201
    job = client.post(f"/api/projects/{project_id}/reconstruct", headers=auth(owner["access_token"]))
    assert job.status_code == 202
    job_id = job.json()["job_id"]
    state = client.get(f"/api/jobs/{job_id}", headers=auth(owner["access_token"]))
    assert state.status_code == 200
    assert state.json() == {"status": "queued", "progress": 0, "project_id": project_id, "error": None}
    assert client.get(f"/api/projects/{project_id}/result", headers=auth(owner["access_token"])).status_code == 404
    assert client.get(f"/api/jobs/{job_id}", headers=auth(other["access_token"])).status_code == 404
    assert client.get("/api/projects").status_code == 403 or client.get("/api/projects").status_code == 401


def _image_bytes(fmt: str) -> bytes:
    image = Image.new("RGB", (8, 8), color="blue")
    out = io.BytesIO()
    image.save(out, format=fmt)
    return out.getvalue()


def test_upload_accepts_single_unmarked_photo_and_stores_generated_private_paths(client, tmp_path):
    tokens = register(client)
    headers = auth(tokens["access_token"])
    project = client.post("/api/projects", json={"title": "Upload"}, headers=headers).json()
    content = _image_bytes("PNG")
    response = client.post(
        f"/api/projects/{project['id']}/photos",
        headers=headers,
        files=[("images", ("../../not-used.png", content, "image/png"))],
    )
    assert response.status_code == 201, response.text
    assert response.json()["uploaded"] == 1
    stored = list((tmp_path / "private" / "projects").rglob("*"))
    files = [path for path in stored if path.is_file()]
    assert len(files) == 1
    assert files[0].name != "../../not-used.png"
    assert files[0].read_bytes() == content


def test_upload_detects_image_content_when_mime_type_is_wrong(client):
    tokens = register(client)
    headers = auth(tokens["access_token"])
    project = client.post("/api/projects", json={"title": "Upload"}, headers=headers).json()
    bad = client.post(f"/api/projects/{project['id']}/photos", headers=headers, files=[("images", ("bad.png", b"not an image", "image/png"))])
    assert bad.status_code == 415
    mislabeled = client.post(f"/api/projects/{project['id']}/photos", headers=headers, files=[("images", ("photo.bin", _image_bytes("PNG"), "application/octet-stream"))])
    assert mislabeled.status_code == 201, mislabeled.text
    assert mislabeled.json()["uploaded"] == 1


def test_single_uploaded_photo_can_start_a_3d_job_without_board_markers(client, monkeypatch):
    tokens = register(client)
    headers = auth(tokens["access_token"])
    project = client.post("/api/projects", json={"title": "One photo"}, headers=headers).json()
    uploaded = client.post(
        f"/api/projects/{project['id']}/photos",
        headers=headers,
        files=[("images", ("photo.png", _image_bytes("PNG"), "image/png"))],
    )
    assert uploaded.status_code == 201
    monkeypatch.setattr("app.pipeline.runner.run_reconstruction_job", lambda _job_id: None)

    job = client.post(f"/api/projects/{project['id']}/reconstruct", headers=headers)
    assert job.status_code == 202, job.text
    assert job.json()["job_id"]


def test_upload_rejects_files_over_20_mib(client):
    tokens = register(client)
    headers = auth(tokens["access_token"])
    project = client.post("/api/projects", json={"title": "Large upload"}, headers=headers).json()
    oversized = b"\x89PNG\r\n\x1a\n" + bytes(20 * 1024 * 1024)
    response = client.post(f"/api/projects/{project['id']}/photos", headers=headers, files=[("images", ("large.png", oversized, "image/png"))])
    assert response.status_code == 413
