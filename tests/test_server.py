"""Zero-dependency unit & smoke tests for CIS Harbor Console server and docs."""
from __future__ import annotations

import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "prototype"))

import serve  # noqa: E402


class ConsoleServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = serve.create_server("127.0.0.1", 0)
        cls.port = cls.server.server_address[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def _get(self, path: str) -> tuple[int, dict[str, str], bytes]:
        try:
            with urllib.request.urlopen(f"{self.base}{path}", timeout=5) as resp:
                return resp.status, dict(resp.headers.items()), resp.read()
        except urllib.error.HTTPError as err:
            return err.code, dict(err.headers.items()), err.read()

    def test_health_and_ready_endpoints(self) -> None:
        code, headers, body = self._get("/healthz")
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(body)["status"], "ok")
        self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(headers.get("Referrer-Policy"), "strict-origin-when-cross-origin")

        code, _headers, body = self._get("/readyz")
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(body)["status"], "ready")

    def test_workspace_snapshot_endpoint(self) -> None:
        code, _headers, body = self._get("/api/v1/workspace-snapshot")
        self.assertEqual(code, 200)
        data = json.loads(body)
        self.assertIn(data["mode"], ("local_workspace", "standalone_mock"))
        self.assertIsInstance(data["tasks"], dict)
        self.assertIsInstance(data["templates"], dict)

    def test_static_assets_and_spa_fallback(self) -> None:
        for path in (
            "/",
            "/app.js",
            "/data.js",
            "/views-hub.js",
            "/views-admin.js",
            "/components.js",
            "/styles.css",
        ):
            code, _headers, body = self._get(path)
            self.assertEqual(code, 200, f"expected 200 for {path}")
            self.assertGreater(len(body), 0)

        code, _headers, body = self._get("/hub/tasks")
        self.assertEqual(code, 200)
        self.assertIn(b"CIS Harbor Console", body)

    def test_path_traversal_blocked(self) -> None:
        code, _headers, _body = self._get("/..%2f..%2fetc%2fpasswd")
        self.assertIn(code, (403, 404))
        code, _headers, _body = self._get("/../serve.py")
        self.assertIn(code, (403, 404))

    def test_docs_exist_and_sanitized(self) -> None:
        expected_docs = [
            ROOT / "README.md",
            ROOT / "docs/CONSOLE_PRD.md",
            ROOT / "docs/TECHNICAL_DESIGN.md",
            ROOT / "docs/USE_CASES.md",
            ROOT / "docs/DOMAIN_AND_WORKFLOWS.md",
        ]
        for doc in expected_docs:
            self.assertTrue(doc.is_file(), f"missing doc: {doc}")
            text = doc.read_text(encoding="utf-8")
            self.assertNotIn("/Users/", text, f"local user path leaked in {doc}")


if __name__ == "__main__":
    unittest.main()
