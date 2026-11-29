import { test, assert } from '../harness.mjs';
import { gpuInfo } from '../../src/core/gpu.js';
import { t, setLang, getLang, DEFAULT_SETTINGS } from '../../src/config.js';
// the lines of the main menu's hint about integrated graphics (the module touches the DOM only when built)
import { menuHintKeys } from '../../src/ui/gpu.js';

// The hint in both languages: R06/R07/R15i. A plain tab names the launcher first; Windows and the NVIDIA
// panel come after it as the other way. Under the launcher the hint leads to the game's own setting.
const LAUNCHER = { launcher: true, gpus: [{ id: 'high', name: 'NVIDIA GeForce RTX 4070 Laptop GPU', kind: 'discrete' }, { id: 'default', name: 'Intel(R) Iris(R) Xe Graphics', kind: 'integrated' }], choice: 'default' };
const OS_WAY = /Windows|NVIDIA/;
const LAUNCH_WAY = (s) => s.includes('npm run play') && s.includes('play-windows.cmd');

function hintTexts(kind, launcher, lang) {
  const keep = getLang();
  setLang(lang);
  try { return menuHintKeys(kind, launcher).map((k) => t(k)); } finally { setLang(keep); }
}

test('gpu hint: in a plain tab the launcher is the first and main way, Windows and NVIDIA only after it', () => {
  for (const lang of ['ru', 'en']) {
    for (const kind of ['integrated', 'software']) {
      const lines = hintTexts(kind, null, lang);
      assert.ok(lines.length > 0, lang + ' ' + kind + ': the hint has text');
      for (const s of lines) assert.ok(typeof s === 'string' && s.length > 0 && !/^gpu[A-Z]/.test(s), lang + ': a string missing from the table: ' + s);
      const launch = lines.findIndex(LAUNCH_WAY), os = lines.findIndex((s) => OS_WAY.test(s));
      assert.ok(launch >= 0, `${lang} ${kind}: the hint names npm run play and play-windows.cmd`);
      assert.ok(os === -1 || os > launch, `${lang} ${kind}: Windows or NVIDIA comes before the launcher: ${lines.join(' | ')}`);
      // the launcher line itself does not send to Windows first
      const first = lines[launch], w = first.search(OS_WAY);
      assert.ok(w === -1 || w > first.indexOf('npm run play'), `${lang}: the launcher line starts with Windows: ${first}`);
      if (kind === 'integrated') assert.equal(launch, 0, lang + ': on integrated graphics the launcher is the first line');
    }
  }
});

test('gpu hint: under the launcher it leads to the game\'s own "Graphics card" setting, not to Windows', () => {
  for (const lang of ['ru', 'en']) {
    const lines = hintTexts('integrated', LAUNCHER, lang);
    assert.ok(lines.length > 0, lang + ': the hint has text');
    assert.ok(!lines.some((s) => OS_WAY.test(s)), `${lang}: no Windows or NVIDIA under the launcher: ${lines.join(' | ')}`);
    setLang(lang);
    const item = t('gpuLabel');
    setLang('ru');
    assert.ok(lines[0].includes(item), `${lang}: the first line names the setting «${item}»: ${lines[0]}`);
    // one card only: nothing to choose, and still no Windows
    const one = hintTexts('integrated', { ...LAUNCHER, gpus: LAUNCHER.gpus.slice(1) }, lang);
    assert.ok(one.length > 0 && !one.some((s) => OS_WAY.test(s)), lang + ': one card under the launcher');
  }
});

// Renderer strings as browsers report them (WEBGL_debug_renderer_info or gl.RENDERER).
const CASES = [
  // [raw, name shown, kind, hint]
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Iris Xe Graphics', 'integrated', true],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU (0x00002820) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 4070 Laptop GPU', 'discrete', false],
  ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon Graphics', 'integrated', true],
  ['ANGLE (AMD, AMD Radeon RX 6800 XT (0x000073BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX 6800 XT', 'discrete', false],
  ['ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon 780M Graphics', 'integrated', true],
  ['ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Microsoft Basic Render Driver', 'software', true],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'SwiftShader', 'software', true],
  ['llvmpipe (LLVM 15.0.7, 256 bits)', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'software', true],
  ['ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)', 'Mesa Intel UHD Graphics 620 (KBL GT2)', 'integrated', true],
  ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Arc A770 Graphics', 'discrete', false],
  ['NVIDIA GeForce GTX 1060/PCIe/SSE2', 'NVIDIA GeForce GTX 1060/PCIe/SSE2', 'discrete', false],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple M2', 'integrated', false],
];

