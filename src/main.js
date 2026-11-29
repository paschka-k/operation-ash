// Entry point: loading, game states, the fixed-step loop and wiring of all systems.

import * as THREE from 'three';
import { createPipeline } from './render/pipeline.js';
import { loadSettings, saveSettings, setLang, t, QUALITY, QUALITY_ORDER, PHYSICS_HZ, PLAYER } from './config.js';
import { loadTexturePack, setAnisotropy } from './render/materials.js';
import { loadModelPack } from './render/models.js';
import { createScatter } from './world/scatter.js';
import { createEffects } from './world/effects.js';
import { createAudio } from './audio/sfx.js';
import { buildLevel } from './world/level.js';
import { createPlayer } from './player/controller.js';
import { createInput } from './player/input.js';
import { Shooting } from './game/shooting.js';
import { createSquad } from './enemies/squad.js';
import { Director } from './game/director.js';
import { createGrenades } from './game/grenades.js';
import { createHud } from './ui/hud.js';
import { createShop } from './ui/shop.js';
import { clamp, lerp, lineOfSight } from './core/collision.js';
import { createGamepad } from './player/gamepad.js';
import { createBigMap } from './ui/bigmap.js';
import { createKeyScreen } from './ui/keys.js';
import { createGpuInfo } from './ui/gpu.js';
import { createDebugPanel, createNotice, installDiagLog } from './ui/debug.js';
import { createWeather } from './world/weather.js';
import { createPlayerShadow } from './player/shadow.js';
import { switchMap, ensureMap, snapMap, mapLamps } from './game/maps.js';
import { routesFor } from './core/routes.js';
import { createWhatsNew } from './ui/whatsnew.js';
import { createTouch } from './player/touch.js';
import { touchModeFor, touchQuery, qualityFor, qualityToKeep, scansFor, isMobile, queryFlag } from './core/touch.js';
import { PROBE, graphicsQuery, isBlackFrame, nextGraphicsStep, startStep } from './core/gpu.js';
import { TOUCH } from './core/rules.js';

const STEP = 1 / PHYSICS_HZ;

class Game {
  constructor() {
    this.settings = loadSettings();
    setLang(this.settings.lang);
    // wave 16: touch play. The class on <body> turns the touch interface on (styles.css); a touch device starts on the
    // light quality until the player picks one himself (it stays in memory: only a choice is a setting)
    this.touchOn = this.detectTouch();
    document.body.classList.toggle('touch', this.touchOn);
    this.savedQuality = this.settings.quality;
    this.lightQuality = this.touchOn && !this.settings.qualityChosen;   // the quality in memory is only a default, not the player's
    this.settings.quality = qualityFor({ touch: this.touchOn, chosen: !!this.settings.qualityChosen, saved: this.settings.quality });
    this.t = t;
    this.state = 'loading';   // loading | menu | playing | paused | dead | victory | shop
    this.time = 0;
    this.godMode = false;
    this.acc = 0;
    this.menuT = Math.random() * 6;
    this.fpsAvg = 60;
    this.lowTime = 0;
    this.qualityCooldown = 0;
    this.deathTimer = null;
    this.last = performance.now();
    // wave 18: the graphics ladder (core/gpu.js). ?nosafe turns the automatic steps down off; `probe` is the run of black-frame
    // probes in progress ({left, wait, black}), `lastProbe` the last one read (the ?debug panel shows it); forceBlack is a
    // test hook: the probes read black whatever is on the canvas, so the whole ladder can be walked in a browser
    this.autoSteps = graphicsQuery(location.search) !== 'nosafe';
    this.gfxReason = null;
    this.probe = null;
    this.lastProbe = null;
    this.forceBlack = false;
    this.notice = null;
    this.debug = null;
  }

