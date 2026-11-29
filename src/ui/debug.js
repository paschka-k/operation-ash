// Diagnostics for a device the game cannot be tried on (wave 18): a black frame on a phone has no cause that can be read
// out of the code, so the page can show what the game sees there and the player can send a screenshot or the report.
//
//   installDiagLog()          keeps the last errors of the window and the console (the page address has ?debug)
//   createDebugPanel(game)    the panel: graphics card, limits, extensions, pointers, sizes, quality, graphics step,
//                             renderer.info, the last probe of the frame, shader and window errors; "Copy the report"
//   createNotice()            a message on top of everything, outside the HUD: {show(title, sub, secs), hide()}; the game
//                             says "Graphics simplified: ..." and "The graphics card reset the graphics" with it
//
// The panel closes into a small chip and does not take the game's input beyond its own area. Its labels are the
// technical names of the WebGL parameters (a report is for the developer); only the buttons are translated.

import { t } from '../config.js';
import { isMobile } from '../core/touch.js';
import { RELEASES } from '../core/releases.js';

const KEEP = 12;            // errors kept
const REFRESH_MS = 1000;

const STYLE = `
.gfx-notice { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); z-index: 9000; box-sizing: border-box; max-width: min(92vw, 620px);
  padding: 8px 14px; display: flex; flex-direction: column; gap: 2px; pointer-events: none; text-align: center;
  font: 600 14px/1.35 var(--font, system-ui, sans-serif); letter-spacing: 0.02em; color: var(--ink, #f2efe9);
  background: rgba(12, 13, 15, 0.94); border: 1px solid var(--accent, #e8892b); }
.gfx-notice[hidden] { display: none; }
.gfx-notice .gn-s { font-weight: 400; font-size: 13px; color: var(--muted, #a9a49b); }
.gfx-notice .gn-s:empty { display: none; }
#dbg { position: fixed; left: 0; top: 0; z-index: 9500; box-sizing: border-box; width: min(100vw, 540px); max-height: 100%; display: flex; flex-direction: column;
  background: rgba(6, 8, 10, 0.9); color: #cfe9d6; border-right: 1px solid #2a3a30; border-bottom: 1px solid #2a3a30; pointer-events: auto; touch-action: pan-y; }
#dbg[hidden], #dbg-chip[hidden] { display: none; }
#dbg .dbg-bar { display: flex; align-items: center; gap: 8px; padding: 4px 6px; background: #0c1410; border-bottom: 1px solid #2a3a30; font: 700 12px/1.2 system-ui, sans-serif; }
#dbg .dbg-bar b { flex: 1; color: #9fe0b0; letter-spacing: 0.06em; text-transform: uppercase; }
#dbg button, #dbg-chip { min-height: 30px; padding: 4px 10px; font: 600 12px/1 system-ui, sans-serif; color: #e6f5ea; background: #1c2b22; border: 1px solid #3c5a48; cursor: pointer; }
#dbg-chip { position: fixed; left: 0; top: 0; z-index: 9500; min-height: 22px; padding: 2px 8px; opacity: 0.8; }
#dbg pre { margin: 0; padding: 6px 8px 8px; overflow: auto; font: 10px/1.28 ui-monospace, Consolas, Menlo, monospace; white-space: pre-wrap; word-break: break-all;
  user-select: text; -webkit-user-select: text; }
/* a short window (a phone on its side): the whole width, two columns, so one screenshot holds most of the report */
@media (max-height: 360px) {
  #dbg { width: 100vw; }
  #dbg pre { flex: 1; min-height: 0; column-count: 2; column-gap: 10px; font-size: 9px; line-height: 1.22; }
}
`;

function addStyle(id) {
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = STYLE;
  document.head.appendChild(style);
}

const message = (e) => String(e && e.message ? e.message : e);
/** One argument of console.error as text: a string as it is, an error by its message, anything else as JSON. */
const show = (a) => {
  if (typeof a === 'string') return a;
  if (a && a.message) return a.message;
  try { return JSON.stringify(a); } catch (e) { return String(a); }
};

// ------------------------------------------------------------------------------------------- the log
/**
 * Keep the last errors and warnings of the page, newest last: what the window reports (error, unhandled rejection) and
 * what goes to console.error and console.warn (three writes its shader and context messages there). Safe to call twice.
 * Returns the log: {entries: [{at, kind, text}], push(kind, text)}.
 */
