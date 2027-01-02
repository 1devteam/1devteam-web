"""Serve the existing Lab and its narrowly scoped runner API on IPv4 loopback."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hmac
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import secrets
import threading
from urllib.parse import unquote, urlsplit

import runner
from scope import ApprovedRunScope


class Companion(ThreadingHTTPServer):
    """One operator-approved manifest and one local execution worker."""

    def __init__(self, port: int, dist: Path, scope: ApprovedRunScope) -> None:
        self.dist = dist.resolve(strict=True)
        if not (self.dist / "index.html").is_file() or not (self.dist / "__prerender/tgse.html").is_file():
            raise ValueError("Build the existing Lab with npm run build first")
        self.scope = scope
        self.token = secrets.token_urlsafe(32)
        self.worker = ThreadPoolExecutor(max_workers=1)
        self.lock = threading.Lock()
        self.pending = None
        super().__init__(("127.0.0.1", port), LabHandler)
        self.host = f"127.0.0.1:{self.server_port}"
        self.origin = f"http://{self.host}"

    def start_run(self, run_id: str) -> dict:
        runner.run_directory(self.scope.output, run_id)
        with self.lock:
            if self.pending:
                prior_id, task = self.pending
                if not task.done():
                    if prior_id != run_id:
                        raise runner.Hold("A local run is already in progress")
                    return {"run": run_id}
                if prior_id == run_id and task.exception() is None:
                    return {"run": run_id}
            self.pending = (run_id, self.worker.submit(self.scope.execute, run_id))
        return {"run": run_id}

    def evidence(self, run_id: str) -> dict:
        with self.lock:
            if self.pending and self.pending[0] == run_id:
                task = self.pending[1]
                if task.done():
                    task.result()
                elif not (runner.run_directory(self.scope.output, run_id) / "run.json").exists():
                    return {"report": None, "packet": None}
        return self.scope.evidence(run_id)


class LabHandler(BaseHTTPRequestHandler):
    """Local-only HTTP requests with exact Host, Origin and an in-memory bearer."""

    server: Companion

    def setup(self) -> None:
        self.request.settimeout(5)
        super().setup()

    def respond(self, status: int, data: bytes, media: str, csp: str = "") -> None:
        self.send_response(status)
        self.send_header("Content-Type", media)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if csp:
            self.send_header("Content-Security-Policy", csp)
        self.end_headers()
        self.wfile.write(data)

    def json_response(self, status: int, body: dict) -> None:
        self.respond(status, json.dumps(body).encode(), "application/json")

    def do_POST(self) -> None:
        authorization = self.headers.get("Authorization", "")
        if (self.headers.get_all("Host") != [self.server.host]
                or self.headers.get_all("Origin") != [self.server.origin]
                or len(authorization) > 80
                or not hmac.compare_digest(authorization.encode(), f"Bearer {self.server.token}".encode())):
            self.json_response(HTTPStatus.FORBIDDEN, {"error": "Local pairing required"})
            return
        operations = {
            "/__tgse_local/inspect": self.server.scope.inspect,
            "/__tgse_local/recent": lambda: {"runs": self.server.scope.recent()},
            "/__tgse_local/start": self.server.start_run,
            "/__tgse_local/evidence": self.server.evidence,
            "/__tgse_local/cancel": self.server.scope.cancel,
        }
        action = operations.get(self.path)
        if action is None:
            self.json_response(HTTPStatus.NOT_FOUND, {"error": "Unknown local operation"})
            return
        try:
            size = int(self.headers["Content-Length"])
            if (self.headers.get_content_type() != "application/json" or
                    self.headers.get("Transfer-Encoding") or not 2 <= size <= 128):
                raise ValueError("Invalid request")
            arguments = json.loads(self.rfile.read(size))
            if self.path in ("/__tgse_local/inspect", "/__tgse_local/recent"):
                if arguments != {}:
                    raise ValueError("Unexpected arguments")
                result = action()
            else:
                if (not isinstance(arguments, dict) or set(arguments) != {"run"} or
                        not isinstance(arguments["run"], str) or not runner.RUN_ID.fullmatch(arguments["run"])):
                    raise ValueError("Invalid run identity")
                result = action(arguments["run"])
        except runner.Hold as exc:
            self.json_response(HTTPStatus.CONFLICT, {"error": str(exc)})
        except FileNotFoundError:
            self.json_response(HTTPStatus.NOT_FOUND, {"error": "Local record or dependency unavailable"})
        except (ValueError, TypeError, KeyError, OSError):
            self.json_response(HTTPStatus.BAD_REQUEST, {"error": "Local request could not be completed"})
        except Exception:
            self.json_response(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Local runner failed. Check the terminal and evidence directory."})
        else:
            self.json_response(HTTPStatus.OK, result)

    def do_GET(self) -> None:
        if self.headers.get_all("Host") != [self.server.host]:
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        path = unquote(urlsplit(self.path).path)
        if (not re.fullmatch(r"/[a-zA-Z0-9./_-]*", path)
                or path.startswith(("/__", "/."))
                or any(part.startswith(".") for part in path.split("/") if part)):
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        if path == "/" or "." not in path.rsplit("/", 1)[-1]:
            relative = "index" if path == "/" else path.strip("/")
            asset = self.server.dist / "__prerender" / f"{relative}.html"
            if relative == "tgse" and asset.is_file():
                # The browser initializes Lab tabs from the fragment, which is absent in prerender.
                asset = self.server.dist / "index.html"
        else:
            asset = self.server.dist / path.lstrip("/")
        asset = asset.resolve()
        if not asset.is_relative_to(self.server.dist) or not asset.is_file():
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        content = asset.read_bytes()
        csp = ""
        if asset.suffix == ".html":
            nonce = secrets.token_urlsafe(24)
            marker = f'<meta name="csp-nonce" content="{nonce}"><meta name="tgse-local-companion" content="v1">'
            content = re.sub(rb"<script\b", f'<script nonce="{nonce}"'.encode(), content)
            content = content.replace(b"</head>", marker.encode() + b"</head>", 1)
            csp = (f"default-src 'self'; script-src 'self' 'nonce-{nonce}'; "
                   "style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; "
                   "img-src 'self' data:; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; "
                   "worker-src 'self' blob:; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'")
        self.respond(HTTPStatus.OK, content, mimetypes.guess_type(asset)[0] or "application/octet-stream", csp)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--dist", type=Path, required=True)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with Companion(args.port, args.dist, ApprovedRunScope(args.manifest)) as server:
        print(f"Open {server.origin}/tgse#tgse-runs\nLocal pairing code: {server.token}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            if server.pending:
                run_id, task = server.pending
                if not task.cancel() and not task.done():
                    try:
                        server.scope.cancel(run_id)
                    except FileNotFoundError:
                        # A worker may still be validating inputs before it creates its record.
                        pass
        finally:
            server.worker.shutdown(wait=True)


if __name__ == "__main__":
    main()
