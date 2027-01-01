<p align="center">
  <img src="docs/icon.png" width="128" alt="Pixel Lighter icon" />
</p>

<h1 align="center">Pixel Lighter</h1>

<p align="center">
  <strong>Deterministic pixel-art normal maps, light masks, painted-light delighting, live point-light relighting, native GPU desktop studio, and MCP server — written in <a href="https://github.com/anomalyco/blood">Blood</a> (<code>v0.0.30</code>).</strong>
</p>

<p align="center">
  <a href="https://citizen-000.github.io/pixel-lighter/"><img src="https://img.shields.io/badge/Live%20WASM%20Demo-Try%20in%20Browser-e53948?style=for-the-badge" alt="Live WASM Demo" /></a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e53948.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Blood-0.0.30-b71c2b.svg" alt="Blood 0.0.30" />
  <img src="https://img.shields.io/badge/targets-Native%20GPU%20%7C%20CLI%20%7C%20MCP%20%7C%20WASM-ffb85c.svg" alt="Targets: Native GPU, CLI, MCP, WASM" />
  <img src="https://img.shields.io/badge/speedup-2.6%C3%97%E2%80%939.3%C3%97%20vs%20Node%20V8-ff5263.svg" alt="2.6x to 9.3x faster than Node V8" />
</p>

![Pixel Lighter showcase — Lantern Knight, Stone Watchtower, and Lantern Badge across all 6 stages](docs/showcase.png)

**One Blood codebase compiles to four zero-runtime-dependency targets with byte-identical math:**
1. **Pure-Blood Native GPU Desktop App** (`PixelLighter.exe`, **3.06 MB**) — zero Electron, zero Chromium, zero Python, zero terminal window, zero external DLLs. Built directly on Blood's native `pkg/ui` + `ui.desktop` GPU & Win32/AppKit shell (**Direct3D 12 + DirectWrite + `IFileOpenDialog`** on Windows, **Metal + `NSOpenPanel`** on macOS, **Vulkan** on Linux) with bundled showcase sprites and live sub-millisecond drag-to-relight.
2. **Native CLI & Benchmark** (`lighter.exe pack|normal|mask|delight|relight|estimate|bench`) — **2.6×–3.8× faster** normal maps and **3.4×–9.3× faster** relighting/delighting than `@xprite/lighter` on Node V8.
3. **First-Party MCP Server** (`lighter.exe mcp`) — built on Blood's official `mcp` + `mcp.stdio` packages with `@derive(std.JsonSchema)` and inline PNG previews for AI coding agents (Claude Code, Codex, Antigravity, Cursor, OpenCode).
4. **Live WebAssembly Studio** (`web/lighter.wasm`, **218 KB** + `web/index.html`) — `0.10 ms` cached relighting in the browser, 1-click bundled sprites, 3D Normal Direction Sphere, Magic Wand / Pencil / Marquee paint-over, and `hints.json` export/import.

> **Deep dive:** Read **[docs/EXPLAINER.md](docs/EXPLAINER.md)** for the full algorithmic walkthrough, engine shaders (Godot 4, Unity URP 2D, GameMaker), and verified bit-exact parity report.

---

## Pure-Blood Native GPU Desktop Studio

![Pixel Lighter Pure-Blood Native D3D12 GPU Desktop Studio](docs/desktop_app.png)