test('gpuInfo: a readable name and the kind of graphics from the renderer string', () => {
  for (const [raw, name, kind, hint] of CASES) {
    const g = gpuInfo(raw);
    assert.equal(g.name, name, raw);
    assert.equal(g.kind, kind, raw);
    assert.equal(g.hint, hint, raw);
    assert.equal(g.raw, raw);
  }
});

test('gpuInfo: nothing known gives no hint', () => {
  for (const raw of ['', null, undefined, 'Mozilla', 'WebKit WebGL']) {
    const g = gpuInfo(raw);
    assert.equal(g.kind, 'unknown', String(raw));
    assert.equal(g.hint, false, String(raw));
  }
  assert.equal(gpuInfo('').name, '');
  assert.equal(gpuInfo('Mozilla').name, 'Mozilla');
});

test('gpuInfo: AMD APU graphics named like cards (Vega, R-series) are integrated, the cards stay discrete', () => {
  const integrated = [
    ['AMD Radeon RX Vega 10 Graphics', 'AMD Radeon RX Vega 10 Graphics'],
    ['AMD Radeon R7 Graphics', 'AMD Radeon R7 Graphics'],
    ['ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics (0x000015D8) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX Vega 10 Graphics'],
    ['ANGLE (AMD, AMD Radeon R7 Graphics (0x00001313) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon R7 Graphics'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Iris Xe Graphics'],
  ];
  for (const [raw, name] of integrated) {
    const g = gpuInfo(raw);
    assert.deepEqual([g.name, g.kind, g.hint], [name, 'integrated', true], raw);
  }
  const discrete = [
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU (0x00002820) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'ANGLE (AMD, Radeon RX Vega (0x0000687F) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'AMD Radeon RX Vega 64',
    'AMD Radeon R7 200 Series',
    'AMD Radeon R9 290',
  ];
  for (const raw of discrete) {
    const g = gpuInfo(raw);
    assert.deepEqual([g.kind, g.hint], ['discrete', false], raw);
  }
});

// ------------------------------------------------------------------ wave 18: the black frame and the graphics ladder
import { GRAPHICS_STEPS, PROBE, isBlackFrame, nextGraphicsStep } from '../../src/core/gpu.js';

// A probe is the largest of r, g, b (0..255) at one of nine points of the canvas. The film grain of the last pass is
// +-0.0175 on black, which comes out as 0..4 of 255; the cut-off between a black frame and a dark one is the number
// in the ticket: 12.
const GRAIN = [0, 3, 1, 4, 2, 0, 4, 1, 3];

test('isBlackFrame: nine black probes with grain up to 4 are a black frame', () => {
  assert.equal(isBlackFrame([0, 0, 0, 0, 0, 0, 0, 0, 0]), true);
  assert.equal(isBlackFrame(GRAIN), true);
  assert.equal(isBlackFrame(GRAIN, { max: 12 }), true);
});

test('isBlackFrame: one probe of 40 or more is a picture, however black the other eight are', () => {
  for (let i = 0; i < 9; i++) {
    const s = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    s[i] = 40;
    assert.equal(isBlackFrame(s), false, 'a probe of 40 at point ' + i);
  }
  assert.equal(isBlackFrame([255, 255, 255, 255, 255, 255, 255, 255, 255]), false);
});

test('isBlackFrame: a dark night scene (probes up to 30) is not a black frame', () => {
  assert.equal(isBlackFrame([4, 9, 12, 22, 30, 18, 7, 5, 11]), false);
  assert.equal(isBlackFrame([6, 6, 6, 6, 6, 6, 6, 6, 30]), false);
});

test('isBlackFrame: the cut-off is the largest probe that still counts as black (12 by default, a number to pass)', () => {
  assert.equal(PROBE.max, 12);
  assert.equal(isBlackFrame([12, 12, 12, 12, 12, 12, 12, 12, 12]), true, '12 is still black');
  assert.equal(isBlackFrame([12, 12, 12, 12, 12, 12, 12, 12, 13]), false, '13 is not');
  assert.equal(isBlackFrame([3, 3, 3, 3, 3, 3, 3, 3, 3], { max: 2 }), false, 'a stricter cut-off');
  assert.equal(isBlackFrame([20, 20, 20, 20, 20, 20, 20, 20, 20], { max: 25 }), true, 'a looser one');
});

test('isBlackFrame: no probes, or probes that are not numbers, say nothing about the frame (never black)', () => {
  assert.equal(isBlackFrame([]), false, 'a lost context reads nothing');
  assert.equal(isBlackFrame(null), false);
  assert.equal(isBlackFrame(undefined), false);
  assert.equal(isBlackFrame([0, 0, NaN, 0, 0, 0, 0, 0, 0]), false);
  assert.equal(isBlackFrame(new Uint8Array(9)), true, 'a typed array reads like an array');
});

test('nextGraphicsStep: black and contextlost go one step down the ladder full -> lite -> safe, safe stays', () => {
  assert.deepEqual(GRAPHICS_STEPS, ['full', 'lite', 'safe']);
  for (const reason of ['black', 'contextlost']) {
    assert.equal(nextGraphicsStep('full', reason), 'lite', 'full, ' + reason);
    assert.equal(nextGraphicsStep('lite', reason), 'safe', 'lite, ' + reason);
    assert.equal(nextGraphicsStep('safe', reason), 'safe', 'safe, ' + reason);
  }
});

test('nextGraphicsStep: no float colour buffers means safe at once (lite still draws through half float targets)', () => {
  for (const step of ['full', 'lite', 'safe']) assert.equal(nextGraphicsStep(step, 'nofloat'), 'safe', step + ', nofloat');
});

test('nextGraphicsStep: a step the table does not know counts as full, so a bad value cannot skip the ladder', () => {
  assert.equal(nextGraphicsStep('bogus', 'black'), 'lite');
  assert.equal(nextGraphicsStep(undefined, 'contextlost'), 'lite');
});

import { probeGrid, graphicsQuery, startStep } from '../../src/core/gpu.js';

test('probeGrid: nine points in a 3 x 3 grid inside the canvas, none on its edge', () => {
  for (const [w, h] of [[1280, 720], [780, 305], [2, 2], [1, 1]]) {
    const pts = probeGrid(w, h);
    assert.equal(pts.length, 9, w + 'x' + h);
    for (const { x, y } of pts) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y), 'whole pixels: ' + x + ',' + y);
      assert.ok(x >= 0 && x < w && y >= 0 && y < h, `inside ${w}x${h}: ${x},${y}`);
    }
  }
  const big = probeGrid(1000, 500);
  assert.deepEqual([...new Set(big.map((p) => p.x))].sort((a, b) => a - b), [200, 500, 800], 'three columns at 20, 50, 80 per cent');
  assert.deepEqual([...new Set(big.map((p) => p.y))].sort((a, b) => a - b), [100, 250, 400], 'three rows');
  assert.equal(new Set(big.map((p) => p.x + ',' + p.y)).size, 9, 'nine different points');
});

