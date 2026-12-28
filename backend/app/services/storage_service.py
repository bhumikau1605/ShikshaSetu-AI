"""Pluggable PDF binary storage: MinIO / S3-compatible (default) or local disk."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import boto3
from botocore.client import Config
from botocore.exceptions import ClientError

from app.config import settings

_s3_client: Any = None


def _get_s3() -> Any:
    global _s3_client
    if _s3_client is None:
        _s3_client = boto3.client(
            "s3",
            endpoint_url=settings.MINIO_ENDPOINT,
            aws_access_key_id=settings.MINIO_ACCESS_KEY,
            aws_secret_access_key=settings.MINIO_SECRET_KEY,
            region_name=settings.MINIO_REGION,
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        )
    return _s3_client


def _ensure_bucket() -> None:
    s3 = _get_s3()
    try:
        s3.head_bucket(Bucket=settings.MINIO_BUCKET)
    except ClientError:
        s3.create_bucket(Bucket=settings.MINIO_BUCKET)


def put_pdf(object_key: str, content: bytes) -> str:
    """Store PDF bytes and return the stored key/path."""
    if settings.STORAGE_DRIVER == "minio":
        _ensure_bucket()
        _get_s3().put_object(
            Bucket=settings.MINIO_BUCKET,
            Key=object_key,
            Body=content,
            ContentType="application/pdf",
        )
        return object_key

    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    path = (settings.UPLOAD_DIR / Path(object_key).name).resolve()
    path.write_bytes(content)
    return str(path)


def get_pdf_bytes(stored_ref: str) -> bytes | None:
    """Fetch PDF bytes by object key (minio) or path (local)."""
    if settings.STORAGE_DRIVER == "minio":
        try:
            obj = _get_s3().get_object(Bucket=settings.MINIO_BUCKET, Key=stored_ref)
            return obj["Body"].read()
        except ClientError:
            return None

    path = Path(stored_ref).resolve()
    if not path.exists():
        return None
    return path.read_bytes()


def delete_pdf_object(stored_ref: str) -> None:
    """Remove stored PDF object (ignores already-missing objects)."""
    if settings.STORAGE_DRIVER == "minio":
        try:
            _get_s3().delete_object(Bucket=settings.MINIO_BUCKET, Key=stored_ref)
        except ClientError:
            pass
        return

    path = Path(stored_ref).resolve()
    path.unlink(missing_ok=True)