export function installDiagLog() {
  if (window.__diag) return window.__diag;
  const log = { entries: [], push(kind, text) {
    this.entries.push({ at: +(performance.now() / 1000).toFixed(1), kind, text: String(text).replace(/\s+/g, ' ').slice(0, 400) });
    if (this.entries.length > KEEP) this.entries.shift();
  } };
  window.__diag = log;
  for (const kind of ['error', 'warn']) {
    const original = console[kind];
    console[kind] = function (...args) {
      try { log.push('console.' + kind, args.map(show).join(' ')); } catch (e) { /* the log never breaks the page */ }
      return original.apply(this, args);
    };
  }
  window.addEventListener('error', (e) => log.push('window.error', `${e.message || 'error'} @ ${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`));
  window.addEventListener('unhandledrejection', (e) => log.push('unhandledrejection', message(e.reason)));
  return log;
}

// ------------------------------------------------------------------------------------------ the notice
/** A message on top of everything, outside the HUD (it shows in the menu and in the game alike). show(title, sub, secs): secs 0 stays until hide(). */
export function createNotice() {
  addStyle('dbg-style');
  const el = document.createElement('div');
  el.className = 'gfx-notice';
  el.setAttribute('role', 'alert');
  el.hidden = true;
  el.innerHTML = '<span class="gn-t"></span><span class="gn-s"></span>';
  document.body.appendChild(el);
  let timer = 0;
  return {
    el,
    show(title, sub = '', secs = 0) {
      el.querySelector('.gn-t').textContent = title;
      el.querySelector('.gn-s').textContent = sub;
      el.hidden = false;
      clearTimeout(timer);
      if (secs > 0) timer = setTimeout(() => { el.hidden = true; }, secs * 1000);
    },
    hide() { clearTimeout(timer); el.hidden = true; },
    get visible() { return !el.hidden; },
  };
}

// ------------------------------------------------------------------------------------------ the report
const yes = (v) => (v ? 'yes' : 'no');
const attempt = (fn) => { try { const v = fn(); return v === undefined || v === null ? 'n/a' : v; } catch (e) { return 'error: ' + message(e); } };

/** The lines of the report, in the order the panel shows them. */
export function reportLines(game) {
  const gr = game.gr, s = game.settings, lines = [];
  const add = (k, v) => lines.push(k + ': ' + v);
  const head = (name) => lines.push('-- ' + name);
  const media = (q) => attempt(() => yes(matchMedia(q).matches));
  const caps = (gr && gr.caps) || {};
  const gl = gr && attempt(() => gr.renderer.getContext());

  add('game', 'v' + RELEASES[0].version + ' · ' + new Date().toISOString());
  add('state', game.state + (game.world ? ' · map ' + game.world.mapId : '') + (game.lastSwitch ? ` · switch ${game.lastSwitch.ms} ms` : ''));
  head('graphics card');
  if (gr) {
    add('gpu', (gr.gpu.raw || gr.gpu.name || '?') + ' [' + gr.gpu.kind + ']');
    add('powerPreference', gr.powerPreference);
    add('VERSION', caps.version);
    add('SHADING_LANGUAGE_VERSION', caps.glsl);
    add('MAX_TEXTURE_SIZE', caps.maxTextureSize);
    add('MAX_RENDERBUFFER_SIZE', caps.maxRenderbufferSize);
    add('MAX_FRAGMENT_UNIFORM_VECTORS', caps.maxFragmentUniformVectors);
    add('MAX_VARYING_VECTORS', caps.maxVaryingVectors);
    add('MAX_TEXTURE_IMAGE_UNITS', caps.maxTextureImageUnits);
    add('MAX_SAMPLES', caps.maxSamples);
    for (const name of Object.keys(caps.ext || {})) add(name, yes(caps.ext[name]));
    add('float colour buffers', yes(caps.float));
    add('context lost', yes(gr.contextLost || (gl && gl.isContextLost && gl.isContextLost())));
  } else add('renderer', 'not created');
  head('pointers and touch');
  add('(any-pointer: fine)', media('(any-pointer: fine)'));
  add('(pointer: coarse)', media('(pointer: coarse)'));
  add('maxTouchPoints', attempt(() => navigator.maxTouchPoints));
  add('userAgentData.mobile', attempt(() => navigator.userAgentData && navigator.userAgentData.mobile));
  add('isMobile', attempt(() => yes(isMobile({ userAgentData: navigator.userAgentData, userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints }))));
  add('touchMode (setting)', s.touchMode);
  add('touch controls on', yes(game.touchOn));
  add('userAgent', attempt(() => navigator.userAgent));
  head('screen');
  add('window', attempt(() => innerWidth + ' x ' + innerHeight));
  add('screen', attempt(() => screen.width + ' x ' + screen.height));
  add('devicePixelRatio', attempt(() => devicePixelRatio));
  if (gr) {
    const c = game.canvas;
    add('canvas', `${c.width} x ${c.height} (css ${c.clientWidth} x ${c.clientHeight}), pixel ratio ${gr.pr}`);
  }
  head('quality');
  if (gr) {
    add('quality', s.quality + (s.quality !== gr.qualityName ? ' (renderer ' + gr.qualityName + ')' : ''));
    add('graphics step', gr.step + (game.gfxReason ? ' (' + game.gfxReason + ')' : ''));
    add('composer', gr.composer ? gr.composer.passes.length + ' passes' : 'none (drawn straight to the canvas)');
    add('shadow map', gr.q.shadow);
    add('scans', yes(game.scansWanted && game.scansWanted()));
    const info = gr.renderer.info;
    add('renderer.info (last pass)', `${info.render.calls} calls, ${info.render.triangles} triangles`);
    add('renderer.info (memory)', `${info.memory.geometries} geometries, ${info.memory.textures} textures, ${info.programs ? info.programs.length : '?'} programs`);
  }
  const p = game.lastProbe;
  add('last probe', p ? `${p.black ? 'BLACK' : 'not black'} on ${p.step}${p.forced ? ' (forced)' : ''} at ${p.at} s: [${p.samples.join(' ')}]${p.denseMax !== null && p.denseMax !== undefined ? ' second look, largest of 144: ' + p.denseMax : ''}` : 'none yet');
  head('errors');
  const shader = (gr && gr.shaderErrors) || [];
  add('shader programs not linked', shader.length);
  for (const e of shader) lines.push('  ' + e);
  const log = (window.__diag && window.__diag.entries) || [];
  add('window and console', log.length);
  for (const e of log) lines.push(`  ${e.at} s ${e.kind}: ${e.text}`);
  return lines;
}