  async init() {
    const canvas = document.getElementById('game');
    this.canvas = canvas;
    this.hud = createHud(this);
    this.hud.showScreen('loading');
    this.hud.setLoading(0, t('loadTextures'));
    await new Promise((r) => setTimeout(r, 30));

    try {
      this.gr = createPipeline(canvas, this.settings, { pixelCap: this.touchOn ? TOUCH.pixelCap : 2 });
      if (!this.gr.renderer.capabilities.isWebGL2) throw new Error('webgl2');
    } catch (e) {
      this.hud.setLoading(0, t('webglFail'));
      console.error(e);
      return;
    }
    // wave 18: the first step of the graphics ladder (?safe, ?nosafe, the setting, no float colour buffers) before anything is
    // baked or built; the notice is a message outside the HUD; the context may be taken away and given back
    this.notice = createNotice();
    const first = startStep({ query: graphicsQuery(location.search), setting: !!this.settings.safe, float: this.gr.caps.float });
    this.gfxReason = first.reason;   // 'query' | 'setting' | 'nofloat' | null: why the game started below the full step
    if (first.step !== 'full') { this.gr.setStep(first.step); this.hud.syncSettings(); }
    this.gr.onLost = () => this.onContextLost();
    this.gr.onRestored = () => this.onContextRestored();
    // wave 14: the graphics card in the settings, and the hint in the main menu on integrated graphics
    this.gpuInfo = createGpuInfo(this);
    if (queryFlag(location.search, 'debug')) this.debug = createDebugPanel(this);
    // wave 15: weather particles and the light of the first map (core/atmosphere.js)
    this.gr.weather = createWeather(this.gr);
    this.gr.applyAtmosphere('block');

    const aniso = Math.min(QUALITY[this.effectiveQuality()].aniso, this.gr.renderer.capabilities.getMaxAnisotropy());
    // Photoscans are optional files. The setting and ?noscans in the address leave them out; a touch device leaves them
    // out too until the player switches them on (or ?scans), see core/touch scansFor.
    const scans = this.scansWanted();
    const pack = await loadTexturePack({ aniso, scans, onProgress: (p, id) => this.hud.setLoading(p * 0.68, t('loadTextures') + ' · ' + id) });
    this.textures = pack.sets;
    this.texturePack = pack;
    this.modelPack = await loadModelPack({ scans, onProgress: (p, id) => this.hud.setLoading(0.68 + p * 0.12, t('loadModels') + ' · ' + id) });
    // the settings screen offers the switch only when there is something to switch
    this.scansFound = !scans || pack.loaded.length + this.modelPack.loaded.length > 0;

    this.hud.setLoading(0.82, t('loadWorld'));
    await new Promise((r) => setTimeout(r, 20));
    this.audio = createAudio(this);
    this.fx = createEffects(this);
    buildLevel(this.gr.scene, this);   // sets this.world and this.props
    this.scatter = createScatter(this.gr.scene, this.world, this.effectiveQuality());
    this.gr.addNoAO(this.scatter.group); // clutter is too small to matter for ambient occlusion
    this.player = createPlayer(this);
    this.playerShadow = createPlayerShadow(this);   // wave 15: the body's shadow, shadow maps only
    this.input = createInput(this);
    this.weapons = new Shooting(this);
    this.enemies = createSquad(this);
    this.director = new Director(this);
    this.grenades = createGrenades(this);
    this.shop = createShop(this);      // the shop screen, the inventory overlay, money and armour on the HUD

    this.gr.setLampLights(mapLamps(this.world));   // wave 15: the lamps of the map for the lamp lights
    this.gr.prepareScene();
    this.hud.setLoading(0.95, t('loadAudio'));
    this.player.reset();
    this.weapons.reset();
    snapMap(this);                     // wave 15: game.mapView, the picture from above for the map screens

    window.addEventListener('resize', () => this.gr.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    canvas.addEventListener('click', () => {
      if (this.state === 'playing' && !this.input.locked && !this.touchOn) this.input.lock();
    });
    // ---- wave 11: gamepad, big map (M), key binding screen
    this.pad = createGamepad(this);
    this.bigMap = createBigMap(this);
    this.keys = createKeyScreen(this);
    this.whatsnew = createWhatsNew(this);   // wave 15: the version and the "What's new" window in the main menu
    // ---- wave 16: the touch layer (buttons, floating stick, look finger); inert unless this.touchOn
    this.touch = createTouch(this);
    this.hud.refreshBindings();

    // compile shaders now so the first frames of play do not stutter
    this.menuCamera(0);
    this.gr.renderer.compile(this.gr.scene, this.gr.camera);
    this.gr.render(0.016);

    this.hud.setLoading(1, t('loadReady'));
    this.state = 'menu';
    this.hud.showScreen('menu');
    this.ready = true;
    // no float colour buffers: the game started on the safe step, and the player is told why
    if (this.gfxReason === 'nofloat') this.notice.show(t('gfxDowngraded', { reason: t('gfx_nofloat') }), '', 6);

    requestAnimationFrame((now) => { this.last = now; this.loop(now); });
    const params = new URLSearchParams(location.search);
    if (params.has('autostart')) this.startGame({ noLock: true });
  }

  // ------------------------------------------------------------ settings
  saveSettings() {
    // a touch device's light default is no choice of the player: what a mouse and keyboard had stays in the file (also
    // after the touch mode was switched off, while the light quality is still the one in memory), until a quality is chosen
    const quality = qualityToKeep({ light: this.lightQuality, chosen: !!this.settings.qualityChosen, quality: this.settings.quality, saved: this.savedQuality });
    saveSettings({ ...this.settings, quality });
  }

  // ---- wave 16: touch play
  /** Should it be played with fingers? The address (?touch, ?notouch), the setting, then what the device says (core/touch). */
  detectTouch() {
    let coarse = false, anyFine = false;
    try {
      coarse = matchMedia('(pointer: coarse)').matches;
      anyFine = matchMedia('(any-pointer: fine)').matches;
    } catch (e) { /* a browser without the media queries: the touch points alone decide */ }
    // wave 18: a phone is told by the browser (client hints, user agent), not by its pointers alone: a mouse plugged in or a
    // desktop mode makes `any-pointer: fine` true on a phone and used to switch the touch interface off
    const mobile = isMobile({ userAgentData: navigator.userAgentData, userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints || 0 });
    return touchModeFor({
      coarse, anyFine, mobile, maxTouchPoints: navigator.maxTouchPoints || 0,
      query: touchQuery(location.search), setting: this.settings.touchMode,
    });
  }

  /** Are the photoscans loaded (at the next start of the page)? See core/touch scansFor. */
  scansWanted() {
    return scansFor({ touch: this.touchOn, search: location.search, setting: this.settings.scans, chosen: !!this.settings.scansChosen });
  }

  /** The touch setting changed (settings screen): switch the touch interface on or off without a reload. */
  applyTouchMode() {
    const on = this.detectTouch();
    if (on === this.touchOn) return;
    this.touchOn = on;
    document.body.classList.toggle('touch', on);
    if (this.gr) this.gr.setPixelCap(on ? TOUCH.pixelCap : 2);
    if (this.touch) this.touch.setActive(on);
    if (this.hud) { this.hud.syncSettings(); this.hud.refreshBindings(); }
  }

  applyQuality(name, fromUser = false) {
    if (!QUALITY[name]) return;
    this.settings.quality = name;
    this.gr.setQuality(name);
    // picking a quality by hand after an automatic step down tries the full graphics again (the probes look at the frame
    // once more and bring the step down again at once if it is still black); the setting "Safe graphics" stays as it is
    if (fromUser && this.gr.step === 'lite') { this.gfxReason = null; this.applyStep('full'); this.armProbe(); }
    this._lightenScene();
    this.hud.syncSettings();
    if (fromUser) { this.lowTime = 0; this.qualityCooldown = 8; }
  }

  // ---- wave 18: the graphics ladder (core/gpu.js)
  /** The quality the scene is really drawn at: the one in the settings on the full step, the low one on a step below. */
  effectiveQuality() {
    return this.gr && this.gr.step !== 'full' ? 'low' : this.settings.quality;
  }

  /** Particles, anisotropy and litter follow the quality in use (effectiveQuality). */
  _lightenScene() {
    const name = this.effectiveQuality(), q = QUALITY[name];
    if (this.fx) this.fx.setQuality(q.particles);
    if (this.textures) setAnisotropy(this.textures, Math.min(q.aniso, this.gr.renderer.capabilities.getMaxAnisotropy()));
    if (this.scatter) this.scatter.setDensity(name);
  }

  /** Go to a step of the ladder; false when it is the one already. */
  applyStep(step) {
    if (!this.gr.setStep(step)) return false;
    this._lightenScene();
    if (this.hud) this.hud.syncSettings();
    if (this.debug) this.debug.refresh();
    return true;
  }

  /**
   * One step down the ladder full -> lite -> safe for `reason` ('black', 'contextlost', 'nofloat'; core/gpu.js
   * nextGraphicsStep), with the notice "Graphics simplified: <reason>". On a step that is not safe the probes run again, so
   * a lite that is black as well goes on to safe. Returns the step now; safe stays safe. Not saved: the setting "Safe graphics"
   * is the player's own choice.
   */
  enterSafeMode(reason = 'black') {
    const from = this.gr.step, to = nextGraphicsStep(from, reason);
    if (to === from) return from;
    this.gfxReason = reason;
    this.applyStep(to);
    console.info(`[gfx] ${from} -> ${to} (${reason})`);
    this.notice.show(t('gfxDowngraded', { reason: t('gfx_' + reason) }), '', 4);
    if (to !== 'safe') this.armProbe();
    return to;
  }

  /** The settings line "Safe graphics": on is the safe step, off goes back to the full one (and looks at the frame again). */
  setSafeGraphics(on) {
    this.settings.safe = !!on;
    this.saveSettings();
    if (on) this.applyStep('safe');
    else { this.gfxReason = null; this.applyStep('full'); this.armProbe(); }
    if (this.hud) this.hud.syncSettings();
  }

  /** Three probes of the frame, about half a second apart, once the game is on screen (a new game, the next wave, a revival). */
  armProbe() {
    this.probe = { left: PROBE.count, wait: PROBE.every, black: 0 };
  }

  /**
   * One tick of the probe run, right after the frame was drawn (the canvas can be read only in that task). Three black probes
   * in a row while the game is playing lower the step; a probe that is not black ends the run's streak. Not while the page
   * is hidden, the picture is fading in or out, or the context is lost.
   */
  tickProbe(dt) {
    const p = this.probe;
    if (!p || this.state !== 'playing' || document.hidden || this.gr.contextLost || this.gr.uniforms.fade.value < 0.99) return;
    p.wait -= dt;
    if (p.wait > 0) return;
    p.wait = PROBE.every;
    const samples = this.forceBlack ? new Array(9).fill(0) : this.gr.probeFrame();
    let black = isBlackFrame(samples, { max: PROBE.max }), denseMax = null;
    if (black && !this.forceBlack) {
      // nine points can all land on the dark parts of a night street: look again at the whole frame before calling it black
      const dense = this.gr.probeFrame({ dense: true });
      black = isBlackFrame(dense, { max: PROBE.max });
      denseMax = dense.length ? Math.max(...dense) : null;
    }
    this.lastProbe = { samples, black, denseMax, step: this.gr.step, at: +this.time.toFixed(1), forced: !!this.forceBlack };
    p.black = black ? p.black + 1 : 0;
    p.left--;
    if (p.black >= PROBE.count) {
      this.probe = null;
      if (this.autoSteps) this.enterSafeMode('black');
    } else if (p.left <= 0) this.probe = null;
    if (this.debug) this.debug.refresh();
  }

  /** The card took the context away: pause, say so. Three keeps the canvas dead until the browser gives the context back. */
  onContextLost() {
    console.warn('[gfx] the WebGL context was lost');
    this.probe = null;
    if (this.state === 'playing') this.pause();
    this.notice.show(t('ctxLostTitle'), t('ctxLostSub'));
  }

  /** The context is back: one step down for the next time, the baked things are drawn again, the game stays paused. */
  onContextRestored() {
    console.info('[gfx] the WebGL context was restored');
    this.notice.hide();
    if (this.autoSteps) this.enterSafeMode('contextlost');
    try {
      this.gr.rebake(this.world);   // the sky, the image based light, the roof map of the weather
      snapMap(this);                // the picture from above of the radar and the big map
    } catch (e) { console.error('[gfx] drawing the baked things again failed:', e); }
    if (this.debug) this.debug.refresh();
  }

  /**
   * A map that did not build was replaced by the block (game/maps.js switchMap): the director's map and the map of the
   * checkpoint say the block too, so the wave is named right and a revival does not try the failed map again. True when it
   * changed something.
   */
  _adoptMap() {
    const f = this.mapFailure, core = this.director && this.director.core;
    if (!f || !core || !this.world || this.world.mapId === f.mapId) return false;
    core.map = this.world.mapId;
    if (core.checkpoint) core.checkpoint.map = this.world.mapId;
    return true;
  }

  /** The game could not start, not even on the block: back to the main menu with the reason on screen. */
  _startFailed(e) {
    console.error('[game] the game could not start:', e);
    this.switching = null;
    try { this.toMenu(); } catch (e2) { this.state = 'menu'; }
    this.notice.show(t('startFailTitle'), t('startFailSub', { reason: String(e && e.message ? e.message : e).slice(0, 160) }), 12);
  }

  setSound(on) {
    this.settings.sound = !!on;
    this.audio.setMuted(!on);
    this.saveSettings();
    this.hud.syncSettings();
  }

  /** Global keys: F3 toggles the FPS counter, Esc inside the pause menu goes back. */
  onKey(e) {
    if (!this.ready || (this.keys && this.keys.capturing)) return; // a key binding slot takes every key
    if (e.code === 'F3') {
      e.preventDefault();
      this.settings.showFps = !this.settings.showFps;
      this.saveSettings();
      this.hud.syncSettings();
    } else if (e.code === 'Escape' && !e.repeat) {
      // With pointer lock the browser swallows Esc and the lock change pauses the game.
      // Without it (lock refused, test mode) the key itself has to do it.
      if (this.state === 'playing') this.pause();
      else if (this.hud.screen === 'keys') this.keys.back();
      else if (this.hud.screen === 'whatsnew') this.whatsnew.back();
      else if (this.state === 'menu' && (this.hud.screen === 'settings' || this.hud.screen === 'controls')) this.hud.showScreen('menu');
      else if (this.state === 'paused' && performance.now() - (this.pausedAt || 0) > 300) {
        if (this.hud.screen === 'pause') this.resume();
        else if (this.hud.screen === 'settings' || this.hud.screen === 'controls') this.hud.showScreen('pause');
      }
    }
  }

  // ---------------------------------------------------------- game states
  /**
   * A new game. Wave 16: it has a seed of its own (opts.seed replays one) and wave 1 is on a random map of that
   * seed (core/maps openingMap): when another map is on screen it is rebuilt first, behind the loading screen,
   * and the call returns that promise; otherwise it starts at once.
   */
  startGame(opts = {}) {
    // a switch that is still running (and fails) must not leave this call with an unhandled rejection either
    if (this.switching) return this.switching.then(() => this.startGame(opts)).catch((e) => this._startFailed(e));
    try {
      this.audio.init();
      this.audio.resume();
      this.input.releaseAll(); // nothing pressed on a menu screen may leak into the game
      if (this.deathTimer) { clearTimeout(this.deathTimer); this.deathTimer = null; }
      return this._onMap(this.director.newSeed(opts.seed), () => this._beginGame(opts));
    } catch (e) { this._startFailed(e); }
  }

  /**
   * Run `step` with `map` on screen: at once when it is, otherwise once switchMap has built it behind the loading screen (the call then returns that
   * promise). Wave 18: a map that does not build falls back to the block inside switchMap; when even that fails, or when `step` itself throws, on either
   * branch, the game goes back to the menu with the reason (_startFailed): the loading screen never stays up and no rejection goes unhandled.
   */
  _onMap(map, step) {
    if (this.world.disposed || this.world.mapId !== map) return ensureMap(this, map).then(() => step()).catch((e) => this._startFailed(e));
    try { step(); } catch (e) { this._startFailed(e); }
  }

  _beginGame(opts) {
    // The clock goes back to zero before anything reads it, so the core rules start from 0 too.
    this.time = 0;
    this.acc = 0;
    this.enemies.clear();
    this.props.clear();
    this.grenades.clear();
    this.fx.clear();
    this.world._places();
    this.player.reset();
    this.weapons.reset();
    this.director.start();
    if (this._adoptMap()) this.hud.banner(t('wave') + ' 1', this.director.mapName(), 2.5);   // start() named the map that failed
    this.shop.reset();
    this.gr.uniforms.fade.value = 1;
    this.gr.uniforms.damage.value = 0;
    this.gr.uniforms.lowHealth.value = 0;
    this.player.damageFlash = 0;
    this.state = 'playing';
    this.hud.hideScreens();
    this.hud.showHud(true);
    this.gr.viewScene.visible = true;
    this.armProbe();
    this.testMode = !!opts.noLock;
    // a gamepad press is no user gesture: the browser would refuse the lock, so the pad plays without it
    if (!opts.noLock && !this.touchOn && this.lastDevice !== 'pad') this.input.lock();
  }

  restart() { this.startGame({ noLock: this.testMode }); }

  /** After the victory screen: keep fighting in the endless mode, through the shop. */
  continueEndless() {
    if (this.state !== 'victory') return;
    if (this.deathTimer) { clearTimeout(this.deathTimer); this.deathTimer = null; }
    this.audio.resume();
    this.director.continueEndless();
    this.showShop();
  }

  // ---- wave 12: the shop between waves and the revival at the wave of death
  /** The director calls this a moment after a wave is cleared. The game stands still while the shop is open. */
  openShop() {
    if (this.state !== 'playing') return;
    this.showShop();
  }

  showShop() {
    this.state = 'shop';
    this.input.unlock();
    this.input.releaseAll();
    this.audio.lowHealth = 0;
    this.player.damageFlash = 0;
    this.gr.uniforms.damage.value = 0;
    this.gr.uniforms.lowHealth.value = 0;
    // the shop stops the simulation, so nothing would quiet the minigun or the flamer, or lower a scope;
    // a grenade still on its fuse would hang in the air and go off in the countdown after the shop
    this.audio.weaponLoops(0, false, false);
    this.weapons.lowerSights();
    this.grenades.clear();
    // wave 14: the wave is over, so no rider is left on a vehicle; the wrecks and any engine voice go
    this.enemies.riders.clearWrecks();
    this.enemies.riders.silence();
    this.hud.bossBar(null);
    this.shop.open();
    // wave 15: the layout of the next wave's map is made now, not behind the loading screen
    const next = this.director.core.shop && this.director.core.shop.map;
    if (next) try { routesFor(next); } catch (e) { /* an unknown id is the switch's problem */ }
  }

  /**
   * "To battle": back into the game; the countdown to the next wave runs. Wave 15: the next wave has its
   * own map (core.map, chosen in the shop or by the order); when it is not the one on screen it is built
   * first behind the loading screen, and the call returns that promise.
   */
  leaveShop() {
    if (this.state !== 'shop' || this.switching) return;
    try {
      this.director.leaveShop();
      this.shop.close();
      this.input.releaseAll();
      return this._onMap(this.director.core.map || 'block', () => this._toBattle());
    } catch (e) { this._startFailed(e); }
  }

  _toBattle() {
    this._adoptMap();
    this.state = 'playing';
    this.hud.hideScreens();
    this.hud.showHud(true);
    this.armProbe();
    this.audio.resume();
    this.last = performance.now();
    // a click on the button is a user gesture; a refusal leaves the canvas click. A gamepad press is none.
    if (!this.testMode && !this.touchOn && this.lastDevice !== 'pad') this.input.lock();
  }

  /** "Revive at wave N": the scene is cleared, the checkpoint of that wave comes back and the wave starts again. */
  revive() {
    if (this.state !== 'dead' || !this.director.core.checkpoint || this.switching) return;
    try {
      if (this.deathTimer) { clearTimeout(this.deathTimer); this.deathTimer = null; }
      this.audio.resume();
      this.input.releaseAll();
      // wave 15: the wave of death is fought again on its own map (the checkpoint's)
      return this._onMap(this.director.core.checkpoint.map || 'block', () => this._revive());
    } catch (e) { this._startFailed(e); }
  }

  _revive() {
    this.acc = 0;
    this.enemies.clear();            // burning bots go with them
    this.props.clear();
    this.grenades.clear();           // a grenade thrown before the death must not go off in the new attempt
    this.fx.clear();
    this.world._places();
    this.player.reset();
    this.director.revive();          // money, score, counters, armour, and the arsenal through weapons.restore()
    this._adoptMap();
    this.gr.uniforms.fade.value = 1;
    this.gr.uniforms.damage.value = 0;
    this.gr.uniforms.lowHealth.value = 0;
    this.player.damageFlash = 0;
    this.audio.lowHealth = 0;
    this.shop.closeInventory();
    this.state = 'playing';
    this.hud.hideScreens();
    this.hud.showHud(true);
    this.gr.viewScene.visible = true;
    this.armProbe();
    this.last = performance.now();
    if (!this.testMode && !this.touchOn && this.lastDevice !== 'pad') this.input.lock();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.pausedAt = performance.now();
    this.director.setPaused(true);
    this.input.unlock();
    this.input.releaseAll();
    this.audio.suspend();
    this.enemies.riders.silence();  // engine voices stop; riding on after the pause starts them again
    this.weapons.lowerSights();     // the aim button was let go with everything else
    this.hud.showScreen('pause');
    this.shop.closeInventory();
  }

  resume() {
    if (this.state !== 'paused') return;
    const go = () => {
      if (this.state !== 'paused') return;
      this.hud.hideScreens();
      this.state = 'playing';
      this.director.setPaused(false);
      this.audio.resume();
      this.last = performance.now();
    };
    if (this.testMode || this.touchOn || this.lastDevice === 'pad') { go(); return; }   // a finger or a pad never has the mouse locked
    // Back into the fight only when the browser hands the mouse back. A click on the button always
    // does. The Esc key does not count as a user gesture, so there the menu simply stays open.
    this.input.lock().then((ok) => { if (ok) go(); });
  }

  toMenu() {
    if (this.deathTimer) { clearTimeout(this.deathTimer); this.deathTimer = null; }
    this.state = 'menu';
    this.input.unlock();
    this.audio.resume();
    this.enemies.clear();           // riders, vehicles, wrecks and engine voices with them
    this.grenades.clear();
    this.hud.bossBar(null);
    this.hud.showHud(false);
    this.hud.showScreen('menu');
    this.gr.uniforms.fade.value = 1;
    this.gr.uniforms.damage.value = 0;
    this.gr.uniforms.lowHealth.value = 0;
    this.audio.lowHealth = 0;
  }

  /**
   * Losing the lock pauses the game, and so does a refused lock in mouse play (the pause menu offers
   * the click that can lock). Gamepad play never asks for the lock, so nothing it does pauses here.
   */
  onPointerLockChange(locked, wasLocked = true) {
    if (!locked && (wasLocked || this.lastDevice !== 'pad') && this.state === 'playing' && !this.testMode && !this.touchOn) this.pause();
  }

  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.state = 'dead';
    this.audio.death();
    this.input.unlock();
    this.shop.closeInventory();
    this.deathTimer = setTimeout(() => {
      if (this.state !== 'dead') return;
      this.hud.showResult('dead', this.resultStats());
    }, 2200);
  }

