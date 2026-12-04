// The air of the picture over the song: the ground colours behind everything (renderer.js back), the
// glow at the horizon, and the lens. Evening at the start, night through the middle, the first light of
// a day that does not quite come at the end. Pure.
import { hex } from './palette.js';
import { keyed, horizonAt, bankAt } from './world.js';

// [t, top, at the horizon, bottom] as display colours
const AIR = [
  [0, '#010207', '#03040b', '#010206'],
  [7, '#02030b', '#0a0b1c', '#020309'],
  [15, '#04050f', '#1c1026', '#03040a'],
  [20, '#05050f', '#2a1429', '#04040b'],
  [30, '#03040d', '#141230', '#03040b'],
  [40, '#02030b', '#0b0f28', '#03040b'],
  [68, '#02030b', '#0c0f28', '#03040b'],
  [80, '#04040d', '#1c1230', '#04040b'],
  [88, '#08061a', '#2c1634', '#06050e'],
  [104, '#0a0718', '#341a30', '#07050d'],
  [110, '#02030b', '#0a0d22', '#03040b'],
  [140, '#02040c', '#0a1228', '#03040c'],
  [166, '#02040c', '#0b1026', '#03040c'],
  [174, '#0a0816', '#2e1c2c', '#07060e'],
  [181, '#04061a', '#141a3a', '#04050f'],
  [190, '#050a22', '#1e2248', '#05060f'],
  [205, '#0a1232', '#4a3454', '#090812'],
  [218, '#111c44', '#8a5a64', '#0f0c16'],
  [227, '#16244f', '#b87c70', '#14101a'],
].map(([t, a, b, c]) => [t, hex(a), hex(b), hex(c)]);

// [t, colour of the glow at the horizon (display), strength, half width, half height]
const GLOW = [
  [0, '#ff9a5a', 0, 1.6, 0.25],
  [14, '#ff9a5a', 0.02, 1.6, 0.25],
  [19, '#ff8f5e', 0.16, 1.7, 0.3],
  [27, '#ff7f7a', 0.08, 1.7, 0.26],
  [38, '#c08cff', 0.015, 1.6, 0.22],
  [68, '#ffb070', 0.01, 1.4, 0.2],
  [86, '#ffb86a', 0.07, 1.6, 0.3],
  [102, '#ffc27a', 0.2, 1.9, 0.42],
  [110, '#ffc27a', 0.0, 1.6, 0.3],
  [166, '#ffc890', 0.0, 1.6, 0.3],
  [174, '#ffcf9a', 0.16, 2.2, 0.6],
  [181, '#ffd0a0', 0.03, 1.6, 0.25],
  [190, '#ffc49a', 0.06, 1.5, 0.2],
  [208, '#ffc8a0', 0.2, 1.9, 0.26],
  [222, '#ffd2a8', 0.36, 2.2, 0.28],
  [227, '#ffd8b0', 0.42, 2.3, 0.3],
].map(([t, c, s, rx, ry]) => [t, hex(c), s, rx, ry]);

function track(keys, t) {
  if (t <= keys[0][0]) return keys[0];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const a = keys[i - 1];
      const b = keys[i];
      const u = (t - a[0]) / (b[0] - a[0]);
      const e = u * u * (3 - 2 * u);
      return a.map((v, k) => (k === 0 ? t : Array.isArray(v) ? v.map((x, j) => x + (b[k][j] - x) * e) : v + (b[k] - v) * e));
    }
  }
  return keys[keys.length - 1];
}

// the renderer's ground at t (roll: the camera's, so that the ground's horizon is the world's)
export function backAt(t) {
  const [, top, mid, bot] = track(AIR, t);
  const [, gc, gs, rx, ry] = track(GLOW, t);
  const h = horizonAt(t);
  return {
    top,
    mid,
    bot,
    horizon: [h, 0.55, 0.16],
    roll: bankAt(t),
    glow: [0, h, rx, ry],
    glowColor: [gc[0] * gs, gc[1] * gs, gc[2] * gs, 2],
  };
}

// the lens and the print at t
const BLOOM = [[0, 0.5], [84, 0.5], [90, 0.62], [106, 0.62], [112, 0.5], [227, 0.55]];
export function lensAt(t) {
  return { bloom: keyed(BLOOM, t), veil: 0.07, exposure: 1, vignette: 0.32, grain: 0.035, fade: 0, tint: [1, 1, 1] };
}
