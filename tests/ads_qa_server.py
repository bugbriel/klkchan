"""Disposable backend for Playwright only. No configured/local user DB is used."""
import os
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def main():
    with tempfile.TemporaryDirectory(prefix='klk-ads-playwright-') as folder:
        os.environ.update({
            'DATABASE_URL': 'sqlite:///' + (Path(folder) / 'qa.db').as_posix(),
            'SECRET_KEY': 'qa-playwright-only-secret-not-for-production-123',
            'APP_ENV': 'qa', 'ADS_QA_ENABLED': 'true', 'ADS_QA_USER_IDS': '[1,2,3]',
            'CORS_ORIGINS': '["http://localhost:3100"]', 'RATE_LIMIT_ENABLED': 'false',
            'MIGRATE_ON_STARTUP': 'false', 'AUTH_COOKIE_SECURE': 'false',
            'UPLOAD_DIR': str(Path(folder) / 'uploads'),
        })
        from app.core.migrate import upgrade_to_head
        from app.core.database import SessionLocal
        from app.core.security import hash_password
        from app.models import User
        from app.services.seed import seed_communities
        upgrade_to_head()
        with SessionLocal() as db:
            for username in ('advertiser_qa', 'viewer_qa', 'admin_qa'):
                db.add(User(username=username, email=username + '@example.com', password_hash=hash_password('QA-test-password-1'), is_admin=username == 'admin_qa'))
            seed_communities(db)
            db.commit()
        import uvicorn
        uvicorn.run('app.main:app', host='127.0.0.1', port=8100, access_log=False)


if __name__ == '__main__':
    main()
