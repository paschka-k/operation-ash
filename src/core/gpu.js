// core/gpu: which graphics the game runs on, from the renderer string the browser reports
// (WEBGL_debug_renderer_info, or gl.RENDERER). Pure: the game layer reads the string, this decides.
//
//   gpuInfo('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)')
//     -> {raw, name: 'Intel Iris Xe Graphics', kind: 'integrated', hint: true}
//
// kind: 'discrete' | 'integrated' | 'software' | 'unknown'. hint: worth telling the player how to switch
// the browser to the fast graphics card: integrated graphics (Intel, AMD Radeon Graphics without a model
// number, the Vega and R-series graphics of AMD's processors) and software rendering (Microsoft Basic Render Driver, SwiftShader, llvmpipe). Apple's chips
// have nothing to switch to, an unknown or masked string tells nothing: no hint for either.

const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software rasterizer/i;
// AMD's built-in graphics whose names look like cards, looked at before DISCRETE: the Vega of the Ryzen
// processors ("Radeon RX Vega 10 Graphics", "Radeon Vega 8 Graphics"; the Vega 56 and 64 cards have no
// "Graphics") and the R-series of the A-series processors ("Radeon R7 Graphics"; the R7 and R9 cards
// carry a model number instead).
const BUILT_IN = [
  /radeon\s*(rx\s*)?vega\s*([1-9]|1[01])\s*graphics/i,
  /radeon\s*r\d\s*graphics/i,
];
const DISCRETE = [
  /nvidia|geforce|quadro|\brtx\b|\bgtx\b/i,
  /radeon.*\b(rx|pro|r[579]|vii)\b/i,               // AMD cards: RX 6800, Radeon Pro, R9 290, Radeon VII
  /\barc\b.*\b[ab]\d{3}\b/i,                         // Intel Arc A770, B580 (plain "Arc Graphics" is built in)
];
const INTEGRATED = [
  /intel/i,
  /radeon\s*graphics/i,                              // AMD's built-in graphics carry no model number
  /radeon\s*vega\s*\d+\s*graphics/i,
  /radeon\s*\d{3}m\b/i,                              // Radeon 680M, 780M
  /\bapple\b/i,
];

