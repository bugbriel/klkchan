"""Migration coverage uses a fresh disposable SQLite database, never the QA accounts."""
from alembic import command
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.api.deps import get_db
from app.core.config import settings
from app.core.migrate import alembic_config, upgrade_to_head
from app.core.security import create_access_token, hash_password
from app.main import create_app


def test_upgrade_from_auth_revision_preserves_related_data(tmp_path, monkeypatch):
    url = 'sqlite:///' + (tmp_path / 'migration-preservation.db').as_posix()
    monkeypatch.setattr(settings, 'database_url', url)
    command.upgrade(alembic_config(), '0002')
    engine = create_engine(url, connect_args={'check_same_thread': False})
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO users (id,username,email,password_hash,is_admin,created_at) VALUES (1,'migration_user','migration_user@example.com',:hash,0,CURRENT_TIMESTAMP)"), {'hash': hash_password('fixture-only-password')})
        conn.execute(text("INSERT INTO communities (id,slug,name,description,kind,allow_anonymous,created_by,created_at) VALUES (1,'migration-test','Migration Test','','tema',1,1,CURRENT_TIMESTAMP)"))
        conn.execute(text("INSERT INTO memberships (id,user_id,community_id,role,joined_at) VALUES (1,1,1,'admin',CURRENT_TIMESTAMP)"))
        conn.execute(text("INSERT INTO posts (id,community_id,author_id,title,body,kind,is_anonymous,score,comment_count,deleted,created_at) VALUES (1,1,1,'Fixture post','content','text',0,0,0,0,CURRENT_TIMESTAMP)"))
        conn.execute(text("INSERT INTO auth_sessions (id,user_id,token_hash,expires_at) VALUES ('migration-session',1,'fixture-token-hash',4102444800)"))
        queries = ['SELECT id,username,email,password_hash,is_admin FROM users', 'SELECT id,slug,name,created_by FROM communities', 'SELECT id,user_id,community_id,role FROM memberships', 'SELECT id,community_id,author_id,title,body FROM posts', 'SELECT id,user_id,token_hash,expires_at FROM auth_sessions']
        before = [conn.execute(text(q)).all() for q in queries]
    upgrade_to_head()
    head = ScriptDirectory.from_config(alembic_config()).get_current_head()
    with engine.connect() as conn:
        assert [conn.execute(text(q)).all() for q in queries] == before
        assert conn.execute(text('PRAGMA foreign_key_check')).all() == []
        assert conn.execute(text('SELECT version_num FROM alembic_version')).scalar_one() == head
    factory = sessionmaker(engine, expire_on_commit=False)
    def db_override():
        with factory() as db:
            yield db
    app = create_app()
    app.dependency_overrides[get_db] = db_override
    client = TestClient(app)
    token = create_access_token(1, 'migration-session')
    assert client.get('/api/v1/users/me', headers={'Authorization': 'Bearer ' + token}).status_code == 200
    assert client.post('/api/v1/auth/token', data={'username': 'migration_user', 'password': 'fixture-only-password'}).status_code == 200
    client.close()
    engine.dispose()
