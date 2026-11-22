import os
import io
from abc import ABC, abstractmethod
from typing import BinaryIO, Optional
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
    def __init__(self):
        import boto3
        from botocore.client import Config
        self.bucket = settings.OBJECT_STORAGE_BUCKET
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.OBJECT_STORAGE_ENDPOINT,
            aws_access_key_id=settings.OBJECT_STORAGE_ACCESS_KEY,
            aws_secret_access_key=settings.OBJECT_STORAGE_SECRET_KEY,
            config=Config(signature_version="s3v4"),
            region_name="us-east-1"
        )
        self.cache_dir = os.path.abspath(os.path.join(settings.LOCAL_STORAGE_PATH, "cache"))
        os.makedirs(self.cache_dir, exist_ok=True)

    def save(self, key: str, data: bytes) -> str:
        self.client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=data
        )
        # Also cache locally for immediate DuckDB parquet access
        cache_path = os.path.join(self.cache_dir, key.replace("/", "_"))
        with open(cache_path, "wb") as f:
            f.write(data)
        return key

    def get(self, key: str) -> bytes:
        response = self.client.get_object(Bucket=self.bucket, Key=key)
        return response["Body"].read()

    def delete(self, key: str) -> bool:
        try:
            self.client.delete_object(Bucket=self.bucket, Key=key)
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
