"""Real backend process restart, isolated database and loopback socket only."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

import httpx


def test_revocation_survives_backend_process_restart(tmp_path):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    root = Path(__file__).resolve().parents[1]
    env = {**os.environ, 'DATABASE_URL': 'sqlite:///' + (tmp_path / 'restart.db').as_posix(),
        'SECRET_KEY': 'test-only-stable-secret-for-restart-123456789',
        'MIGRATE_ON_STARTUP': 'true', 'RATE_LIMIT_ENABLED': 'false', 'AUTH_COOKIE_SECURE': 'false'}
    def start():
        process = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1',
            '--port', str(port), '--no-access-log'], cwd=root, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            if process.poll() is not None:
                raise AssertionError('Isolated backend failed to start')
            try:
                if httpx.get(f'http://127.0.0.1:{port}/health', timeout=1).status_code == 200:
                    return process
            except httpx.TransportError:
                pass
            time.sleep(.1)
        process.terminate()
        process.wait(timeout=10)
        raise AssertionError('Isolated backend startup timed out')
    process = start()
    client = httpx.Client(base_url=f'http://127.0.0.1:{port}', headers={'X-KLK-CSRF': '1'})
    try:
        assert client.post('/api/v1/auth/register', json={'username':'restart_qa','email':'qa@example.com','password':'test-password'}).status_code == 201
        login = client.post('/api/v1/auth/token', data={'username':'restart_qa','password':'test-password'})
        access = login.json()['access_token']
        old = client.cookies.get('klk_refresh')
        assert client.post('/api/v1/auth/refresh').status_code == 200
        current = client.cookies.get('klk_refresh')
        process.terminate()
        process.wait(timeout=10)
        process = start()
        client.cookies.clear()
        client.cookies.set('klk_refresh', old)
        assert client.post('/api/v1/auth/refresh').status_code == 401
        client.cookies.clear()
        client.cookies.set('klk_refresh', current)
        assert client.get('/api/v1/users/me', headers={'Authorization': 'Bearer ' + access}).status_code == 200
        assert client.post('/api/v1/auth/logout').status_code == 204
        process.terminate()
        process.wait(timeout=10)
        process = start()
        assert client.get('/api/v1/users/me', headers={'Authorization': 'Bearer ' + access}).status_code == 401
        client.cookies.clear()
        client.cookies.set('klk_refresh', current)
        assert client.post('/api/v1/auth/refresh').status_code == 401
    finally:
        client.close()
        process.terminate()
        process.wait(timeout=10)
