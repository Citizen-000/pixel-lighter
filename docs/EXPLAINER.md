# How Pixel Lighter Works

<p align="center">
  <img src="./icon.png" width="96" alt="Pixel Lighter icon" />
</p>

Dynamic 2D lighting makes pixel art come alive — torches catching armor bevels, moonlight sliding across stone walls, spells washing across tiles. Yet most automated normal-map generators ruin pixel art. This explainer walks through **why** standard normal generators break pixel sprites, **how** Pixel Lighter fixes each failure mode, and **why** the engine is written in [Blood](https://github.com/anomalyco/blood) (`v0.0.30`).

![Pixel Lighter architecture and pipeline](./pipeline.svg)

---

## 1. Why ordinary normal-map tools make pixel art look "blobby"

General-purpose 2D normal-map generators (Sobel/Scharr gradients over brightness) assume every luminance change is a physical change in surface height. That breaks on pixel art for three reasons:

1. **Outlines are stylistic, not trenches.** A 1 px dark outline around a helmet or brick gets turned into a deep canyon wall that catches harsh specular rims.
2. **Smooth gradients destroy pixel clusters.** Per-pixel continuous normals create pillowy, airbrushed highlights that fight the sprite's deliberate pixel planes and limited palette.
3. **Most sprites already have directional lighting painted in.** If an artist shaded a knight from the upper-left and your game puts a warm torch on the right, the sprite gets *double-lit* — the painted shadow stays dark even with a torch shining directly on it.

Pixel Lighter combines two MIT-licensed breakthroughs to solve all three:
- **[Pixel Art Lighter v3.6.1](https://www.moonfell-rpg.com/pixel-lighter)** (*Red Hat Sprite*, MIT): cluster-based faceted normal generation, thin-outline merging, light-reception masks, and interactive surface-hint overrides.
- **[@xprite/lighter](https://github.com/rhinoc/xprite-lighter)** (*rhinoc*, MIT): perceptual CIELAB ΔE clustering, contour-based painted-light estimation & delighting, sprite-scale-adaptive faceting, straight architectural edge locking, and OpenGL/DirectX Y-axis control.

---

## 2. Step-by-step algorithm walkthrough

![Before and after showcase across Character, Architecture, and Object presets](./showcase.png)

### Stage 1 — Perceptual CIELAB ΔE segmentation & silhouette distance (`src/segment.blood`, `src/color.blood`)
- **4-connected region growth:** Rather than treating every pixel independently, foreground pixels are grouped into cohesive regions.
  - In **Perceptual mode** (default for normal maps), neighboring pixels merge when their CIELAB distance stays within `ΔE ≤ 6` step-to-step, `ΔE ≤ 10` from the region seed, and alpha difference `< 48`. That keeps soft-shaded or subtle palette ramps intact without breaking across real material edges.
  - In **Exact RGB mode** (default for light masks, optional via `--exact-rgb`), only identical RGB values merge.
- **Silhouette BFS distance:** A 4-connected breadth-first search measures each pixel's distance inward from transparent edges or the canvas border.
- **Thin outline detection:** Clusters in the darkest 24% of sprite luminance whose interior-pixel ratio is `< 15%` are tagged as stylistic outlines so their normals can be inherited from adjacent surfaces later instead of carving fake creases.

### Stage 2 — Contour painted-light estimation (`src/estimate.blood`)
Before building geometry, Pixel Lighter inspects the sprite's 4-pixel-deep silhouette contour band to check whether the artist already painted directional lighting:
- Computes smoothed chamfer-distance contour normals around the outer rim.
- Groups contour pixels by connected component + quantized chromaticity so material color differences don't masquerade as lighting.
- Sweeps **72 azimuths (every 5°) × 3 elevations (25°, 45°, 65°)** to find the Lambert direction with highest luminance correlation.
- **Anti-hallucination validation:** Runs a **4-block spatial holdout** (`max drift ≤ 45°`) and **per-component consistency check** (`max drift ≤ 75°`), plus minimum contrast and opposite-direction margin checks. If the sprite is flat-lit or contradictory, estimation cleanly returns `None` instead of guessing wrong.

### Stage 3 — Scale-adaptive height field & faceted quantization (`src/normal.blood`)
Each preset (`object`, `character`, `architecture`, `terrain`) balances silhouette convexity against luminance relief:

| Preset | Silhouette | Cap | Luminance | Smoothing | Facets | Best for |
|---|---:|---:|---:|---:|---:|---|
| `object` | `0.65` | `16` | `2.1` | `3` | `35` | Props, chests, lanterns, weapons, icons |
| `character` | `0.65` | `8` | `1.2` | `2` | `15` | RPG characters, NPCs, creatures, portraits |
| `architecture` | `0.00` | `16` | `3.5` | `1` | `20` | Walls, towers, roofs, stone masonry, tiles |
| `terrain` | `0.12` | `16` | `4.0` | `3` | `50` | Cliffs, rocks, ground tiles, foliage |

1. **Sprite-scale-adaptive bevel:** Small sprites keep a rounded `√distance` bevel (`pow = 0.5`); larger sprites smoothly shift toward a linear ramp (`pow → 1.0`) so folds stay crisp.
2. **Painted-light gradient compensation:** When painted light is detected, luminance relief scales down by `(1 - influence)` and a local foreground sliding-window shading signal tilts gradients along the detected light vector.
3. **Facet quantization:** Instead of noisy continuous gradients, each cluster averages its normals and optionally splits into supported cardinal + front sub-facets, then quantizes into **8 clean azimuths (every 45°) × 4 tilt levels** (`0.24`, `0.48`, `0.72`, `0.90`, or flat front `(0, 0, 1)`).
4. **Cleanup & locking:**
   - **Outline merge:** BFS propagates neighboring surface normals into thin dark outlines.
   - **Speckle absorption:** Isolated `≤ 2 px` direction flecks inside a cluster snap to their neighbor.
   - **Straight wall alignment (`architecture`):** Long straight exterior edges (`≥ 12 px`) lock to crisp perpendicular edge bevels across brick color seams without bridging transparent doorways or windows.

### Stage 4 — Light masks & cavity darkening (`src/mask.blood`)
A normal map alone tells the engine *which way* a surface faces, not whether it sits deep inside a shadowed crease or under a roof overhang. The **Light Mask** maps each cluster's normalized brightness through a `tone^1.15` curve bounded by `[floor, ceiling]` and adds **cavity darkening** wherever a dark cluster (`tone < 0.35`) is surrounded by brighter neighbors (`> 50%` of adjacent foreign pixels brighter by `> 15%`).

### Stage 5 — Delighting & linear Lambert relighting (`src/relight.blood`)
- **Delighting (`remove_painted_light`):** Models the sprite's baked lighting as `ambient (0.15) + 0.85 * max(0, N·L)` from a 45° elevation at the detected azimuth, and divides it out in **linear light** before dynamic lighting is applied. That's why column 6 (*Crimson Ember from the Right*) in the showcase cleanly lights the right flank of a sprite that was originally painted from the upper-left.
- **Pow-free exact sRGB encoding (`SrgbEncoder`):** Relighting a 512×512 sprite previously called `pow(v, 1/2.4)` up to 786,432 times per frame. Because the sRGB curve is concave above `0.0031308`, its slope never exceeds `0.79` output levels per `1/4096` bucket. `SrgbEncoder` pairs a 4,096-entry lower-bound table with 255 exact transition thresholds — **zero `pow()` calls, one table lookup + one comparison**, verified **100.000% bit-exact** against `std.f64.pow` across 100,001 test points.
- **Cached `PreparedLighting`:** Both the native GPU desktop app and the WASM web demo (`pl_prep_create` / `pl_prep_relight` via `std.hot`) decode linear albedo, unit normals, and the encoder once per map change, letting interactive point-light dragging run at `0.05–0.12 ms/frame` on 65×65 sprites and `3.88 ms/frame` (`258 FPS`) on 512×512 sheets.

### Stage 6 — Deterministic `hints.json` overrides (`src/hints.blood`)
Automatic estimation gets you 90% there in milliseconds; **Surface Hints** close the last 10% without losing reproducibility. In the local browser editor, select any cluster with Magic Wand / Pencil / Marquee, click a facet on the **3D Normal Sphere** (or adjust Light Mask relative/fixed brightness), and export `hints.json`. Both the CLI (`--hints`) and MCP (`hints_path` or inline `hints_json`) replay the exact same overrides byte-for-byte.

---

## 3. Why Blood (`v0.0.30`)?

Writing Pixel Lighter in [Blood](https://github.com/anomalyco/blood) gives us three concrete engineering wins over maintaining separate Python, TypeScript, and C++ ports:

1. **One readable codebase → four deployment targets with zero drift:**
   - **Pure-Blood Native GPU Desktop Studio (`PixelLighter.exe`, 3.06 MB):** Zero Electron, zero Chromium, zero Python, zero terminal window — direct `pkg/ui` + `ui.desktop` GPU rendering and native OS file dialogs (Direct3D 12 + DirectWrite + `IFileOpenDialog` on Windows, Metal + `NSOpenPanel` on macOS, Vulkan on Linux) streaming nearest-neighbor pixel-art textures live with embedded showcase sprites.
   - **Native CLI & Benchmark (`lighter.exe pack|bench`):** Zero runtime dependencies; **2.8×–3.8× faster** normal maps and **3.4×–9.3× faster** relighting/delighting than Node V8.
   - **First-party MCP Server (`lighter.exe mcp`):** Uses Blood's built-in `mcp`, `mcp.stdio`, `image`, and `@derive(std.JsonSchema)` packages. Even including full disk PNG read, decode, normal map compute, PNG encode, and disk write over MCP stdio, a 512×512 normal map finishes in **74.3 ms** (`2.97×` faster than in-memory JS).
   - **WebAssembly Engine (`web/lighter.wasm`, 218 KB):** Compiles the exact same `src/*.blood` math to `wasm32-unknown-unknown`, delivering `0.10 ms` cached interactive relighting in the browser — byte-identical to CLI output.
2. **Explicit effect tracking (`needs { std.sys.Fs }`) & `MemFs` tests:**
   - Pure math modules (`color`, `segment`, `estimate`, `normal`, `mask`, `hints`, `relight`) declare **zero** host effects — guaranteed deterministic and WASM-safe by the compiler.
   - The MCP server test suite runs full JSON-RPC `initialize` → `tools/list` → `tools/call` → PNG encode/write verification in memory over `provide { std.sys.MemFs }` in milliseconds.
3. **Agent-native ergonomics:** `blood check`, `blood test`, and `blood lint` give instant pass/fail verdicts (`0 lint findings`, `16/16` passing tests) and clean ownership without Rust lifetime noise.

---

## 4. Verified parity & speed benchmarks against `@xprite/lighter`

Measured directly against upstream `@xprite/lighter` TypeScript (`src/index.ts` on Node `v24.13.0` V8) across 4 benchmark sprites (192×192 RGBA each):

| Sprite | Preset | Blood CLI vs TS Normal | Blood WASM vs CLI | Light Mask | Delight + Relight |
|---|---|---:|---:|---:|---:|
| `mage-b-64` | `character` | **100.000% exact** (0 diff) | **100.000% exact** | **100.000% exact** | **100.000% exact** |
| `captain` | `object` | **100.000% exact** (0 diff) | **100.000% exact** | **100.000% exact** | **100.000% exact** |
| `rabbit` | `terrain` | **100.000% exact** (0 diff) | **100.000% exact** | **100.000% exact** | **100.000% exact** |
| `watermill-a-64` | `architecture` | `<= 1 LSB` (`f64` `229.5→230` vs TS `f32` `229.499997→229`) | **100.000% exact** | **100.000% exact** | `<= 2 LSB` (from the `1 LSB` Z tie) |

Head-to-head median execution time (Windows 11 x86-64, 15–25 runs after warmup):

| Sprite | Operation | `@xprite/lighter` (Node V8) | Blood `0.0.30` WASM | Blood `0.0.30` Native | Native Speedup |
|---|---|---:|---:|---:|---:|
| `lantern_knight` (65×65) | Normal Map | 8.83 ms | 3.27 ms | **2.35 ms** | **3.76×** |
| `lantern_knight` (65×65) | Relight Frame | 0.35 ms | 0.12 ms | **0.05 ms** | **6.72×** |
| `lantern_knight` (65×65) | Delight Frame | 0.28 ms | 0.08 ms | **0.03 ms** | **9.33×** |
| `mage-b-64` (192×192) | Normal Map | 27.73 ms | 11.86 ms | **9.52 ms** | **2.91×** |
| `mage-b-64` (192×192) | Relight Frame | 2.15 ms | 0.58 ms | **0.41 ms** | **5.28×** |
| `town_grid` (512×512) | Normal Map | 220.90 ms | 78.29 ms | **62.34 ms** | **3.54×** |
| `town_grid` (512×512) | Relight Frame | 15.09 ms | **3.88 ms** | 4.40 ms | **3.43×** (WASM **3.89×**) |
| `town_grid` (512×512) | Delight Frame | 11.78 ms | **1.62 ms** | 1.97 ms | **5.99×** (WASM **7.28×**) |
| `town_grid` (512×512) | MCP Normal *(disk PNG I/O)* | 220.90 ms *(mem)* | — | **74.31 ms** *(disk)* | **2.97×** |

---

## 5. Using the maps in game engines

- **Godot 4:** Default output uses OpenGL `+Y` up normals (no `--invert-y` needed). Assign a `CanvasTexture` to `Sprite2D` (`Diffuse` = albedo or delit albedo, `Normal Texture` = `_normal.png`, `Specular Texture` = `_mask.png`) and drop in a `PointLight2D`, or sample `_normal.png` + `_mask.png` directly in a custom `canvas_item` shader.
- **Unity (URP 2D):** Assign `_normal.png` as `_NormalMap` in Sprite Editor → Secondary Textures with `Sprite-Lit-Default`. Multiply direct light by `_mask.png`'s red channel in a custom 2D Sprite Lit Shader Graph. Pass `--invert-y` only if your shader expects DirectX `-Y` normals.
- **GameMaker / Three.js / Custom GLSL:** Bind albedo, `_normal.png` (`N = normalize(tex.rgb * 2.0 - 1.0)`), and `_mask.png` (`mask = tex.r`), decode to linear light, and multiply `max(0.0, dot(N, L)) * atten * mask`.
