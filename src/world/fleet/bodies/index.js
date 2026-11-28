// The builders of the models by look.body (core/fleet.js FLEET): one file per family.
// Each builder sets the axles, lofts the hull and adds its lamps, cuts, handles, mirrors and special parts.
// Numbers are metres in the model's frame (nose at +x).

import { TESLA } from './tesla.js';
import { SPORT } from './sport.js';
import { CYBER } from './cyber.js';
import { HEAVY } from './heavy.js';

export const BODIES = { ...TESLA, ...SPORT, ...CYBER, ...HEAVY };
