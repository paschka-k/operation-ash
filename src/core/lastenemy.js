// core/lastenemy: the last enemy of a wave gives himself away.
// When one bot is left in the wave (nobody in the queue, one in play) and he has been the only one for
// LAST_ENEMY_REVEAL_SECS of play, the maps mark him, whatever the setting for enemies on the maps says.
// Pure: the state is one small object kept in the game state (g.lastEnemy), the time `now` (ms of play) comes in.
//
//   const st = createLastEnemy()
//   trackLastEnemy(st, queued, alive, now) -> {revealed, justRevealed}   call once per tick of a wave
//   resetLastEnemy(st)                     end of the wave, death, revival: the count starts over
//
// The count starts at the moment he became the last one and starts over whenever the number of bots left
// changes (he is no longer the last, or nobody is left). Time of play does not run in a pause, so a pause does
// not count: the caller's `now` stands still there.

import { LAST_ENEMY_REVEAL_SECS } from './rules.js';

export function createLastEnemy() { return { since: null, revealed: false }; }

export function resetLastEnemy(st) {
  st.since = null;
  st.revealed = false;
  return st;
}

/**
 * Look at the wave once per tick: `queued` bots still to come, `alive` bots in play, `now` ms of play.
 * Returns {revealed, justRevealed}; justRevealed is true on the one call that turns the mark on.
 */
export function trackLastEnemy(st, queued, alive, now) {
  if (!(queued === 0 && alive === 1)) {
    st.since = null;
    st.revealed = false;
    return { revealed: false, justRevealed: false };
  }
  if (st.since === null) st.since = now;
  let justRevealed = false;
  if (!st.revealed && now - st.since >= LAST_ENEMY_REVEAL_SECS * 1000) { st.revealed = true; justRevealed = true; }
  return { revealed: st.revealed, justRevealed };
}