  onVictory() {
    if (this.state !== 'playing') return;
    this.state = 'victory';
    this.audio.victory();
    this.input.unlock();
    // the last bot fell: the wrecks, the engine voices and the boss bar go with the fight
    this.enemies.riders.clearWrecks();
    this.enemies.riders.silence();
    this.hud.bossBar(null);
    this.deathTimer = setTimeout(() => {
      if (this.state !== 'victory') return;
      this.hud.showResult('victory', this.resultStats());
    }, 1600);
  }

  resultStats() {
    return this.director.result();
  }

  // ------------------------------------------------------------------ loop
  loop(now) {
    requestAnimationFrame((n) => this.loop(n));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) return;
    const raw = dt;
    dt = Math.min(dt, 0.1);
    this.frame(dt, raw);
  }

  menuCamera(dt) {
    this.menuT += dt * 0.07;
    const a = this.menuT;
    const cam = this.gr.camera;
    const v = this.world && this.world.menuView;
    if (v) {
      // wave 15: a generated map has its own view of itself; the camera sways slowly round its target
      const k = Math.sin(a * 1.3) * 0.2, dx = v.x - v.tx, dz = v.z - v.tz;
      cam.position.set(v.tx + dx * Math.cos(k) - dz * Math.sin(k), v.y + Math.sin(a * 1.7) * 1.2, v.tz + dx * Math.sin(k) + dz * Math.cos(k));
      cam.rotation.order = 'YXZ';
      cam.lookAt(v.tx, v.ty, v.tz);
      this.gr.setFov(58);
      return;
    }
    cam.position.set(Math.cos(a) * 31, 9 + Math.sin(a * 1.7) * 2.2, Math.sin(a) * 31);
    cam.rotation.order = 'YXZ';
    cam.lookAt(0, 2.5, 0);
    this.gr.setFov(58);
  }

  frame(dt, raw = dt) {
    // ---- wave 11: the gamepad feeds input before anything reads it (it may pause or resume);
    // the big map answers its key and closes outside of play
    if (this.pad) this.pad.poll(dt);
    if (this.touch) this.touch.poll(dt);   // wave 16: fingers feed the same input layer, before anything reads it
    if (this.bigMap) this.bigMap.update(dt);
    const realDt = raw;
    const st = this.state;
    const sim = st === 'playing' || st === 'dead' || st === 'victory';

    if (st === 'playing') {
      const [dx, dy] = this.input.takeMouse();
      this.player.look(dx, dy);
    } else {
      this.input.takeMouse();
    }

    if (sim) {
      this.time += dt;
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 8) {
        this.player.step(STEP, st === 'playing' ? this.input : this.idleInput());
        this.acc -= STEP;
        n++;
      }
      if (n === 8) this.acc = 0;
      this.player.updateCamera(dt);
      this.weapons.update(dt, st === 'playing' ? this.input : this.idleInput());
      this.enemies.update(dt);
      this.director.update(dt);
      this.props.update(dt);
      this.grenades.update(dt);
    } else if (st === 'menu') {
      this.menuCamera(dt);
    }

    // wave 18: the cells of parked vehicles show the level of detail their distance from the camera calls for (after the camera has moved)
    if (this.world) this.world.updateFleetLod(this.gr.camera, QUALITY[this.effectiveQuality()].fleetLod);

    if (st !== 'paused' && st !== 'shop') {
      this.fx.update(dt);
      this.audio && this.audio.update(dt);
    }

    // screen effects
    const u = this.gr.uniforms;
    if (sim) {
      const p = this.player;
      p.damageFlash = Math.max(0, p.damageFlash - dt * 1.6);
      u.damage.value = p.damageFlash;
      // red vignette below 40 health, heartbeat below 25
      u.lowHealth.value = p.alive ? clamp((PLAYER.lowHealthVignette - p.health) / PLAYER.lowHealthVignette, 0, 1) : 0;
      this.audio.lowHealth = p.alive ? clamp((PLAYER.heartbeatBelow - p.health) / PLAYER.heartbeatBelow, 0, 1) : 0;
      if (!p.alive) u.fade.value = clamp(1 - (p.time - p.deadAt - 0.8) * 0.45, 0.25, 1);
    }

    if (st === 'playing' || st === 'dead' || st === 'victory') {
      this.hud.update(dt, realDt);
      // new materials (spawned props) must join the cascaded shadows before they are drawn
      if ((this.frameNo = (this.frameNo || 0) + 1) % 90 === 0) this.gr.prepareScene();
    }
    this.gr.viewScene.visible = st === 'playing' || st === 'victory';
    if (this.playerShadow) this.playerShadow.update();
    if (!this.skipRender) {
      this.gr.render(st === 'paused' || st === 'shop' ? 0 : dt);
      if (this.probe) this.tickProbe(dt);   // wave 18: the canvas can be read only in the task that drew it
    }

    // automatic quality control
    if (st === 'playing' && !document.hidden && raw < 0.2) this.watchPerformance(raw);
  }

  idleInput() {
    return this._idle || (this._idle = {
      action: () => false, actionPressed: () => false, actionRecent: () => false, clearActionRecent() {},
      isDown: () => false, pressed: () => false, takeWheel: () => 0, left: false, right: false,
    });
  }

  watchPerformance(dt) {
    this.fpsAvg = lerp(this.fpsAvg, 1 / dt, 0.04);
    this.qualityCooldown = Math.max(0, this.qualityCooldown - dt);
    if (!this.settings.autoQuality || this.qualityCooldown > 0) return;
    if (this.fpsAvg < 38) this.lowTime += dt; else this.lowTime = Math.max(0, this.lowTime - dt);
    if (this.lowTime > 3.5) {
      const i = QUALITY_ORDER.indexOf(this.settings.quality);
      if (i > 0) {
        const next = QUALITY_ORDER[i - 1];
        this.applyQuality(next);
        this.hud.toast(t('qualityDropped') + ' ' + t('q_' + next));
      }
      this.lowTime = 0;
      this.qualityCooldown = 8;
    }
  }

  // ------------------------------------------------------ test and debug
  /** Run n frames synchronously, for automated checks. render=false skips drawing (fast). */
  stepFrames(n = 1, dt = 1 / 60, render = true) {
    this.skipRender = !render;
    try { for (let i = 0; i < n; i++) this.frame(dt); } finally { this.skipRender = false; }
  }

  /**
   * Count the separate objects (props, details, small clutter) a player would see
   * from a given eye position and heading. Walls, ground and sky do not count.
   */
  countVisibleItems(x, y, z, yaw, pitch = 0) {
    const cam = this.gr.camera;
    cam.position.set(x, y, z);
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const v = new THREE.Vector3();
    const colliders = this.world.colliders;
    let n = 0;
    const test = (px, py, pz) => {
      v.set(px, py, pz);
      if (!frustum.containsPoint(v)) return;
      const d = Math.hypot(px - x, py - y, pz - z);
      if (d > 55 || d < 0.5) return;
      const k = 0.5 / d;
      if (lineOfSight(colliders, x, y, z, px + (x - px) * k, py + (y - py) * k, pz + (z - pz) * k)) n++;
    };
    const items = this.world.items;
    for (let i = 0; i < items.length; i += 3) test(items[i], items[i + 1], items[i + 2]);
    for (const c of this.props.crates) if (c.alive) test(c.x, c.y + c.size / 2, c.z);
    for (const b of this.props.barrels) test(b.x, 0.45, b.z);
    for (const p of this.props.pickups) test(p.x, p.y + 0.4, p.z);
    return n;
  }

  /** A plain data view of the game, handy for tests and bug reports. */
  snapshot() {
    const p = this.player, d = this.director, w = this.weapons;
    return {
      state: this.state, time: +this.time.toFixed(2), wave: d.wave, phase: d.phase, endless: d.endless,
      enemiesAlive: this.enemies.aliveCount(), enemiesLeft: d.remaining(),
      riders: this.enemies.mountedCount(), wrecks: this.enemies.riders.wrecks.length, vehicles: this.enemies.riders.vehicles.count,
      player: { x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), health: Math.round(p.health), alive: p.alive },
      weapon: { id: w.cur.id, mag: w.cur.mag, reserve: w.cur.reserve },
      score: d.stats.score, kills: d.stats.kills, quality: this.settings.quality, graphics: this.gr.step,
      map: this.world.mapId,
    };
  }

  /** Wave 15, for checks: rebuild the scene on another map (game/maps.js switchMap); the state stays 'loading'. */
  switchMap(id) { return switchMap(this, id); }

  /** Dev only: saves the canvas through tools/shot-server.mjs. Needs ?shots in the page address. */
  async shot(name) {
    if (!/[?&]shots(&|$)/.test(location.search)) throw new Error('add ?shots to the page address to use shot()');
    if (this.world) this.world.updateFleetLod(this.gr.camera, QUALITY[this.effectiveQuality()].fleetLod);   // the camera may have been moved by hand since the last frame
    this.gr.render(0);
    const data = this.canvas.toDataURL('image/jpeg', 0.92);
    const r = await fetch('http://127.0.0.1:5175/shot?name=' + name, { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' } });
    return r.text();
  }
}

if (queryFlag(location.search, 'debug')) installDiagLog();   // wave 18: ?debug keeps the errors from the very start
const game = new Game();
window.__game = game;
game.init().catch((e) => {
  console.error(e);
  const label = document.getElementById('load-label');
  if (label) label.textContent = 'Error: ' + (e && e.message ? e.message : e);
});
