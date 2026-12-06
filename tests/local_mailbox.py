"""Local-only SMTP inbox for QA; messages live in memory, never in logs/files.
Run: python -m tests.local_mailbox (SMTP 1025, inbox http://localhost:8025).
"""
from email import policy
from email.parser import BytesParser
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from socketserver import StreamRequestHandler, ThreadingTCPServer
from threading import Thread


class Inbox(ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, address):
        self.messages = []
        super().__init__(address, SMTPHandler)


class SMTPHandler(StreamRequestHandler):
    def handle(self):
        self.wfile.write(b"220 localhost QA inbox\r\n")
        while line := self.rfile.readline():
            command = line.upper().split()[0]
            if command in (b"EHLO", b"HELO", b"MAIL", b"RCPT", b"RSET", b"NOOP"):
                self.wfile.write(b"250 OK\r\n")
            elif command == b"DATA":
                self.wfile.write(b"354 End with dot\r\n")
                lines = []
                while (line := self.rfile.readline()) not in (b".\r\n", b""):
                    lines.append(line[1:] if line.startswith(b"..") else line)
                self.server.messages.append(BytesParser(policy=policy.default).parsebytes(b"".join(lines)))
                self.wfile.write(b"250 Queued\r\n")
            elif command == b"QUIT":
                self.wfile.write(b"221 Bye\r\n")
                break
            else:
                self.wfile.write(b"502 Unsupported\r\n")


def main():
    inbox = Inbox(("127.0.0.1", 1025))
    Thread(target=inbox.serve_forever, daemon=True).start()
    class Web(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass
        def do_GET(self):
            html = '<meta charset="utf-8"><h1>Buzón local QA</h1>'
            for message in inbox.messages:
                html += '<article><h2>' + escape(str(message['Subject'])) + '</h2><p>' + escape(str(message['To'])) + '</p>'
                for line in message.get_content().splitlines():
                    html += ('<p><a href="' + escape(line, quote=True) + '">Restablecer contraseña</a></p>') if line.startswith('http://localhost:3000/reset-password#') else '<p>' + escape(line) + '</p>'
                html += '</article>'
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(html.encode())
    print('QA inbox listening on localhost:8025; SMTP on localhost:1025', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 8025), Web).serve_forever()


if __name__ == '__main__':
    main()
