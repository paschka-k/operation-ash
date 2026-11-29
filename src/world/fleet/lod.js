// The level of detail of the parked vehicles (wave 18, task 06): the meshes of a 30 m cell of the world that has vehicles in it come in two sets, the
// near one (the body and its clear glass: fleetBody, fleetGlass) and the far one (fleetBodyFar), and exactly one set is shown. Which one follows from
// how far the camera is from the cell (core/fleet.js lodStep, with the thresholds of the quality in use: config.js QUALITY[..].fleetLod).
// World._flush registers every mesh of the fleet here as it makes it; Game.frame asks for the update once a frame, after the camera has moved.
//
// What a cell is: the vehicles of one 30 m chunk of the map, by the box of their near body (World._addGeo `like`). The distance is the one from the
// camera to the box of the near meshes of the cell (0 inside it): a cell whose cars are spread over the chunk is near as soon as any of them is
// within the threshold, not when the middle of the chunk is.

import * as THREE from 'three';
import { lodStep } from '../../core/fleet.js';

/** The two sets of a cell of vehicles, and what is shown of them. */
export class FleetLod {
  constructor() {
    this.cells = new Map();     // key of the chunk -> {near: [meshes], far: [meshes], box, isNear}
  }

  /** How many cells there are. */
  get count() { return this.cells.size; }

  /** Register a mesh of the cell \`key\`; level 'near' (the body and the glass) or 'far'. The mesh is tagged (userData.fleetLod) for the shots from above. */
  add(key, mesh, level) {
    if (level !== 'near' && level !== 'far') throw new RangeError('FleetLod.add: level must be near or far, got ' + String(level));
    let cell = this.cells.get(key);
    if (!cell) { cell = { near: [], far: [], box: new THREE.Box3(), isNear: false }; this.cells.set(key, cell); }
    cell[level].push(mesh);
    mesh.userData.fleetLod = level;
  }

  /**
   * All the meshes are in: the box of each cell (of its near meshes, or of its far ones when it has none) and the first state, the far level
   * (the cheaper one: the map is drawn once from above and compiled in it; the first frame of the game moves the cells near the camera to the
   * near level). A cell that has only one set shows it whatever the distance.
   */
  seal() {
    for (const cell of this.cells.values()) {
      cell.box.makeEmpty();
      for (const m of cell.near.length ? cell.near : cell.far) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        cell.box.union(m.geometry.boundingBox);
      }
      cell.isNear = !cell.far.length;
      this._show(cell);
    }
  }

  _show(cell) {
    for (const m of cell.near) m.visible = cell.isNear;
    for (const m of cell.far) m.visible = !cell.isNear;
  }

  /**
   * Put every cell at the level its distance from \`position\` (a Vector3) calls for, with the hysteresis of lodStep; range is {near, far} in
   * metres. Returns how many cells changed level. A cell with only one set is left as it is.
   */
  update(position, range) {
    let changed = 0;
    for (const cell of this.cells.values()) {
      if (!cell.near.length || !cell.far.length) continue;
      const next = lodStep(cell.isNear, cell.box.distanceToPoint(position), range);
      if (next === cell.isNear) continue;
      cell.isNear = next;
      this._show(cell);
      changed++;
    }
    return changed;
  }

  /** The state of every cell, as {key, near, box} (for a console or a test). */
  state() { return [...this.cells.entries()].map(([key, c]) => ({ key, near: c.isNear, box: c.box.clone(), meshes: c.near.length + c.far.length })); }
}
