#!/usr/bin/env python3
"""Zero-dependency HTTP server for the CIS Harbor Console interactive prototype.

Reads real read-only YAML/Markdown files from sibling ../cis-harbor-environments
and ../cis-harbor-framework when present, and serves the offline ES-Module SPA.
Supports container/Kubernetes deployment via BIND_HOST, PORT, X_FRAME_OPTIONS,
/healthz, /readyz, and graceful SIGTERM shutdown.
"""
from __future__ import annotations

import http.server
import json
import mimetypes
import os
import signal
import sys
import threading
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

PROTOTYPE_DIR = Path(__file__).resolve().parent
STATIC_DIR = Path(os.environ.get("STATIC_DIR", str(PROTOTYPE_DIR / "static"))).resolve()
WORKSPACE_ROOT = Path(os.environ.get("WORKSPACE_ROOT", str(PROTOTYPE_DIR.parent.parent))).resolve()
ENVS_DIR = WORKSPACE_ROOT / "cis-harbor-environments"
FRAMEWORK_DIR = WORKSPACE_ROOT / "cis-harbor-framework"
X_FRAME_OPTIONS = os.environ.get("X_FRAME_OPTIONS", "SAMEORIGIN")

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


def _safe_read(path: Path, max_bytes: int = 32_768) -> str | None:
    try:
        if not path.is_file():
            return None
        resolved = path.resolve()
        if WORKSPACE_ROOT not in resolved.parents:
            return None
        data = resolved.read_bytes()
        if len(data) > max_bytes:
            return data[:max_bytes].decode("utf-8", errors="replace") + "\n# ... (truncated for preview)"
        return data.decode("utf-8", errors="replace")
    except OSError:
        return None


def build_workspace_snapshot() -> dict[str, Any]:
    task_paths: dict[str, Path] = {
        "hello-world": ENVS_DIR / "examples/hub-l0/tasks/hello-world",
        "tb2-polyglot-c-py": ENVS_DIR / "examples/hub-l0/tasks/tb2-polyglot-c-py",
        "l1-ledger": ENVS_DIR / "examples/ladder/tasks/l1-ledger",
        "l2-helpdesk-desktop": ENVS_DIR / "examples/ladder/tasks/l2-helpdesk-desktop",
        "l3-change-901": ENVS_DIR / "examples/ladder/tasks/l3-change-901",
        "order": ENVS_DIR / "examples/tasks/order",
        "desktop-reconcile": ENVS_DIR / "examples/tasks/desktop-reconcile",
        "procurement": ENVS_DIR / "examples/local/procurement",
    }

    tasks: dict[str, dict[str, str | None]] = {}
    loaded_count = 0
    for task_id, base in task_paths.items():
        if not base.exists():
            continue
        fixture_dir = base / "fixtures"
        fixture_name: str | None = None
        fixture_text: str | None = None
        if fixture_dir.is_dir():
            for child in sorted(fixture_dir.iterdir()):
                if child.is_file() and child.suffix in (".json", ".csv", ".yaml", ".txt"):
                    fixture_name = f"fixtures/{child.name}"
                    fixture_text = _safe_read(child, max_bytes=16_384)
                    break

        entry: dict[str, str | None] = {
            "instruction": _safe_read(base / "instruction.md"),
            "taskToml": _safe_read(base / "task.toml"),
            "cisYaml": _safe_read(base / "environment/cis.yaml"),
            "dockerfile": _safe_read(base / "environment/Dockerfile"),
            "verifier": _safe_read(base / "tests/verify.py") or _safe_read(base / "tests/test.sh"),
            "solution": _safe_read(base / "solution/solve.sh"),
            "fixtureName": fixture_name,
            "fixtureContent": fixture_text,
        }
        if any(v is not None for v in entry.values()):
            tasks[task_id] = entry
            loaded_count += 1

    template_paths: dict[str, Path] = {
        "change-k8s-pool@1": ENVS_DIR / "examples/ladder/templates/change-k8s-pool.yaml",
        "change-desktop-shadow@1": ENVS_DIR / "examples/ladder/templates/change-desktop-shadow.yaml",
        "desktop-cloud-basic@1": ENVS_DIR / "examples/ladder/templates/desktop-cloud-basic.yaml",
        "local-procurement@1": ENVS_DIR / "examples/local/template.yaml",
    }
    templates: dict[str, str] = {}
    for ref, path in template_paths.items():
        text = _safe_read(path)
        if text is not None:
            templates[ref] = text

    catalog_yaml = _safe_read(FRAMEWORK_DIR / "tests/fixtures/observation-capabilities.yaml")

    return {
        "mode": "local_workspace" if loaded_count > 0 else "standalone_mock",
        "workspaceAvailable": loaded_count > 0,
        "loadedTasksCount": loaded_count,
        "loadedTemplatesCount": len(templates),
        "tasks": tasks,
        "templates": templates,
        "catalogYaml": catalog_yaml,
    }


class ConsolePrototypeHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[cis-console] {self.address_string()} - {format % args}", flush=True)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if X_FRAME_OPTIONS:
            self.send_header("X-Frame-Options", X_FRAME_OPTIONS)
        super().end_headers()

    def _send_json(self, code: int, payload: bytes) -> None:
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/v1/workspace-snapshot":
            payload = json.dumps(build_workspace_snapshot(), ensure_ascii=False).encode("utf-8")
            self._send_json(200, payload)
            return

        if parsed.path == "/healthz":
            self._send_json(200, b'{"status":"ok","service":"cis-harbor-console"}')
            return

        if parsed.path == "/readyz":
            if (STATIC_DIR / "index.html").is_file():
                self._send_json(200, b'{"status":"ready","service":"cis-harbor-console"}')
            else:
                self._send_json(503, b'{"status":"not_ready","reason":"index_missing"}')
            return

        # Serve SPA fallback for extension-less routes with URL-decoded path traversal guard
        rel = unquote(parsed.path).lstrip("/")
        if "\x00" in rel or ".." in Path(rel).parts:
            self.send_error(403, "Forbidden")
            return
        target = (STATIC_DIR / rel).resolve() if rel else STATIC_DIR / "index.html"
        if STATIC_DIR not in target.parents and target != STATIC_DIR:
            self.send_error(403, "Forbidden")
            return
        if not target.is_file():
            self.path = "/index.html"
        super().do_GET()


def create_server(host: str, port: int) -> http.server.ThreadingHTTPServer:
    server = http.server.ThreadingHTTPServer((host, port), ConsolePrototypeHandler)
    server.daemon_threads = True
    return server


def main() -> None:
    host = os.environ.get("BIND_HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "4173"))
    server = create_server(host, port)
    snap = build_workspace_snapshot()

    def _shutdown(signum: int, _frame: Any) -> None:
        print(f"Received signal {signum}, shutting down gracefully...", flush=True)
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)

    print("=" * 64, flush=True)
    print("  CIS Harbor Console", flush=True)
    print(f"  Bind:      http://{host}:{port}/#/hub", flush=True)
    print(f"  Mode:      {snap['mode']} ({snap['loadedTasksCount']} tasks, {snap['loadedTemplatesCount']} templates)", flush=True)
    print("=" * 64, flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()
        sys.exit(0)


if __name__ == "__main__":
    main()
