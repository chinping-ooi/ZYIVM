import argparse

import uvicorn

from app.core.config import get_settings


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the local Zyrels API")
    parser.add_argument("--reload", action="store_true")
    arguments = parser.parse_args()
    settings = get_settings()
    uvicorn.run(
        "app.main:app",
        host=settings.app_host,
        port=settings.app_port,
        reload=arguments.reload,
        log_level=settings.log_level.lower(),
    )


if __name__ == "__main__":
    main()
