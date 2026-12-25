import os
import io
import hmac
import hashlib
import datetime
import urllib.parse
from abc import ABC, abstractmethod
from typing import BinaryIO, Optional
import httpx
from app.core.config import settings

class StorageProvider(ABC):
    @abstractmethod
    def save(self, key: str, data: bytes) -> str:
        """Save bytes and return storage path / key"""
        pass

    @abstractmethod
    def get(self, key: str) -> bytes:
        """Get bytes by key"""
        pass

    @abstractmethod
    def delete(self, key: str) -> bool:
        """Delete object by key"""
        pass

    @abstractmethod
    def get_local_path(self, key: str) -> str:
        """Return a readable local file path or cache path for DuckDB / Parquet"""
        pass

class LocalStorageProvider(StorageProvider):
    def __init__(self, base_dir: Optional[str] = None):
        self.base_dir = os.path.abspath(base_dir or settings.LOCAL_STORAGE_PATH)
        os.makedirs(self.base_dir, exist_ok=True)

    def _resolve(self, key: str) -> str:
        safe_key = key.lstrip("/\\")
        path = os.path.abspath(os.path.join(self.base_dir, safe_key))
        if not path.startswith(self.base_dir):
            raise ValueError("Path traversal attempt detected")
        return path

    def save(self, key: str, data: bytes) -> str:
        path = self._resolve(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
        return path

    def get(self, key: str) -> bytes:
        path = self._resolve(key)
        if not os.path.exists(path):
            raise FileNotFoundError(f"Storage key {key} not found")
        with open(path, "rb") as f:
            return f.read()

    def delete(self, key: str) -> bool:
        path = self._resolve(key)
        if os.path.exists(path):
            try:
                os.remove(path)
                return True
            except Exception:
                return False
        return False

    def get_local_path(self, key: str) -> str:
        return self._resolve(key)

class MinioStorageProvider(StorageProvider):
    """Minimal S3-compatible client (SigV4) built on httpx.

    Replaces boto3/botocore (~30 MB) in the serverless bundle.
    """

    def __init__(self):
        self.endpoint = settings.OBJECT_STORAGE_ENDPOINT.rstrip("/")
        self.bucket = settings.OBJECT_STORAGE_BUCKET
        self.access_key = settings.OBJECT_STORAGE_ACCESS_KEY
        self.secret_key = settings.OBJECT_STORAGE_SECRET_KEY
        self.region = "us-east-1"
        self._client = httpx.Client(timeout=60.0)
        self.cache_dir = os.path.abspath(os.path.join(settings.LOCAL_STORAGE_PATH, "cache"))
        os.makedirs(self.cache_dir, exist_ok=True)

    def _object_url(self, key: str) -> str:
        return f"{self.endpoint}/{self.bucket}/{urllib.parse.quote(key.lstrip('/'), safe='/')}"

    @staticmethod
    def _hmac(key: bytes, message: str) -> bytes:
        return hmac.new(key, message.encode("utf-8"), hashlib.sha256).digest()

    def _authorization(self, method: str, key: str, payload_hash: str) -> dict:
        parsed = urllib.parse.urlparse(self.endpoint)
        host = parsed.netloc
        canonical_uri = "/" + urllib.parse.quote(f"{self.bucket}/{key.lstrip('/')}", safe="/~")
        now = datetime.datetime.now(datetime.timezone.utc)
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")
        date_stamp = now.strftime("%Y%m%d")

        signed_headers = "host;x-amz-content-sha256;x-amz-date"
        canonical_headers = (
            f"host:{host}\n"
            f"x-amz-content-sha256:{payload_hash}\n"
            f"x-amz-date:{amz_date}\n"
        )
        canonical_request = "\n".join([
            method,
            canonical_uri,
            "",
            canonical_headers,
            signed_headers,
            payload_hash,
        ])
        scope = f"{date_stamp}/{self.region}/s3/aws4_request"
        string_to_sign = "\n".join([
            "AWS4-HMAC-SHA256",
            amz_date,
            scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ])

        signing_key = self._hmac(("AWS4" + self.secret_key).encode("utf-8"), date_stamp)
        signing_key = self._hmac(signing_key, self.region)
        signing_key = self._hmac(signing_key, "s3")
        signing_key = self._hmac(signing_key, "aws4_request")
        signature = hmac.new(signing_key, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

        return {
            "Host": host,
            "x-amz-date": amz_date,
            "x-amz-content-sha256": payload_hash,
            "Authorization": (
                f"AWS4-HMAC-SHA256 Credential={self.access_key}/{scope}, "
                f"SignedHeaders={signed_headers}, Signature={signature}"
            ),
        }

    def _request(self, method: str, key: str, data: bytes = b"") -> httpx.Response:
        payload_hash = hashlib.sha256(data).hexdigest()
        headers = self._authorization(method, key, payload_hash)
        return self._client.request(method, self._object_url(key), content=data or None, headers=headers)

    def save(self, key: str, data: bytes) -> str:
        response = self._request("PUT", key, data)
        if response.status_code >= 400:
            raise RuntimeError(f"Object storage upload failed with status {response.status_code}")
        # Also cache locally for immediate DuckDB parquet access
        cache_path = os.path.join(self.cache_dir, key.replace("/", "_"))
        with open(cache_path, "wb") as f:
            f.write(data)
        return key

    def get(self, key: str) -> bytes:
        response = self._request("GET", key)
        if response.status_code == 404:
            raise FileNotFoundError(f"Storage key {key} not found")
        if response.status_code >= 400:
            raise RuntimeError(f"Object storage download failed with status {response.status_code}")
        return response.content

    def delete(self, key: str) -> bool:
        try:
            response = self._request("DELETE", key)
            if response.status_code >= 400:
                return False
            cache_path = os.path.join(self.cache_dir, key.replace("/", "_"))
            if os.path.exists(cache_path):
                os.remove(cache_path)
            return True
        except Exception:
            return False

    def get_local_path(self, key: str) -> str:
        cache_path = os.path.join(self.cache_dir, key.replace("/", "_"))
        if not os.path.exists(cache_path):
            data = self.get(key)
            with open(cache_path, "wb") as f:
                f.write(data)
        return cache_path

def get_storage() -> StorageProvider:
    if settings.OBJECT_STORAGE_BACKEND == "minio":
        try:
            return MinioStorageProvider()
        except Exception:
            return LocalStorageProvider()
    return LocalStorageProvider()
