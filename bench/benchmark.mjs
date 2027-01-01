#!/usr/bin/env node
/**
 * Reproducible Pixel Lighter benchmark harness.
 *
 * Usage:
 *   node bench/benchmark.mjs
 *   node --experimental-transform-types bench/benchmark.mjs --xprite /path/to/xprite-lighter
 *
 * Measures median execution time (ms) across Normal Map, Light Mask, Relight Frame
 * (cached PreparedLighting), and Delight Frame for:
 *   - Blood 0.0.30 Native (`bin/lighter bench`, in-memory)
 *   - Blood 0.0.30 WASM (`web/lighter.wasm`, in-memory)
 *   - Optional: `@xprite/lighter` TypeScript baseline on Node V8 when `--xprite <dir>` is given.
 */
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { performance } from "node:perf_hooks";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const EXE = process.platform === "win32" ? resolve(ROOT, "bin/lighter.exe") : resolve(ROOT, "bin/lighter");
const WASM_PATH = resolve(ROOT, "web/lighter.wasm");

let xpriteDir = null;
let iters = 20;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--xprite" && process.argv[i + 1]) {
    xpriteDir = resolve(process.argv[++i]);
  } else if (process.argv[i] === "--iters" && process.argv[i + 1]) {
    iters = Math.max(1, parseInt(process.argv[++i], 10) || 20);
  }
}

if (!existsSync(EXE) || !existsSync(WASM_PATH)) {
  console.error("Build Pixel Lighter first (`./build.ps1` or `sh build.sh`).");
  process.exit(1);
}

