// The place and the camera. Pure.
//
// The world: y is up. The camera's journey is a straight line at height 0 toward -z (into the picture),
// travelled steadily for the whole song, slowly, as time passes. The horizon is the plane y = 0 seen at
// infinity; the lights of the world lie on a plain far below (y = -GROUND), and the plain streams
// toward the camera all the time, faster than the camera travels: the land passes under us. The words
// are set on planes that face the journey's camera (stageCamera) at the stage distance STAGE, where a
// frame is 2 units high (y from -1 to 1) and 2 * 16 / 9 wide.
//
// The camera itself (cameraAt) has moves of its own on top of the journey. It walks an arc round the
// stage: it stands to one side of the journey and turns back toward the stage's middle, so the words
// hold their place in the frame and turn a little, while everything far (the far lights, the plain,
// the horizon) slides across the frame behind them. And in the interlude, where it flies over the plain,
// it weaves and banks. It never leaves the journey's height, so the horizon is always the world's.
import { camera } from '../math.js';
import { smooth } from '../ease.js';

export const FOV = (30 * Math.PI) / 180;
export const STAGE = 1 / Math.tan(FOV / 2); // 3.732: the distance at which the frame is 2 units high
export const GROUND = 26; // how far below the plain of lights lies

// a keyframed value: keys [[t, v], ...] ascending; between two keys it eases (smoothstep) from one to
// the next; before the first and after the last it holds
export function keyed(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      return v0 + (v1 - v0) * smooth(t0, t1, t);
    }
  }
  return keys[keys.length - 1][1];
}

// The camera's speed toward -z, units a second: slow through the verses, faster where the song
// travels (the climax, the saxophone's interlude), almost still at the end.
const SPEED = [
  [0, 0.05],
  [19.8, 0.05],
  [24, 0.11],
  [84, 0.11],
  [88, 0.3],
  [104, 0.3],
  [108, 0.08],
  [112.2, 0.1],
  [117, 9],
  [133.5, 9],
  [141, 0.4],
  [143, 0.13],
  [177, 0.13],
  [182, 0.018],
  [240, 0.018],
];
// How fast the plain streams toward the camera by itself, units a second (the camera's own speed comes
// on top of it): a slow steady stream through the verses, more where the song swells, less in the
// flight (the camera's speed carries it there), ebbing as day comes.
const FLOW = [
  [0, 6],
  [84, 6],
  [90, 8.5],
  [104, 8.5],
  [110, 5],
  [114, 3],
  [134, 3],
  [141, 6],
  [180, 6],
  [200, 4],
  [227.1, 2.6],
];
// the integral of a keyed speed from 0 to t, tabled every STEP seconds
const STEP = 0.05;
function integralOf(keys) {
  const n = Math.ceil(240 / STEP) + 2;
  const a = new Float64Array(n);
  for (let i = 1; i < n; i++) a[i] = a[i - 1] + keyed(keys, (i - 0.5) * STEP) * STEP;
  return (t) => {
    const x = Math.min(Math.max(t / STEP, 0), n - 1.001);
    const i = Math.floor(x);
    return a[i] + (a[i + 1] - a[i]) * (x - i);
  };
}
// the distance the camera has travelled by t
export const travelled = integralOf(SPEED);
// how far the plain has streamed toward the camera by t (toward +z): everything that lies on the plain
// (its tiles, the rings on it, the words written on it) is moved by this
export const flowed = integralOf(FLOW);

// Where the horizon lies in the frame (-1 the bottom edge, 1 the top): the camera looks a little up,
// so the lights of the world keep to the lower part and the sky is where the words are; it tips down
// toward the plain where the song looks down, and up into the sky where the light travels on.
const HORIZON = [
  [0, -0.46],
  [26.5, -0.46],
  [31, -0.08],
  [35, -0.08],
  [38.4, -0.46],
  [43.4, -0.46],
  [46.6, 0.14],
  [51.8, 0.14],
  [56.6, -0.44],
  [84, -0.44],
  [90, -0.9],
  [104, -0.9],
  [112, -0.5],
  [118.5, 0.62],
  [133, 0.62],
  [141.5, -0.5],
  [176, -0.5],
  [186, -0.36],
  [240, -0.3],
];
export const horizonAt = (t) => keyed(HORIZON, t);

