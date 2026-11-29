// Touch play in the browser (wave 16): a phone or a tablet, played with fingers in the landscape position.
// main.js frame() calls poll(dt) once per frame, before anything reads input, like the gamepad.
//
// The fingers go through the same input layer as the keyboard and the pad:
//   - the lower left of the screen is a floating stick: where a finger lands, a stick appears; its vector goes to
//     input.setTouchMove() (analog, the speed follows the push), pushed to the rim it holds 'sprint';
//   - the rest of the screen is the look: a dragging finger turns the view through input.addLook() (the mouse path);
//   - the buttons hold or press actions: fire and jump are held, aim and crouch are switches, reload, grenade and the
//     weapon arrows are presses, the pause icon, the radar (big map) and the ammunition block (slot strip) are taps.
// Every finger is told apart by its pointerId and has one role for as long as it is down (core/touch.js): the stick,
// the look or a button. A finger on the fire button is held-fire and, once it slides past a small slop, a look finger as
// well (aim while shooting with one thumb); a second finger on the field turns the view too, the two add up.
//
// What a finger is, where the buttons are, and the stick and look maths are pure and live in core/touch.js; this file
// reads pointer events, positions the DOM that hud.js built (#t-layer) and writes actions into the input layer.
// Touch play never uses the pointer lock: nothing here depends on it, and losing it pauses nothing.

import { t } from '../config.js';
import { TOUCH, WEAPON_ORDER, WEAPON_SPECS } from '../core/rules.js';
import {
  BUTTON_KIND, TOUCH_ACTIONS, touchLayout, hitTest, slotStripLayout, stickRead, stepSprint,
  createFingers, fingerDown, fingerMove, fingerUp, fingersClear, buttonHeld, stickOf, takeLook,
} from '../core/touch.js';
import { LOOK_RAD_PER_COUNT } from './controller.js';

const px = (v) => v.toFixed(1) + 'px';

export class TouchInput {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.fingers = createFingers({ lookButtons: TOUCH.lookButtons });
    this.layout = null;
    this.holds = new Set();          // input actions this layer holds right now (setVirtual)
    this.aimOn = false;              // the switches
    this.crouchOn = false;
    this.sprintOn = false;
    this.live = false;               // a frame of play was seen: there is something to let go of when play stops
    this.strip = { open: false, left: 0, key: '' };
    this.gestureDone = false;
    this.pausedByTurn = false;       // the game was paused by the phone turning upright
    this.shown = {};                 // what the DOM shows, so that only changes are written

    this.layer = document.getElementById('t-layer');
    this.homeEl = document.getElementById('t-home');
    this.stickEl = document.getElementById('t-stick');
    this.knobEl = this.stickEl.querySelector('.t-knob');
    this.baseEl = this.stickEl.querySelector('.t-base');
    this.slotsEl = document.getElementById('t-slots');
    this.btn = {};
    for (const n of this.layer.querySelectorAll('[data-tb]')) this.btn[n.dataset.tb] = n;

    // the safe-area insets (a notch, rounded corners) are read from the CSS env() through a probe
    this.probe = document.createElement('div');
    this.probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
      + 'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(this.probe);

