// core/maps: the ten maps, the random draw of the map of every wave and the choice in the shop.
// Pure: works on the game state of core/waves (g.map, g.shop, g.checkpoint, g.mapRng).
//
//   randomMap(rng, 'port')    -> any of the ten but 'port'   the map of a wave: random, never the same twice in a row
//   openingMap(seed)          -> the map wave 1 of a game with this seed is fought on (restart() draws the same)
//   mapChoiceOpen(6, false)   -> true            the shop after wave 5 lets the player pick
//   chooseMap(g, 'desert')    -> {ok: true}      or {ok: false, reason: 'closed' | 'unknown'}
//
// 'block' is the hand-built city block of src/world/level.js; the other nine are generated from data
// (core/mapgen). The names and the one-line themes are in config.js under map_<id> and mapTheme_<id>.
// The order of MAP_IDS is the order of the cards in the shop; it no longer says which map a wave gets.

import { createRng } from './math.js';
import { MAP_CHOICE_FROM_WAVE } from './rules.js';

export { MAP_CHOICE_FROM_WAVE };

/** The ten maps (the order of the cards in the shop). */
export const MAP_IDS = ['block', 'port', 'factory', 'oldtown', 'railyard', 'airfield', 'winter', 'night', 'desert', 'construction'];

/** One row per map: the keys of its name and theme line in config.js, and its place in the shop (1-10). */
export const MAPS = MAP_IDS.map((id, i) => ({ id, nameKey: 'map_' + id, themeKey: 'mapTheme_' + id, order: i + 1 }));

// The maps are drawn from a stream of their own, so choosing a map never shifts the order of the bots
// (g.rng) or anything else that grows out of the seed.
const MAP_STREAM = 0x4d415053;

/** The stream of numbers the maps of a game are drawn from. */
export function createMapRng(seed) { return createRng((seed ^ MAP_STREAM) >>> 0); }

/**
 * The map of a wave: one of the ten at random, never `previous` (the map of the wave before; null or an
 * unknown id for wave 1: any of the ten). Takes exactly one number from `rng`.
 */
export function randomMap(rng, previous = null) {
  const pool = MAP_IDS.includes(previous) ? MAP_IDS.filter((id) => id !== previous) : MAP_IDS;
  return pool[Math.floor(rng() * pool.length)];
}

/** The map wave 1 of a game with this seed is fought on: the first draw of the stream of that seed. */
export function openingMap(seed) { return randomMap(createMapRng(seed), null); }

/** Can the player pick the map of wave `nextWave`? From MAP_CHOICE_FROM_WAVE on, and always when endless. */
export function mapChoiceOpen(nextWave, endless = false) {
  return !!endless || nextWave >= MAP_CHOICE_FROM_WAVE;
}

/** Pick the map of the next wave in the shop. leaveShop() takes it into g.map and the checkpoint. */
export function chooseMap(g, id) {
  if (!MAP_IDS.includes(id)) return { ok: false, reason: 'unknown' };
  if (g.phase !== 'shop' || !g.shop || !mapChoiceOpen(g.wave + 1, g.endless)) return { ok: false, reason: 'closed' };
  g.shop.map = id;
  return { ok: true };
}