// ---- the journey
// the camera's place on its journey at t
export function journeyAt(t) {
  return [0, 0, -travelled(t)];
}
const pitchAt = (t) => Math.atan(-horizonAt(t) / STAGE);
// a breath of sway, so nothing ever stands quite still
const swayAt = (t) => 0.006 * Math.sin(t * 0.21) + 0.004 * Math.sin(t * 0.13 + 1.7);

// a camera at eye, turned yaw to the right of -z, looking pitch up, rolled roll about its line of sight
// -> math.js camera() (viewProj, right, up, forward, eye, f, aspect)
function look(eye, yaw, pitch, aspect, roll = 0) {
  const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  return camera({ eye, target: [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]], fovY: FOV, aspect, near: 0.02, far: 6000, roll });
}

// The journey's camera at t: on the journey, looking ahead. The words' planes are set by it (stagePlane),
// and the end card is seen by it.
export function stageCamera(t, aspect) {
  return look(journeyAt(t), swayAt(t), pitchAt(t), aspect);
}

// ---- the camera's own moves
// The arc: how far the camera stands to the right of its journey (stage units), turned back toward the
// stage's middle. Every key is a turning point, so it goes from one side to the other and never stops
// between; it turns between the lines of the song, and a line is sung as the camera passes in front of
// it. Less where the camera travels fast toward the words (the planes of the words are far from the
// stage's middle there, and would slide in the frame), and all but on the journey while "the light goes
// traveling on" closes up at our feet (93 to 95.5: what is that near slides most). Nothing in the
// flight (it weaves there instead).
const ARC = [
  [0, -0.22],
  [13, 0.16],
  [27.5, -0.3],
  [38.5, 0.18],
  [51.5, -0.28],
  [67.5, 0.3],
  [80, -0.22],
  [89, 0.18],
  [99, -0.2],
  [110, 0.16],
  [118, 0],
  [138, 0],
  [151, 0.26],
  [165.5, -0.3],
  [180, 0.3],
  [197, -0.22],
  [227.08, 0.2],
];
const DEG = Math.PI / 180;
// The flight over the plain: the camera turns its look to the right (+) and to the left of the journey
// and back, and banks into every turn as something that flies does (BANK: its roll, negative while it
// turns right; each key at the middle of a turn).
const WEAVE = [
  [112, 0],
  [119.5, 3.2],
  [126, -3.8],
  [132.5, 3],
  [139, 0],
].map(([t, d]) => [t, d * DEG]);
const BANK = [
  [112.5, 0],
  [115.75, -3],
  [122.75, 4.2],
  [129.25, -3.8],
  [135.75, 2.6],
  [139.5, 0],
].map(([t, d]) => [t, d * DEG]);
// the camera's roll at t (the ground of the picture rolls with it: sky.js)
export const bankAt = (t) => keyed(BANK, t);

// the camera's place at t: beside its journey, never above or below it
export function eyeAt(t) {
  return [keyed(ARC, t), 0, -travelled(t)];
}

// The camera at t -> math.js camera()
export function cameraAt(t, aspect) {
  const eye = eyeAt(t);
  const pitch = pitchAt(t);
  const sway = swayAt(t);
  // turned toward the stage's middle: the point STAGE ahead of the journey's camera
  const reach = STAGE * Math.cos(pitch);
  const yaw = Math.atan2(reach * Math.sin(sway) - eye[0], reach * Math.cos(sway)) + keyed(WEAVE, t);
  return look(eye, yaw, pitch, aspect, bankAt(t));
}

// The plane a phrase is set on: facing the journey's camera as it is at time tRef, at the stage distance,
// with its origin where that camera looks. Stage units: x right, y up, 1 = half the frame's height.
export function stagePlane(tRef, aspect = 16 / 9, depth = STAGE) {
  const c = stageCamera(tRef, aspect);
  const o = [c.eye[0] + c.forward[0] * depth, c.eye[1] + c.forward[1] * depth, c.eye[2] + c.forward[2] * depth];
  return { o, x: c.right, y: c.up, n: c.forward, s: depth / STAGE };
}
