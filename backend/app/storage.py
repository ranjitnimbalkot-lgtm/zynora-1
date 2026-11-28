"""Media storage adapters: local filesystem (dev) and S3-compatible (production)."""
from __future__ import annotations

import mimetypes
import os
import re
import secrets
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image

from .config import settings

ALLOWED: dict[str, set[str]] = {
    "image": {"image/jpeg", "image/png", "image/webp", "image/gif"},
    "video": {"video/mp4", "video/webm", "video/quicktime"},
    "file": {
        "application/pdf", "text/plain", "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
}
EXTENSIONS = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif",
    "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov",
    "application/pdf": ".pdf", "text/plain": ".txt", "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
}


@dataclass
class StoredMedia:
    kind: str
    path: str
    url: str
    mime_type: str
    size: int
    original_name: str
    width: int | None = None
    height: int | None = None


def sniff_kind(mime: str) -> str:
    if mime in ALLOWED["image"]:
        return "image"
    if mime in ALLOWED["video"]:
        return "video"
    if mime in ALLOWED["file"]:
        return "file"
    raise HTTPException(415, "Unsupported file type")


async def process_upload(upload: UploadFile, allowed_kinds: set[str] | None = None) -> StoredMedia:
    """Read, validate and store one upload. Rejects oversized/forged media."""
    mime = (upload.content_type or "").split(";")[0].strip().lower()
    if mime not in mimetypes.types_map.values() and mime not in sum(ALLOWED.values(), set()):
        raise HTTPException(415, "Unsupported file type")
    kind = sniff_kind(mime)
    if allowed_kinds and kind not in allowed_kinds:
        raise HTTPException(415, f"Only {', '.join(sorted(allowed_kinds))} files are allowed here")
    limit = settings.max_image_mb if kind == "image" else settings.max_video_mb if kind == "video" else settings.max_upload_mb
    data = await upload.read(limit * 1024 * 1024 + 1)
    if len(data) > limit * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {limit} MB)")
    if not data:
        raise HTTPException(400, "Empty file")

    width = height = None
    # Verify declared image type against actual bytes; reject disguised executables.
    if kind == "image":
        try:
            with Image.open(__import__("io").BytesIO(data)) as img:
                width, height = img.size
                img.verify()
        except Exception as exc:
            raise HTTPException(415, "Invalid image file") from exc
    elif kind == "video" and not data[:12].startswith((b"\x00\x00\x00", b"\x1a\x45\xdf\xa3", b"RIFF")):
        raise HTTPException(415, "Invalid video file")

    original = unicodedata.normalize("NFKD", upload.filename or "file").encode("ascii", "ignore").decode()[:200]
    original = re.sub(r"[^A-Za-z0-9._-]", "_", original) or "file"
    ext = EXTENSIONS.get(mime, ".bin")
    stamp = datetime.now(timezone.utc).strftime("%Y/%m/%d")
    key = f"{kind}s/{stamp}/{secrets.token_hex(16)}{ext}"

    if settings.storage_backend == "s3":
        if not all([settings.s3_endpoint, settings.s3_bucket, settings.s3_access_key, settings.s3_secret_key]):
            raise HTTPException(503, "Object storage is not configured")
        try:
            import boto3  # optional dependency, only needed for S3 deployments
        except ImportError as exc:
            raise HTTPException(503, "S3 storage requires the boto3 package") from exc
        client = boto3.client(
            "s3", endpoint_url=settings.s3_endpoint, aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=settings.s3_secret_key, region_name=settings.s3_region,
        )
        client.put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=mime)
        url = f"{settings.s3_endpoint.rstrip('/')}/{settings.s3_bucket}/{key}"
    else:
        target = Path(settings.storage_dir) / key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        url = f"{settings.storage_public_base}/{key}"

    return StoredMedia(kind, key, url, mime, len(data), original, width, height)


def local_path(key: str) -> Path:
    """Resolve a stored key safely inside the storage root (path traversal safe)."""
    root = Path(settings.storage_dir).resolve()
    target = (root / key).resolve()
    if not target.is_relative_to(root):
        raise HTTPException(400, "Invalid media path")
    return target


def remove_media(path: str) -> None:
    if settings.storage_backend == "local":
        local_path(path).unlink(missing_ok=True)
    elif settings.s3_endpoint:
        try:
            import boto3

            boto3.client(
                "s3", endpoint_url=settings.s3_endpoint, aws_access_key_id=settings.s3_access_key,
                aws_secret_access_key=settings.s3_secret_key, region_name=settings.s3_region,
            ).delete_object(Bucket=settings.s3_bucket, Key=path)
        except ImportError:
            pass