Download `PixelLighter-v0.1.2-windows-x86_64.exe` (zero-terminal GUI desktop app) or `lighter-v0.1.2-windows-x86_64.exe` (CLI + MCP server) from **[Releases](https://github.com/Citizen-000/pixel-lighter/releases)** (or build locally) and:
- **Double-click `PixelLighter.exe`** to launch the native GPU desktop studio cleanly with zero terminal window and 3 embedded showcase sprites (`Lantern Knight`, `Stone Watchtower`, `Lantern Badge`).
- **Drag any `.png` onto `PixelLighter.exe`** (or click **Open PNG...** for the native OS file dialog) to inspect & relight your own sprite immediately.
- Click **Export Pack** to write `_normal.png`, `_mask.png`, `_delit.png`, and `_lit.png` in one click.

---

## Benchmarks: Blood `0.0.30` vs `@xprite/lighter` (Node 24 V8)

Measured head-to-head on Windows 11 x86-64 (Node.js `v24.13.0` V8 JIT vs Blood `0.0.30` Native & WASM), median of 15–25 iterations after warmup, verified **100.000% bit-exact** (`0/36,864` px diff on `character`, `object`, `terrain` benchmarks) with a pow-free exact linear→sRGB encoder:

| Sprite | Operation | `@xprite/lighter` (Node V8) | Blood `0.0.30` WASM | Blood `0.0.30` Native | WASM vs TS | Native vs TS |
|---|---|---:|---:|---:|---:|---:|
| `lantern_knight` (65×65) | Normal Map | 8.83 ms | 3.27 ms | **2.35 ms** | **2.70×** | **3.76×** |
| `lantern_knight` (65×65) | Relight Frame | 0.35 ms | 0.12 ms | **0.05 ms** | **2.93×** | **6.72×** |
| `lantern_knight` (65×65) | Delight Frame | 0.28 ms | 0.08 ms | **0.03 ms** | **3.59×** | **9.33×** |
| `watchtower` (92×92) | Normal Map | 11.41 ms | 4.84 ms | **4.02 ms** | **2.36×** | **2.83×** |
| `watchtower` (92×92) | Relight Frame | 0.91 ms | **0.10 ms** | 0.12 ms | **8.76×** | **7.83×** |
| `mage-b-64` (192×192) | Normal Map | 27.73 ms | 11.86 ms | **9.52 ms** | **2.34×** | **2.91×** |
| `mage-b-64` (192×192) | Relight Frame | 2.15 ms | 0.58 ms | **0.41 ms** | **3.69×** | **5.28×** |
| `town_grid` (512×512) | Normal Map | 220.90 ms | 78.29 ms | **62.34 ms** | **2.82×** | **3.54×** |
| `town_grid` (512×512) | Light Mask | 32.84 ms | 13.48 ms | **10.95 ms** | **2.44×** | **3.00×** |
| `town_grid` (512×512) | Relight Frame | 15.09 ms | **3.88 ms** | 4.40 ms | **3.89×** | **3.43×** |
| `town_grid` (512×512) | Delight Frame | 11.78 ms | **1.62 ms** | 1.97 ms | **7.28×** | **5.99×** |
| `town_grid` (512×512) | **MCP Normal (full disk PNG I/O)** | 220.90 ms *(mem)* | — | **74.31 ms** *(disk)* | — | **2.97×** |

Reproduce locally:
```bash
# Built-in pure-Blood native benchmark
./bin/lighter bench examples/lantern_knight.png --preset character --iters 20

# Head-to-head WASM + Native (and optional --xprite /path/to/xprite-lighter)
node --experimental-transform-types bench/benchmark.mjs --xprite /path/to/xprite-lighter
```

---

## How it works at a glance

![Pixel Lighter Blood 0.0.30 architecture and pipeline](docs/pipeline.svg)

Pixel Lighter merges the strongest ideas from two MIT-licensed predecessors into one typed, effect-tracked Blood engine:
- **[@xprite/lighter](https://github.com/rhinoc/xprite-lighter)** (MIT, rhinoc): perceptual CIELAB ΔE region growth, contour-based painted-light estimation & delighting (4-block spatial holdout), sprite-scale-adaptive faceting, straight architectural wall edge alignment, and `invert_y` (OpenGL `+Y` default for Godot, DirectX `-Y` optional).
- **[Pixel Art Lighter v3.6.1](https://www.moonfell-rpg.com/pixel-lighter)** (MIT, Red Hat Sprite): interactive normal/light-mask paint-over workflow, 3D Normal Direction Sphere, Magic Wand / Pencil / Marquee selection, Fill Holes, and deterministic `hints.json` surface overrides.
- **Scale-aware large sprites (`v0.1.2`):** Classic pixel sprites (`<= ~128px`) stay 100% bit-exact, while larger painted/HD sprites automatically engage an exact 2D Euclidean cylindrical dome and multi-scale form shading step (`--shape-scale auto|N`, softer face-safe default tilt on large `Character` sprites) so whole sleeves, torsos, and skirts read as round under dynamic lights.

---

## Live Browser WASM Editor & Surface Hints

![Pixel Lighter Blood WASM browser editor](docs/editor.png)

Try it directly in your browser at **[citizen-000.github.io/pixel-lighter](https://citizen-000.github.io/pixel-lighter/)** (auto-deployed from `web/` + Blood `0.0.30` WASM via GitHub Actions), or run locally on loopback (`127.0.0.1`):
```bash
python serve.py
```
Drop any PNG onto the canvas (or click **Lantern Knight / Watchtower / Lantern Badge**), drag the point light at **0.10 ms/frame** using cached `PreparedLighting` WASM handles (`pl_prep_*`), paint per-cluster normal or light-mask overrides with the **3D Normal Sphere + Magic Wand**, and export `hints.json` to replay those exact edits deterministically in CLI or MCP pipelines.

---

## MCP Server (for AI Agents)

No Python, Node, or daemon required — point any MCP client straight at the native binary with `["mcp"]`:

```json
{
  "mcpServers": {
    "pixel-lighter": {
      "command": "/path/to/pixel-lighter/bin/lighter.exe",
      "args": ["mcp"]
    }
  }
}
```

### Tools exposed
| Tool | Purpose |
|---|---|
| `lighter_estimate` | Detect baked painted-light direction (`angle` in degrees, `0=right, 90=up`) and confidence `fit` |
| `lighter_normal` | Generate faceted pixel-art normal map PNG (`object`, `character`, `architecture`, `terrain`, OpenGL `+Y` default or `invert_y`, optional `hints_path` / inline `hints_json`, optional inline PNG) |
| `lighter_mask` | Generate grayscale light-reception mask PNG with enclosed cavity darkening & optional hints |
| `lighter_emissive` | Generate grayscale self-lit glow ("leave alone") emissive mask PNG from auto-detected flames/eyes/runes and/or `emissive_groups` hints |
| `lighter_delight` | Divide out baked directional lighting into flat-lit albedo PNG (with optional `emissive_path` / `auto_emissive`) |
| `lighter_relight` | Point-light preview PNG (`lx`/`ly`/`lz`, `color_hex`, `brightness`, `ambient`, `falloff`, `mask_path`, `emissive_path`, `auto_emissive`, `delight_auto`, returns inline PNG by default) |
| `lighter_pack` | One-shot pack writing `_normal.png`, `_mask.png`, optional `_emissive.png`, `_delit.png`, `_preview.png`, `_meta.json` + inline preview PNG |

---

## Native CLI

```bash
# Launch the pure-Blood native GPU desktop studio (also runs on double-click / no args)
./bin/lighter ui
./bin/lighter examples/lantern_knight.png --preset character

# One-shot pack: writes _normal.png, _mask.png, _emissive.png, _delit.png, _preview.png, _meta.json
./bin/lighter pack examples/lantern_knight.png --out-dir out --preset character --auto-emissive

# Individual passes
./bin/lighter normal   examples/watchtower.png -o out/tower_normal.png --preset architecture
./bin/lighter mask     examples/watchtower.png -o out/tower_mask.png --floor 20 --cavity 35
./bin/lighter emissive examples/lantern_knight.png -o out/knight_emissive.png --hints sprite_hints.json
./bin/lighter delight  examples/lantern_knight.png -o out/knight_delit.png --angle auto --auto-emissive
./bin/lighter relight  examples/lantern_knight.png -o out/knight_lit.png --normal out/knight_normal.png --auto-emissive --color ffb85c
./bin/lighter estimate examples/watchtower.png
./bin/lighter bench    examples/lantern_knight.png --preset character --iters 20

# Replay hand-painted browser overrides deterministically
./bin/lighter pack sprite.png --out-dir out --hints sprite_hints.json
```

---

## Build from Source

Requires **[Blood `v0.0.30`](https://github.com/anomalyco/blood/releases)** and **LLVM/Clang 16+** (with `wasm-ld` for the WASM target).

**Windows (PowerShell):**
```powershell
.\build.ps1
```

**macOS / Linux:**
```bash
sh build.sh
```

Both scripts run `blood check --all-errors`, `blood test` (`17/17` tests including a 100,001-sample exact sRGB encoder verification, emissive glow preservation & hints, cached WASM handle parity, and in-memory `MemFs` MCP protocol tests), `blood lint` (`0` findings), compile the native binaries (`bin/PixelLighter.exe` GUI desktop studio + `bin/lighter.exe` CLI & MCP), and compile `web/lighter.wasm`.

---

## Project Layout

| Path | Role |
|---|---|
| `src/types.blood` | Public structs, presets, JSON-serializable options & `HintSet` |
| `src/color.blood` | sRGB ↔ linear LUTs, exact pow-free `SrgbEncoder`, Rec. 709 luminance, CIELAB D65 |
| `src/segment.blood` | 4-connected ExactRgb / CIELAB ΔE region growth, silhouette BFS, thin outlines |
| `src/estimate.blood` | Chamfer contour painted-light estimator (4-block holdout) & local shading signal |
| `src/normal.blood` | Height field, smoothing, facet quantization, outline merge, straight-wall alignment |
| `src/mask.blood` | Brightness + enclosed cavity light-mask generator |
| `src/emissive.blood` | Auto-glow ("this glows, leave it alone") emissive mask generator |
| `src/hints.blood` | Normal, light-mask, and emissive glow region overrides (`hints.json`) |
| `src/relight.blood` | Linear Lambert point lighting & directional delighting |
| `src/io.blood` | Shared PNG/image load/save, preset/hex parsing, and `HintSet` JSON I/O |
| `src/desktop.blood` | Pure-Blood native GPU desktop studio (`pkg/ui` — D3D12 / Metal / Vulkan) |
| `src/samples.blood` | Embedded base64 PNG showcase sprites & header icon for standalone desktop runs |
| `src/cli.blood` | Unified native Desktop + CLI + `bench` + `mcp` entry point |
| `src/mcp_server.blood` | First-party Blood `mcp` + `mcp.stdio` server (6 tools + inline PNG previews) |
| `src/web.blood` | `wasm32-unknown-unknown` C-ABI exports (`pl_*` + cached `pl_prep_*` handles) |
| `web/index.html` | Zero-build Blood WASM live web demo & surface-hint editor |
| `bench/benchmark.mjs` | Reproducible Native + WASM (+ optional `@xprite/lighter`) benchmark script |
| `docs/EXPLAINER.md` | Visual & algorithmic deep dive, engine shaders, parity & speed benchmarks |
| `examples/` | Original MIT pixel-art test sprites (`lantern_knight.png`, `watchtower.png`, `lantern_badge.png`) |

---

## License & Credits

Released under the **[MIT License](LICENSE)**.

- Adapted from **[Pixel Art Lighter v3.6.1](https://www.moonfell-rpg.com/pixel-lighter)** — Copyright (c) 2026 Red Hat Sprite ([MIT](LICENSES/pixel-art-lighter-MIT.txt)).
- Algorithmic extensions adapted from **[@xprite/lighter](https://github.com/rhinoc/xprite-lighter)** — Copyright (c) 2026 rhinoc ([MIT](LICENSES/xprite-lighter-MIT.txt)).
