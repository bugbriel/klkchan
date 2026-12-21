"""Disposable localhost-only API for browser authentication tests."""
import os
import secrets
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with tempfile.TemporaryDirectory(prefix="klk-auth-e2e-") as folder:
    os.environ.update({
        "DATABASE_URL": "sqlite:///" + (Path(folder) / "test.db").as_posix(),
        "MIGRATE_ON_STARTUP": "false", "APP_ENV": "qa", "RATE_LIMIT_ENABLED": "false",
        "SECRET_KEY": secrets.token_urlsafe(48), "SMTP_HOST": "127.0.0.1",
        "UPLOAD_DIR": str(Path(folder) / "media"), "CORS_ORIGINS": '["http://localhost:3100"]',
    })
    import app.models  # noqa: F401
    from app.core.database import Base, engine
    Base.metadata.create_all(engine)
    from fastapi import Header, HTTPException
    import jwt
    import time
    from app.core.config import settings
    from app.core.security import access_payload
    from app.main import app

    @app.get('/__qa/expired-token')
    def expired_token(authorization: str = Header(default='')):
        scheme, _, credential = authorization.partition(' ')
        payload = access_payload(credential) if scheme.lower() == 'bearer' else None
        if not payload:
            raise HTTPException(401)
        payload['exp'] = int(time.time()) - 60
        return {'token': jwt.encode(payload, settings.secret_key, algorithm='HS256')}

    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8100, access_log=False)