    const L = (type, fn, opts) => this.layer.addEventListener(type, fn, opts);
    L('pointerdown', (e) => this.onDown(e), { passive: false });
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e, false));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    window.addEventListener('blur', () => { if (this.active) this.dropAll(); });
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => this.onResize());
    // the page itself must not scroll, zoom, select or open menus under the fingers
    const stop = (e) => { if (this.active) e.preventDefault(); };
    for (const type of ['contextmenu', 'selectstart', 'dblclick', 'gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, stop);
    document.addEventListener('touchmove', (e) => {
      if (this.active && e.cancelable && !(e.target.closest && e.target.closest('.panel, .shop-body, .news-body, .inventory'))) e.preventDefault();
    }, { passive: false });
    // the first tap is the user gesture the browser wants for sound, full screen and the landscape lock
    document.addEventListener('pointerup', (e) => this.onFirstGesture(e), true);
    document.addEventListener('click', (e) => this.onFirstGesture(e), true);

    this.bindOverlays();
    this.setActive(game.touchOn);
  }

  // ----------------------------------------------------------------- state
  /** Switch the touch interface on or off (the setting, ?touch). */
  setActive(on) {
    this.active = !!on;
    if (this.active) this.relayout();
    else { this.dropAll(); this.layer.style.cssText = ''; }
  }

  /** Read the layout again after the window changed; write the numbers the HUD's CSS follows into <body>. */
  relayout() {
    const w = window.innerWidth, h = window.innerHeight;
    if (!(w > 0 && h > 0)) return;   // a hidden pane has no size
    const cs = getComputedStyle(this.probe);
    const safe = {
      top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0,
    };
    const L = this.layout = touchLayout(w, h, safe);
    const st = document.body.style;
    st.setProperty('--t-k', String(L.k));
    st.setProperty('--t-w', px(w)); st.setProperty('--t-h', px(h));
    st.setProperty('--t-margin', px(L.margin));
    for (const [name, r] of Object.entries(L.hud)) {
      st.setProperty('--t-' + name + '-x', px(r.x)); st.setProperty('--t-' + name + '-y', px(r.y));
      st.setProperty('--t-' + name + '-w', px(r.w)); st.setProperty('--t-' + name + '-h', px(r.h));
    }
    st.setProperty('--t-banner-l', px(L.banner.left)); st.setProperty('--t-banner-r', px(L.banner.right));
    st.setProperty('--t-banner-w', px(w - L.banner.left - L.banner.right));
    // the big map: centred between the radar and the buttons on the right, never over them
    const free0 = L.hud.radar.x + L.hud.radar.w + L.gap, free1 = L.cluster.left - L.gap;
    st.setProperty('--t-map-x', px((free0 + free1) / 2));
    st.setProperty('--t-map-w', px(Math.max(120, Math.min(h - 104, free1 - free0))));
    for (const [id, b] of Object.entries(L.buttons)) {
      const n = this.btn[id];
      if (!n || b.shape !== 'circle') continue;
      n.style.left = px(b.x - b.r); n.style.top = px(b.y - b.r);
      n.style.width = px(2 * b.r); n.style.height = px(2 * b.r);
    }
    const hs = L.stick.home;
    this.homeEl.style.left = px(hs.x - L.stick.radius); this.homeEl.style.top = px(hs.y - L.stick.radius);
    this.homeEl.style.width = this.homeEl.style.height = px(2 * L.stick.radius);
    this.baseEl.style.width = this.baseEl.style.height = px(2 * L.stick.radius);
    this.strip.key = '';   // the chips are placed again
  }

  onResize() {
    const g = this.game;
    if (!this.active) return;
    this.relayout();
    const portrait = window.innerHeight > window.innerWidth;
    if (portrait && g.state === 'playing') { this.pausedByTurn = true; g.pause(); }
    // turned back upright: the game that the turn paused goes on (a pause the player chose stays)
    else if (!portrait && this.pausedByTurn) {
      this.pausedByTurn = false;
      if (g.state === 'paused' && g.hud.screen === 'pause') g.resume();
    }
  }

  /** Let go of everything: no finger, no held action, no stick. */
  dropAll() {
    const inp = this.game.input;
    fingersClear(this.fingers);
    if (inp) {
      for (const a of this.holds) inp.setVirtual(a, false);
      inp.setTouchMove(0, 0);
    }
    this.holds.clear();
    if (this.invTaps) this.invTaps.clear();
    this.aimOn = this.crouchOn = this.sprintOn = false;
    this.closeStrip();
    this.live = false;
    this.paint();
  }

  hold(action, on) {
    if (on === this.holds.has(action)) return;
    this.game.input.setVirtual(action, on);
    if (on) this.holds.add(action); else this.holds.delete(action);
  }

  /** One press of an action that is not held (reload, grenade, a slot, the map). */
  tap(action) {
    const inp = this.game.input;
    inp.setVirtual(action, true);
    inp.setVirtual(action, false);
  }

  // ---------------------------------------------------------------- pointers
  playing() { const g = this.game; return g.state === 'playing' && !g.hud.screen; }

  onDown(e) {
    if (!this.active || !this.layout || !this.playing()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const g = this.game, x = e.clientX, y = e.clientY;
    // the inventory is open over the field (the view and the weapon are lowered): a touch outside it closes it and is no more
    if (g.shop && g.shop.invOpen) { g.shop.closeInventory(); return; }
    const rec = fingerDown(this.fingers, e.pointerId, hitTest(this.layout, x, y), x, y);
    if (!rec) return;
    try { this.layer.setPointerCapture(e.pointerId); } catch (err) { /* not an active pointer (a test): the window listeners take over */ }
    if (g.lastDevice !== 'touch') { g.lastDevice = 'touch'; document.body.classList.remove('pad-active'); }
    if (rec.role === 'button') this.press(rec.id);
  }

  onMove(e) {
    if (!this.active) return;
    const rec = fingerMove(this.fingers, e.pointerId, e.clientX, e.clientY);
    if (rec && e.cancelable) e.preventDefault();
  }

  onUp(e, cancelled) {
    if (!this.active) return;
    const rec = fingerUp(this.fingers, e.pointerId);
    if (!rec || rec.role !== 'button') return;
    const id = rec.id, kind = BUTTON_KIND[id];
    if (kind === 'hold' && !buttonHeld(this.fingers, id) && this.playing()) this.hold(TOUCH_ACTIONS[id], false);
    // a tap counts when the finger is still on its button when it leaves (slide off to cancel)
    if (kind === 'tap' && !cancelled && this.playing()) {
      const hit = hitTest(this.layout, e.clientX, e.clientY);
      if (hit.kind === 'button' && hit.id === id) this.tapButton(id);
    }
  }

  /** A button goes down. */
  press(id) {
    const g = this.game, inp = g.input;
    switch (BUTTON_KIND[id]) {
      case 'hold':
        // jumping out of a crouch stands up first (a crouched player cannot jump)
        if (id === 'jump' && this.crouchOn) { this.crouchOn = false; this.hold('crouch', false); }
        this.hold(TOUCH_ACTIONS[id], true);
        break;
      case 'toggle': {
        if (id === 'aim') { this.aimOn = !this.aimOn; this.hold('aim', this.aimOn); }
        else { this.crouchOn = !this.crouchOn; this.hold('crouch', this.crouchOn); }
        break;
      }
      case 'press':
        if (id === 'prev') inp.addWheel(-1);
        else if (id === 'next') inp.addWheel(1);
        else this.tap(TOUCH_ACTIONS[id]);
        break;
      default: break;   // taps act when the finger leaves
    }
  }

  tapButton(id) {
    if (id === 'pause') this.game.pause();
    else if (id === 'map') this.tap('map');
    else if (id === 'weapons') { if (this.strip.open) this.closeStrip(); else this.openStrip(); }
  }

  // ---------------------------------------------------------------- weapons
  /** Slot chips for the weapons the player owns: a tap on one switches to it. */
  openStrip() {
    this.strip.open = true;
    this.strip.left = TOUCH.stripSecs;
    this.strip.key = '';
    this.slotsEl.classList.remove('hidden');
    this.paintStrip();
  }

  closeStrip() {
    if (!this.strip.open && this.slotsEl.classList.contains('hidden')) return;
    this.strip.open = false;
    this.slotsEl.classList.add('hidden');
  }

  paintStrip() {
    const g = this.game, a = g.weapons && g.weapons.arsenal;
    if (!a || !this.layout) return;
    const owned = a.owned.slice(), key = owned.join() + '|' + a.current + '|' + this.layout.width + 'x' + this.layout.height;
    if (key === this.strip.key) return;
    this.strip.key = key;
    const S = slotStripLayout(this.layout, owned.length);
    this.slotsEl.innerHTML = '';
    owned.forEach((id, i) => {
      const slot = WEAPON_ORDER.indexOf(id) + 1, c = S.cells[i];
      const b = document.createElement('button');
      b.className = 't-chip' + (id === a.current ? ' cur' : '');
      b.style.left = px(c.x); b.style.top = px(c.y); b.style.width = px(c.w); b.style.height = px(c.h);
      const name = t(WEAPON_SPECS[id].nameKey), code = (/[A-Z]{1,2}-\d+/.exec(name) || [name.split(' ')[0]])[0];
      b.innerHTML = `<b>${slot % 10}</b><i>${code}</i>`;
      b.setAttribute('aria-label', name);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        this.chooseSlot(slot);
      });
      this.slotsEl.appendChild(b);
    });
    // after the weapons: the chip that opens the inventory (the I key of a keyboard)
    const m = document.createElement('button');
    m.className = 't-chip t-menu';
    m.style.left = px(S.menu.x); m.style.top = px(S.menu.y); m.style.width = px(S.menu.w); m.style.height = px(S.menu.h);
    m.textContent = '≡';
    m.setAttribute('aria-label', t('inventory'));
    m.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.tap(TOUCH_ACTIONS.inventory);
      this.closeStrip();
    });
    this.slotsEl.appendChild(m);
  }

  /** Switch to the weapon of slot N (1..10; only owned ones answer, as with the digit keys). */
  chooseSlot(slot) {
    this.tap('slot' + slot);
    this.closeStrip();
  }

  /**
   * The overlays that open over the field sit above the layer when touch play is on (styles.css) and answer a finger.
   * A tap on the big map closes it. In the inventory a tap on the close button closes it, a tap on the row of a weapon
   * takes that weapon in hand (as its digit key does) and closes it, a tap on the rest of the panel does nothing.
   */
  bindOverlays() {
    const g = this.game;
    if (g.bigMap && g.bigMap.el) {
      g.bigMap.el.addEventListener('pointerdown', (e) => {
        if (!this.active) return;
        e.preventDefault(); e.stopPropagation();
        g.bigMap.close();
      });
    }
    if (g.shop && g.shop.inv) {
      // a tap counts when the finger lifts near where it landed: the list scrolls with a finger (touch-action: pan-y),
      // and a drag, which the browser ends with a pointercancel, must not pick a weapon. What was under the finger is
      // noted at the landing, because the list is drawn again while ammunition changes.
      const taps = this.invTaps = new Map();   // pointerId -> {x, y, slot} (slot 0: the close button)
      g.shop.inv.addEventListener('pointerdown', (e) => {
        if (!this.active) return;
        e.stopPropagation();
        const hit = e.target.closest ? e.target.closest('.inv-x, [data-slot]') : null;
        if (hit) taps.set(e.pointerId, { x: e.clientX, y: e.clientY, slot: hit.classList.contains('inv-x') ? 0 : Number(hit.dataset.slot) });
      });
      window.addEventListener('pointerup', (e) => {
        const tap = taps.get(e.pointerId);
        if (!tap) return;
        taps.delete(e.pointerId);
        if (!this.active || !g.shop.invOpen || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TOUCH.tapSlop) return;
        if (tap.slot) this.chooseSlot(tap.slot);
        g.shop.closeInventory();
      });
      window.addEventListener('pointercancel', (e) => taps.delete(e.pointerId));
    }
  }

  // --------------------------------------------------------------- the frame
  poll(dt) {
    if (!this.active) return;
    const g = this.game, inp = g.input, s = g.settings;
    if (!this.playing()) {
      if (this.live) this.dropAll();
      return;
    }
    if (!this.layout) this.relayout();
    if (!this.layout) return;
    this.live = true;
    // whatever let go of the input layer behind our back (a pause, the key screen) also ends the switches
    if (this.aimOn && !inp.virtual.has('aim')) this.aimOn = false;
    if (this.crouchOn && !inp.virtual.has('crouch')) this.crouchOn = false;

    // the stick
    const f = this.fingers, stick = stickOf(f);
    if (stick) {
      const r = stickRead(stick.x - stick.ox, stick.y - stick.oy, this.layout.stick.radius);
      inp.setTouchMove(r.x, r.y);
      this.sprintOn = stepSprint(this.sprintOn, r.raw, r.forward);
      this.paintStick(stick, r);
    } else {
      inp.setTouchMove(0, 0);
      this.sprintOn = false;
      this.paintStick(null);
    }
    this.hold('sprint', this.sprintOn);

    // the look: radians this frame, turned into mouse counts so the player's look() treats them like the mouse
    const lk = takeLook(f, s.touchSens || 1);
    if (lk.yaw || lk.pitch) {
      const k = 1 / (LOOK_RAD_PER_COUNT * Math.max(0.05, s.sens || 1));
      inp.addLook(lk.yaw * k, lk.pitch * k);
    }

    if (this.strip.open) {
      this.strip.left -= dt;
      if (this.strip.left <= 0) this.closeStrip(); else this.paintStrip();
    }
    this.paint();
  }

  // ----------------------------------------------------------------- drawing
  paintStick(rec, r) {
    const el = this.stickEl;
    if (!rec) {
      if (!el.classList.contains('hidden')) el.classList.add('hidden');
      this.homeEl.classList.remove('off');
      return;
    }
    this.homeEl.classList.add('off');
    if (el.classList.contains('hidden')) el.classList.remove('hidden');
    el.style.left = px(rec.ox); el.style.top = px(rec.oy);
    this.knobEl.style.transform = `translate(${r.knobX.toFixed(1)}px, ${r.knobY.toFixed(1)}px)`;
    el.classList.toggle('sprint', this.sprintOn);
  }

  /** The pressed look of the buttons. */
  paint() {
    const f = this.fingers;
    const on = {
      fire: buttonHeld(f, 'fire'), jump: buttonHeld(f, 'jump'), aim: this.aimOn, crouch: this.crouchOn,
      reload: buttonHeld(f, 'reload'), grenade: buttonHeld(f, 'grenade'), prev: buttonHeld(f, 'prev'), next: buttonHeld(f, 'next'),
      pause: buttonHeld(f, 'pause'),
    };
    for (const id of Object.keys(on)) {
      const n = this.btn[id];
      if (n && this.shown['b' + id] !== on[id]) { this.shown['b' + id] = on[id]; n.classList.toggle('on', on[id]); }
    }
  }

  // ----------------------------------------------------------- first gesture
  /**
   * The first tap of a touch device: sound may start, and the page asks for the full screen and the landscape lock.
   * Nothing here may fail loudly (an iPhone has no Fullscreen API for pages; a refusal is normal).
   */
  onFirstGesture(e) {
    if (!this.active || this.gestureDone || !e.isTrusted) return;   // an event made by a script is no gesture
    this.gestureDone = true;
    const g = this.game;
    try { if (g.audio && g.audio.init) g.audio.init(); } catch (err) { /* sound is optional */ }
    if (e.pointerType === 'mouse') return;   // ?touch on a desktop: no need to take its window
    this.goFullscreen();
  }

  goFullscreen() {
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) { this.lockLandscape(); return; }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) { this.lockLandscape(); return; }
    try {
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && p.then) p.then(() => this.lockLandscape(), () => { /* refused: play on in the window */ });
      else this.lockLandscape();
    } catch (err) { /* refused */ }
  }

  lockLandscape() {
    try {
      const o = screen.orientation;
      if (o && o.lock) { const p = o.lock('landscape'); if (p && p.catch) p.catch(() => { /* not allowed here */ }); }
    } catch (err) { /* no orientation lock */ }
  }
}

/** Touch play. Returns {poll(dt), setActive(on), active, layout}. */
export function createTouch(game) { return new TouchInput(game); }
