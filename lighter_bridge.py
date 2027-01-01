"""Optional Python stdio client helper for driving `bin/lighter.exe mcp`.

Zero duplicated schemas or logic: descriptors and tool executions come straight from
the native Blood 0.0.30 `lighter.exe mcp` server.
"""
from __future__ import annotations

import atexit
import json
import subprocess
import threading
from pathlib import Path
from typing import Any

LIGHTER_EXE = Path(__file__).resolve().parent / "bin" / "lighter.exe"
_LOCK = threading.Lock()
_PROC: subprocess.Popen[bytes] | None = None
_REQ_ID = 0
_CACHED_TOOLS: list[dict[str, Any]] | None = None


def _shutdown() -> None:
    global _PROC
    proc = _PROC
    _PROC = None
    if proc is not None and proc.poll() is None:
        try:
            if proc.stdin:
                proc.stdin.close()
            proc.wait(timeout=2)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass


atexit.register(_shutdown)


def _rpc_locked(method: str, params: dict[str, Any] | None = None, *, notify: bool = False) -> dict[str, Any] | None:
    global _REQ_ID
    assert _PROC is not None and _PROC.stdin is not None and _PROC.stdout is not None
    msg: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
    if not notify:
        _REQ_ID += 1
        msg["id"] = _REQ_ID
    if params is not None:
        msg["params"] = params
    _PROC.stdin.write((json.dumps(msg, separators=(",", ":")) + "\n").encode("utf-8"))
    _PROC.stdin.flush()
    if notify:
        return None
    line = _PROC.stdout.readline()
    if not line:
        raise RuntimeError("lighter.exe mcp closed stdout unexpectedly")
    return json.loads(line.decode("utf-8"))


def _ensure_started_locked() -> None:
    global _PROC
    if _PROC is not None and _PROC.poll() is None:
        return
    if not LIGHTER_EXE.is_file():
        raise FileNotFoundError(f"Pixel Lighter binary not built: {LIGHTER_EXE}")
    _PROC = subprocess.Popen(
        [str(LIGHTER_EXE), "mcp"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
    )
    init = _rpc_locked(
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "pixel-lighter-python-client", "version": "0.1.0"},
        },
    )
    if not init or "error" in init:
        _shutdown()
        raise RuntimeError(f"lighter.exe mcp initialize failed: {init}")
    _rpc_locked("notifications/initialized", {}, notify=True)


def descriptors() -> list[dict[str, Any]]:
    global _CACHED_TOOLS
    if _CACHED_TOOLS is not None:
        return _CACHED_TOOLS
    if not LIGHTER_EXE.is_file():
        return []
    with _LOCK:
        _ensure_started_locked()
        resp = _rpc_locked("tools/list", {})
        tools = (resp or {}).get("result", {}).get("tools", [])
        # Sanitize schema keys if needed; Blood's std.JsonSchema emits standard JSON Schema.
        _CACHED_TOOLS = tools
        return _CACHED_TOOLS


def tool_names() -> set[str]:
    return {t["name"] for t in descriptors()}


def run(name: str, arguments: dict[str, Any]) -> list[dict[str, Any]]:
    with _LOCK:
        _ensure_started_locked()
        resp = _rpc_locked("tools/call", {"name": name, "arguments": arguments})
        if not resp:
            raise RuntimeError("Empty response from lighter.exe mcp")
        if "error" in resp:
            raise RuntimeError(resp["error"].get("message", str(resp["error"])))
        result = resp.get("result", {})
        if result.get("isError"):
            texts = [c.get("text", "") for c in result.get("content", []) if c.get("type") == "text"]
            raise RuntimeError("; ".join(texts) or f"{name} failed")
        return result.get("content", [])
