// Changing the map between waves (wave 15). The old map goes completely (bots, riders, wrecks, grenades,
// effects, props, scatter, static level), the new one is built, lit, compiled and photographed from above,
// and the player stands on its start. Behind a loading screen "Loading map: <name>".
//
//   await switchMap(game, 'port')     always rebuilds
//   await ensureMap(game, 'block')    only when another map is on screen; resolves true when it switched
//   snapMap(game)                     game.mapView = {mapId, half, image} for the big map and the radar
//   gr.buildShelter(world) / gr.clearShelter()   the roof map of the weather: built with the map when it has weather, freed with it
//
// Wave 18: a map that does not build no longer leaves the loading screen up for ever. The half-built map is thrown away,
// the block is built instead, game.mapFailure = {mapId, reason} says what failed (Game._adoptMap makes the wave's map the
// block for the director) and a notice tells the player; when even the block fails the promise rejects and the caller
// (main.js) goes back to the menu.
//
// The caller decides the game state afterwards (Game.leaveShop, startGame, revive in main.js).

import { buildLevel } from '../world/level.js';
import { createScatter } from '../world/scatter.js';
import { t } from '../config.js';

/** The street lamps of a map for the renderer's lamp lights: the layout's, or the block's standing posts. */
export function mapLamps(world) {
  if (world.layout) return world.layout.lamps.map((l) => ({ x: l.x, y: l.y, z: l.z, color: l.color }));
  return (world.lampList || []).filter((l) => !l.fallen).map((l) => ({ x: l.x + 0.6, y: 5.4, z: l.z }));
}

/** The picture from above of the map on screen (null when it cannot be taken: the maps draw the footprints). */
export function snapMap(game) {
  const w = game.world;
  let image = null;
  try { image = game.gr.renderTopDown(w.half); } catch (e) { image = null; }
  game.mapView = { mapId: w.mapId, half: w.half, image };
  return game.mapView;
}

/** Why a build failed, in a line for the player. */
const reasonOf = (e) => String(e && e.message ? e.message : e).slice(0, 160);

/** Throw away what a failed build left: the litter, the roof map, the half-built level. Never throws. */
function discard(game) {
  const gr = game.gr;
  try {
    if (game.scatter) { gr.removeNoAO(game.scatter.group); game.scatter.dispose(); game.scatter = null; }
  } catch (e) { game.scatter = null; }
  try { gr.clearShelter(); } catch (e) { /* nothing to free */ }
  try { if (game.world) game.world.dispose(); } catch (e) { /* the level may be half made */ }
}

/** Let the browser draw the loading screen once (a hidden tab draws nothing: then a short timer does). */
function paint() {
  return new Promise((resolve) => {
    let done = false;
    const go = () => { if (!done) { done = true; setTimeout(resolve, 0); } };
    requestAnimationFrame(go);
    setTimeout(go, 60);
  });
}

/**
 * Throw the map on screen away and build `mapId`. Returns a promise; a second call while one runs gets
 * the same promise. The game stays in the state 'loading' until the caller sets its own.
 */
export function switchMap(game, mapId) {
  if (game.switching) return game.switching;
  const build = async (mapId) => {
    const t0 = performance.now();
    const gr = game.gr, hud = game.hud;
    game.state = 'loading';
    if (game.bigMap && game.bigMap.isOpen) game.bigMap.close();
    hud.bossBar(null);
    hud.showScreen('loading');
    hud.setLoading(0.15, t('mapLoading', { name: t('map_' + mapId) }));
    await paint();
    const t1 = performance.now();

    // everything that lives on the old map
    game.enemies.clear();          // bots, riders, vehicles, wrecks, engine voices
    game.grenades.clear();
    game.fx.clear();               // particles, fires, bullet holes, tracers
    game.props.clear();            // crates, barrels, supply points (the pools stay)
    if (game.scatter) {
      gr.removeNoAO(game.scatter.group);
      game.scatter.dispose();
      game.scatter = null;
    }
    gr.clearShelter();             // the roof map of the weather goes with the map it was drawn from
    game.world.dispose();

    // the new map: static level, props, spawn and cover points; litter; its light and weather
    buildLevel(gr.scene, game, mapId);
    game.scatter = createScatter(gr.scene, game.world, game.effectiveQuality ? game.effectiveQuality() : game.settings.quality);
    gr.addNoAO(game.scatter.group);
    gr.applyAtmosphere(game.world.layout ? game.world.layout.atmosphere : mapId);
    gr.setLampLights(mapLamps(game.world));
    gr.prepareScene();
    game.player.reset();
    game.player.updateCamera(0);
    const t2 = performance.now();
    snapMap(game);
    const t2b = performance.now();
    gr.buildShelter(game.world);   // wave 16: rain, snow and dust stay out from under roofs (only maps with weather)
    const t2c = performance.now();
    gr.renderer.compile(gr.scene, gr.camera);
    hud.setLoading(1, t('mapLoading', { name: t('map_' + mapId) }));
    const t3 = performance.now();
    game.lastSwitch = { mapId, ms: Math.round(t3 - t0), build: Math.round(t2 - t1), snapAndCompile: Math.round(t3 - t2), shelter: Math.round(t2c - t2b) };
    console.info(`[map] ${mapId}: ${game.lastSwitch.ms} ms (build ${game.lastSwitch.build}, picture and shaders ${game.lastSwitch.snapAndCompile})`);
  };
  const run = async () => {
    game.mapFailure = null;
    try {
      await build(mapId);
    } catch (e) {
      console.error(`[map] ${mapId} did not build:`, e);
      discard(game);
      game.mapFailure = { mapId, reason: reasonOf(e) };
      if (mapId === 'block') throw e;   // nothing left to fall back to
      try {
        await build('block');
      } catch (e2) {
        console.error('[map] the block did not build either:', e2);
        discard(game);
        throw e2;
      }
      // game.mapFailure stays set: the game layer (Game._adoptMap) tells the director that the wave is on the block now
      if (game.notice) game.notice.show(t('mapFailTitle'), t('mapFailSub', { name: t('map_' + mapId), reason: reasonOf(e), block: t('map_block') }), 8);
    }
  };
  const p = run().finally(() => { game.switching = null; });
  game.switching = p;
  return p;
}

/** switchMap only when `mapId` is not the map on screen. Resolves true when it switched. */
export function ensureMap(game, mapId) {
  if (game.switching) return game.switching.then(() => ensureMap(game, mapId));
  if (game.world && game.world.mapId === mapId && !game.world.disposed) return Promise.resolve(false);   // a level thrown away by a failed build is no map on screen
  return switchMap(game, mapId).then(() => true);
}
