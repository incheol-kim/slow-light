// Vectors and 4x4 matrices for the camera. Pure. Vectors are [x, y, z] arrays; matrices are
// Float32Array(16) in column-major order (as WebGL takes them): m[col * 4 + row].

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const mix3 = (a, b, x) => [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x, a[2] + (b[2] - a[2]) * x];

export function normalize(a) {
  const l = length(a);
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}

// The camera's matrix: view (eye looking at target, up as given, rolled by roll radians about the
// line of sight) times a perspective projection with a vertical field of view of fovY radians.
// -> { viewProj: Float32Array(16), right, up, forward (unit vectors of the camera), eye, f (1 / tan(fovY / 2)) }
export function camera({ eye, target, up = [0, 1, 0], fovY, aspect, near = 0.05, far = 4000, roll = 0 }) {
  const fwd = normalize(sub(target, eye));
  let right = normalize(cross(fwd, up));
  let upv = cross(right, fwd);
  if (roll) {
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const r2 = add(scale(right, c), scale(upv, s));
    upv = sub(scale(upv, c), scale(right, s));
    right = r2;
  }
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  // rows of the view matrix: right, up, -forward; then the projection
  const m = new Float32Array(16);
  const tx = -dot(right, eye);
  const ty = -dot(upv, eye);
  const tz = dot(fwd, eye);
  const px = f / aspect;
  const pz = (far + near) * nf;
  const pw = 2 * far * near * nf;
  // clip.x = px * (right . p + tx); clip.y = f * (up . p + ty); clip.z = pz * zv + pw; clip.w = -zv,
  // with zv = -(forward . p) + tz
  for (let c = 0; c < 3; c++) {
    m[c * 4 + 0] = px * right[c];
    m[c * 4 + 1] = f * upv[c];
    m[c * 4 + 2] = pz * -fwd[c];
    m[c * 4 + 3] = fwd[c];
  }
  m[12] = px * tx;
  m[13] = f * ty;
  m[14] = pz * tz + pw;
  m[15] = -tz;
  return { viewProj: m, right, up: upv, forward: fwd, eye: [...eye], f, aspect };
}

// A world point through the camera -> [x, y] in the frame, each -1 .. 1 (y up), and the depth along
// the line of sight (w; not positive: behind the camera).
export function project(cam, p) {
  const m = cam.viewProj;
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  return [x / w, y / w, w];
}