/** A short readable name: the device out of an ANGLE string, without ids, API versions and (R)/(TM). */
function cleanName(raw) {
  let s = String(raw ?? '').trim();
  if (/swiftshader/i.test(s)) return 'SwiftShader';
  const angle = /^ANGLE \((.*)\)$/.exec(s);
  if (angle) {
    const parts = angle[1].split(', ');                // vendor, device, backend
    s = parts.length > 2 ? parts.slice(1, -1).join(', ') : parts[parts.length - 1];
  }
  return s
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s+(Direct3D|D3D)\S*.*$/i, '')
    .replace(/^ANGLE \w+ Renderer:\s*/i, '')
    .replace(/\((R|TM|C)\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** What the renderer string says about the graphics. See the top of the file. */
export function gpuInfo(raw) {
  const name = cleanName(raw);
  const text = String(raw ?? '');
  let kind = 'unknown';
  if (SOFTWARE.test(text)) kind = 'software';
  else if (BUILT_IN.some((r) => r.test(name))) kind = 'integrated';
  else if (DISCRETE.some((r) => r.test(name))) kind = 'discrete';
  else if (INTEGRATED.some((r) => r.test(name))) kind = 'integrated';
  const hint = kind === 'software' || (kind === 'integrated' && !/\bapple\b/i.test(name));
  return { raw, name, kind, hint };
}

// ---------------------------------------------------------------------------- the graphics ladder (wave 18)
// A frame that comes out black on a device the game cannot be tried on (a phone, an odd driver) is met by going down a
// step instead of guessing at the cause:
//   full  the quality the player chose, the whole post processing chain;
//   lite  the low quality without SMAA (still through the half float targets of the composer);
//   safe  no composer at all: the scene and the weapon are drawn straight to the canvas, shadows at 512.
// The browser side reads nine pixels of the canvas (GameRenderer.probeFrame), this file decides what they mean.

export const GRAPHICS_STEPS = ['full', 'lite', 'safe'];

/**
 * The probe of the frame: `count` probes `every` seconds apart after the map is loaded, the game is started or the player
 * revived; `count` black ones in a row lower the step. `max` is the largest probe (r, g or b of 0..255) that still counts
 * as black: the film grain of the last pass is +-0.0175, which comes out as 0..4, a dark night scene reads up to about 30.
 * Nine points can all fall on the dark parts of a night street (the night map reads 0..1 on most of the frame: a lit window, a
 * lamp or a star shows at one point in ten), so nine black probes are looked at again on a `dense` grid, and only a frame
 * that is black there too counts.
 */
export const PROBE = { count: 3, every: 0.5, max: 12, dense: { cols: 16, rows: 9 } };

/**
 * Are these probes a black frame? `samples` are the largest of r, g, b at each probe point (0..255). Black when every one
 * is at most `max`. Nothing read (a lost context), or a probe that is not a number, says nothing: never black.
 */
export function isBlackFrame(samples, { max = PROBE.max } = {}) {
  if (!samples || !(Array.isArray(samples) || ArrayBuffer.isView(samples)) || samples.length === 0) return false;
  for (const v of samples) if (!(v <= max)) return false;   // NaN fails the comparison too
  return true;
}

const STEP_DOWN = { full: 'lite', lite: 'safe', safe: 'safe' };

/**
 * The step to go to after `step` for `reason`: 'black' (the probe), 'contextlost' (the card reset the graphics), 'nofloat'
 * (no colour buffers of half float or float at all). Black and a lost context go one step down; with no float buffers
 * even lite cannot draw (its composer is half float), so that goes straight to safe. A step the table does not know counts
 * as full. `safe` stays `safe`.
 */
export function nextGraphicsStep(step, reason) {
  if (reason === 'nofloat') return 'safe';
  return STEP_DOWN[step] ?? 'lite';
}

/**
 * Probe points of a canvas `width` x `height` pixels, a `cols` x `rows` grid: [{x, y}], whole pixels inside the canvas, y
 * counted from the bottom (the way readPixels counts). The default is 3 x 3 at 20, 50 and 80 per cent, nine points spread
 * over the frame so that one dark wall in front of the player does not read as a black frame; the second look at a frame
 * that seems black (PROBE.dense) is 16 x 9 at the middles of the cells.
 */
export function probeGrid(width, height, cols = 3, rows = cols) {
  const at = (size, f) => Math.max(0, Math.min(size - 1, Math.floor(size * f)));
  const fractions = (n) => (n === 3 ? [0.2, 0.5, 0.8] : Array.from({ length: n }, (_, i) => (i + 0.5) / n));
  const out = [];
  for (const fy of fractions(rows)) for (const fx of fractions(cols)) out.push({ x: at(width, fx), y: at(height, fy) });
  return out;
}

/** 'nosafe' (wins), 'safe' or null: what the address says (?safe, ?nosafe) about the graphics ladder. */
export function graphicsQuery(search) {
  const flag = (name) => new RegExp('[?&]' + name + '(=|&|#|$)').test(String(search || ''));
  if (flag('nosafe')) return 'nosafe';
  if (flag('safe')) return 'safe';
  return null;
}

/**
 * The step the game starts on, and why: {step, reason}. The address decides first (?nosafe: full, no automatic step down;
 * ?safe: safe), then the setting "Safe graphics", then the capability: `float` false (no colour buffers of float or half
 * float) starts on safe. `float` unknown (undefined) is no reason. reason: 'query' | 'setting' | 'nofloat' | null.
 */
export function startStep({ query = null, setting = false, float } = {}) {
  if (query === 'nosafe') return { step: 'full', reason: null };
  if (query === 'safe') return { step: 'safe', reason: 'query' };
  if (setting) return { step: 'safe', reason: 'setting' };
  if (float === false) return { step: 'safe', reason: 'nofloat' };
  return { step: 'full', reason: null };
}
