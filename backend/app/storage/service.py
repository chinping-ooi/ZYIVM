from urllib.parse import urlparse

from supabase import Client, create_client

from app.common.errors import AppError
from app.core.config import Settings


def storage_configuration_error(settings: Settings) -> str | None:
    if not (
        settings.supabase_url.strip()
        and settings.supabase_secret_key.get_secret_value().strip()
    ):
        return "Set SUPABASE_URL and SUPABASE_SECRET_KEY in the backend environment."
    try:
        parsed = urlparse(settings.supabase_url)
    except ValueError:
        return "SUPABASE_URL must be a valid HTTPS project URL."
    if parsed.scheme != "https" or not parsed.hostname:
        return "SUPABASE_URL must be a valid HTTPS project URL."
    if not settings.supabase_storage_bucket.strip():
        return "Set a private SUPABASE_STORAGE_BUCKET."
    return None


class StorageService:
    """Backend-only private Storage access; no network request during startup."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client: Client | None = None

    @property
    def client(self) -> Client:
        message = storage_configuration_error(self.settings)
        if message:
            raise AppError("storage_configuration_required", message)
        if self._client is None:
            self._client = create_client(
                self.settings.supabase_url,
                self.settings.supabase_secret_key.get_secret_value(),
            )
        return self._client

    def upload(self, path: str, content: bytes, content_type: str) -> None:
        if (
            not path
            or path.startswith(("/", "\\"))
            or "\\" in path
            or any(part in {"", ".", ".."} for part in path.split("/"))
        ):
            raise AppError("invalid_storage_path", "Use a relative object path.", 422)
        try:
            self.client.storage.from_(self.settings.supabase_storage_bucket).upload(
                path,
                content,
                file_options={"content-type": content_type, "upsert": "false"},
            )
        except AppError:
            raise
        except Exception as error:
            # SDK errors can contain request URLs. Never return them to the browser.
            raise AppError("storage_unavailable", "Storage upload failed.") from error