test('probeGrid: a denser grid for the second look, columns x rows points spread over the whole canvas', () => {
  const pts = probeGrid(1600, 900, 16, 9);
  assert.equal(pts.length, 144);
  assert.equal(new Set(pts.map((p) => p.x + ',' + p.y)).size, 144, 'all different');
  const xs = [...new Set(pts.map((p) => p.x))].sort((a, b) => a - b), ys = [...new Set(pts.map((p) => p.y))].sort((a, b) => a - b);
  assert.equal(xs.length, 16);
  assert.equal(ys.length, 9);
  assert.deepEqual([xs[0], xs[15]], [50, 1550], 'the middle of the first and of the last column: 0.5/16 and 15.5/16 of 1600');
  assert.deepEqual([ys[0], ys[8]], [50, 850], 'and of the first and last row of 900');
  for (const { x, y } of probeGrid(5, 3, 16, 9)) assert.ok(x >= 0 && x < 5 && y >= 0 && y < 3, 'inside a tiny canvas: ' + x + ',' + y);
});

test('graphicsQuery: ?safe and ?nosafe are flags of the address, nosafe wins, a longer word is another flag', () => {
  assert.equal(graphicsQuery('?safe'), 'safe');
  assert.equal(graphicsQuery('?autostart&safe&shots'), 'safe');
  assert.equal(graphicsQuery('?nosafe'), 'nosafe');
  assert.equal(graphicsQuery('?safe&nosafe'), 'nosafe', 'nosafe beats safe, as notouch beats touch');
  assert.equal(graphicsQuery('?safety'), null);
  assert.equal(graphicsQuery('?safe=1'), 'safe');
  assert.equal(graphicsQuery(''), null);
  assert.equal(graphicsQuery(undefined), null);
});