// ------------------------------------------------------------------------------------------- the panel
/** Copy `text`; the clipboard API first, a hidden textarea second. Resolves true when it worked. */
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch (e) { /* falls through to the textarea */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (e) { return false; }
}

/** The ?debug panel. Returns {el, refresh(), text(), open(), close(), isOpen}. */
export function createDebugPanel(game) {
  addStyle('dbg-style');
  const root = document.createElement('div');
  root.id = 'dbg';
  root.innerHTML = '<div class="dbg-bar"><b></b><button type="button" data-a="copy"></button><button type="button" data-a="close"></button></div><pre></pre>';
  const chip = document.createElement('button');
  chip.id = 'dbg-chip';
  chip.type = 'button';
  chip.hidden = true;
  document.body.appendChild(root);
  document.body.appendChild(chip);
  const pre = root.querySelector('pre'), title = root.querySelector('b');
  const copyBtn = root.querySelector('[data-a=copy]'), closeBtn = root.querySelector('[data-a=close]');
  let shown = true, flash = '', flashTimer = 0, last = '';

  const text = () => reportLines(game).join('\n');
  const labels = () => {
    title.textContent = t('dbgTitle');
    copyBtn.textContent = flash || t('dbgCopy');
    closeBtn.textContent = t('dbgClose');
    chip.textContent = 'DBG';
    chip.setAttribute('aria-label', t('dbgTitle'));
  };
  const refresh = () => {
    labels();
    if (!shown) return;
    // a selection in the text is the player copying by hand: do not wipe it
    const sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length > 0 && pre.contains(sel.anchorNode)) return;
    const now = text();
    if (now !== last) { pre.textContent = now; last = now; }
  };
  const setShown = (on) => { shown = on; root.hidden = !on; chip.hidden = on; if (on) refresh(); };
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(text());
    flash = ok ? t('dbgCopied') : t('dbgCopyFail');
    labels();
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash = ''; labels(); }, 2200);
  });
  closeBtn.addEventListener('click', () => setShown(false));
  chip.addEventListener('click', () => setShown(true));
  // the panel is above the touch layer: its own touches stay its own
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel', 'touchstart', 'touchmove', 'touchend']) root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  setInterval(refresh, REFRESH_MS);
  refresh();
  return { el: root, chip, refresh, text, open: () => setShown(true), close: () => setShown(false), get isOpen() { return shown; } };
}
