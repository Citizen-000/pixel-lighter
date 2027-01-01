"""Local 127.0.0.1 HTTP server for the Blood WASM Pixel Lighter editor."""
from __future__ import annotations

import argparse
import functools
import http.server
import socket
import webbrowser
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent / "web"


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".png": "image/png",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def pick_port(host: str, preferred: int) -> int:
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    return preferred


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve Pixel Lighter (Blood WASM) on 127.0.0.1")
    parser.add_argument("--port", type=int, default=4198)
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()

    host = "127.0.0.1"
    port = pick_port(host, args.port)
    handler = functools.partial(NoCacheHandler, directory=str(WEB_DIR))
    server = http.server.ThreadingHTTPServer((host, port), handler)
    url = f"http://{host}:{port}/"
    print(f"Pixel Lighter (Blood 0.0.30 WASM) running at {url}")
    print("Press Ctrl+C to stop.")
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