test('startStep: ?nosafe keeps the full graphics, ?safe and the setting start on safe, no float buffers start on safe too', () => {
  const ok = { query: null, setting: false, float: true };
  assert.deepEqual(startStep(ok), { step: 'full', reason: null });
  assert.deepEqual(startStep({ ...ok, query: 'safe' }), { step: 'safe', reason: 'query' });
  assert.deepEqual(startStep({ ...ok, setting: true }), { step: 'safe', reason: 'setting' });
  assert.deepEqual(startStep({ ...ok, float: false }), { step: 'safe', reason: 'nofloat' });
  // the address beats the setting and the capability, like ?notouch beats the touch setting
  assert.deepEqual(startStep({ query: 'nosafe', setting: true, float: false }), { step: 'full', reason: null });
  assert.deepEqual(startStep({ query: 'safe', setting: false, float: false }), { step: 'safe', reason: 'query' });
  // nothing known about the float buffers (undefined) is not a reason to go down
  assert.deepEqual(startStep({ query: null, setting: false }), { step: 'full', reason: null });
});

import { QUALITY, STRINGS, qualityAt } from '../../src/config.js';

test('qualityAt: the full step is the quality the player chose, the very same preset (nothing changes on a desktop)', () => {
  for (const name of ['low', 'medium', 'high']) assert.equal(qualityAt('full', name), QUALITY[name], name);
  assert.equal(qualityAt('full', 'nonsense'), QUALITY.medium, 'a name the table does not know falls back to medium');
});

test('qualityAt: lite is the low quality without SMAA whatever was chosen, safe adds shadows of 512 and nothing post processed', () => {
  for (const name of ['low', 'medium', 'high']) {
    const lite = qualityAt('lite', name), safe = qualityAt('safe', name);
    assert.deepEqual(lite, { ...QUALITY.low, smaa: false }, 'lite after ' + name);
    assert.equal(lite.smaa, false);
    assert.equal(safe.shadow, 512, 'safe shadows');
    assert.equal(safe.smaa, false);
    assert.equal(safe.ao, false);
    assert.equal(safe.bloom, false);
    assert.equal(safe.rays, 0);
    assert.equal(safe.msaa, 0);
  }
  assert.ok(QUALITY.low.smaa === true, 'the low preset itself keeps its SMAA: only the ladder takes it off');
});

test('the graphics notice: every reason of the ladder has a name in both languages and the notice carries it', () => {
  const keep = getLang();
  try {
    for (const lang of ['ru', 'en']) {
      setLang(lang);
      for (const reason of ['black', 'contextlost', 'nofloat']) {
        assert.ok(STRINGS[lang]['gfx_' + reason], `${lang}: a name for ${reason}`);
        const text = t('gfxDowngraded', { reason: t('gfx_' + reason) });
        assert.ok(text.includes(t('gfx_' + reason)), `${lang}: the notice says why: ${text}`);
        assert.ok(!text.includes('{reason}'), lang + ': the reason is filled in');
      }
    }
    setLang('ru');
    assert.equal(t('gfxDowngraded', { reason: t('gfx_black') }), 'Графика упрощена: чёрный кадр');
  } finally { setLang(keep); }
});

test('the safe graphics setting is a default of the settings (off) with a line in both languages', () => {
  assert.equal(DEFAULT_SETTINGS.safe, false);
  for (const lang of ['ru', 'en']) assert.ok(STRINGS[lang].safeGfx, lang + ': the settings line');
});