let xprite = null;
if (xpriteDir) {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith(".") && specifier.endsWith(".js") && context.parentURL?.includes("xprite-lighter")) {
        const tsPath = resolve(fileURLToPath(context.parentURL), "..", specifier.slice(0, -3) + ".ts");
        if (existsSync(tsPath)) return { url: pathToFileURL(tsPath).href, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  xprite = await import(pathToFileURL(resolve(xpriteDir, "src/index.ts")).href);
}

function decodePngViaPython(pngPath) {
  const py = [
    "import sys",
    "from PIL import Image",
    "im = Image.open(sys.argv[1]).convert('RGBA')",
    "sys.stdout.buffer.write(im.width.to_bytes(4,'little') + im.height.to_bytes(4,'little') + im.tobytes())",
  ].join("\n");
  const raw = execFileSync("python", ["-c", py, pngPath], { maxBuffer: 64 * 1024 * 1024 });
  return { width: raw.readUInt32LE(0), height: raw.readUInt32LE(4), data: new Uint8ClampedArray(raw.subarray(8)) };
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function bench(fn, warmup = 3, count = iters) {
  for (let i = 0; i < warmup; i++) fn();
  const times = [];
  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  return median(times);
}

const { instance } = await WebAssembly.instantiate(readFileSync(WASM_PATH), {});
const ex = instance.exports;
if (typeof ex.__wasm_call_ctors === "function") ex.__wasm_call_ctors();

const sprites = [
  { name: "lantern_knight (65x65)", path: resolve(ROOT, "examples/lantern_knight.png"), preset: "character", pCode: 1, shape: 65, smooth: 2, facets: 15 },
  { name: "watchtower (92x92)", path: resolve(ROOT, "examples/watchtower.png"), preset: "architecture", pCode: 0, shape: 100, smooth: 1, facets: 20 },
  { name: "lantern_badge (72x72)", path: resolve(ROOT, "examples/lantern_badge.png"), preset: "object", pCode: 2, shape: 100, smooth: 3, facets: 35 },
];

if (xprite) {
  console.log("| Sprite | Operation | @xprite/lighter (Node V8) | Blood WASM | Blood Native | WASM vs TS | Native vs TS |");
  console.log("|---|---|---:|---:|---:|---:|---:|");
} else {
  console.log("| Sprite | Operation | Blood 0.0.30 WASM | Blood 0.0.30 Native |");
  console.log("|---|---|---:|---:|");
}

for (const sp of sprites) {
  const src = decodePngViaPython(sp.path);
  const nBytes = src.data.length;
  const pIn = ex.blood_alloc(nBytes, 16) >>> 0;
  const pNorm = ex.blood_alloc(nBytes, 16) >>> 0;
  const pMask = ex.blood_alloc(nBytes, 16) >>> 0;
  const pOut = ex.blood_alloc(nBytes, 16) >>> 0;
  new Uint8Array(ex.memory.buffer, pIn, nBytes).set(src.data);

  const nb = JSON.parse(execFileSync(EXE, ["bench", sp.path, "--preset", sp.preset, "--iters", String(iters)], { encoding: "utf-8" }));

  const wasmNorm = bench(() => {
    ex.pl_normal(pIn, nBytes, src.width, src.height, sp.pCode, sp.shape, 100, sp.smooth, sp.facets, 1 | 4, 135, 60, 0, pNorm, nBytes);
  });
  const wasmMask = bench(() => {
    ex.pl_mask(pIn, nBytes, src.width, src.height, 100, 20, 255, 35, 0, 0, pMask, nBytes);
  });
  const hPrep = ex.pl_prep_create(pIn, nBytes, pNorm, nBytes, pMask, nBytes, src.width, src.height, 0, 0);
  const wasmRelight = bench(() => {
    ex.pl_prep_relight(hPrep, src.width * 0.62, src.height * 0.34, 25, 250, 15, 100, 32, 0xffffff, 2, 135, 100, pOut, nBytes);
  });
  const wasmDelight = bench(() => {
    ex.pl_prep_delight(hPrep, 135, 100, 0, pOut, nBytes);
  });

  if (xprite) {
    const pEnum = sp.preset;
    const tsNorm = bench(() => xprite.generateNormalMap(src, { preset: pEnum }));
    const tsMask = bench(() => xprite.createLightMaskGenerator(src).generate());
    const refN = xprite.generateNormalMap(src, { preset: pEnum });
    const refM = xprite.createLightMaskGenerator(src).generate();
    const prep = xprite.prepareNormalMapLighting(src, refN, refM);
    const lOpts = {
      ...xprite.defaultNormalMapLightOptions(src.width, src.height),
      position: { x: src.width * 0.62, y: src.height * 0.34 },
      height: 25, brightness: 250, ambient: 15,
      delight: { angle: 135, influence: 100 },
    };
    const tsRelight = bench(() => xprite.renderPreparedNormalMapLighting(prep, lOpts));
    const tsDelight = bench(() => xprite.removePaintedLight(prep, { angle: 135, influence: 100 }));
    console.log(`| ${sp.name} | Normal Map | ${tsNorm.toFixed(2)} ms | ${wasmNorm.toFixed(2)} ms | ${nb.normal_median_ms.toFixed(2)} ms | ${(tsNorm / wasmNorm).toFixed(2)}x | ${(tsNorm / nb.normal_median_ms).toFixed(2)}x |`);
    console.log(`| ${sp.name} | Light Mask | ${tsMask.toFixed(2)} ms | ${wasmMask.toFixed(2)} ms | ${nb.mask_median_ms.toFixed(2)} ms | ${(tsMask / wasmMask).toFixed(2)}x | ${(tsMask / nb.mask_median_ms).toFixed(2)}x |`);
    console.log(`| ${sp.name} | Relight Frame | ${tsRelight.toFixed(2)} ms | ${wasmRelight.toFixed(2)} ms | ${nb.relight_median_ms.toFixed(2)} ms | ${(tsRelight / wasmRelight).toFixed(2)}x | ${(tsRelight / nb.relight_median_ms).toFixed(2)}x |`);
    console.log(`| ${sp.name} | Delight Frame | ${tsDelight.toFixed(2)} ms | ${wasmDelight.toFixed(2)} ms | ${nb.delight_median_ms.toFixed(2)} ms | ${(tsDelight / wasmDelight).toFixed(2)}x | ${(tsDelight / nb.delight_median_ms).toFixed(2)}x |`);
  } else {
    console.log(`| ${sp.name} | Normal Map | ${wasmNorm.toFixed(2)} ms | ${nb.normal_median_ms.toFixed(2)} ms |`);
    console.log(`| ${sp.name} | Light Mask | ${wasmMask.toFixed(2)} ms | ${nb.mask_median_ms.toFixed(2)} ms |`);
    console.log(`| ${sp.name} | Relight Frame | ${wasmRelight.toFixed(2)} ms | ${nb.relight_median_ms.toFixed(2)} ms |`);
    console.log(`| ${sp.name} | Delight Frame | ${wasmDelight.toFixed(2)} ms | ${nb.delight_median_ms.toFixed(2)} ms |`);
  }

  ex.pl_prep_free(hPrep);
  ex.blood_free(pIn, nBytes);
  ex.blood_free(pNorm, nBytes);
  ex.blood_free(pMask, nBytes);
  ex.blood_free(pOut, nBytes);
}
