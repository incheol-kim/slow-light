// GLSL. Everything in the picture is one kind of thing: a stroke of light on a plane in space, drawn as
// an instanced quad whose fragment shader measures the distance to the stroke exactly (a line, an arc,
// a box, or a picture of text), so edges are smooth at any size without multisampling.

// ---- strokes
export const STROKE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 iPos;
layout(location = 2) in vec3 iAx;
layout(location = 3) in vec3 iAy;
layout(location = 4) in vec4 iShape;
layout(location = 5) in vec2 iTrim;
layout(location = 6) in vec4 iColor;
layout(location = 7) in vec4 iMisc; // kind, soft, head, tail
layout(location = 8) in vec4 iAux; // dashes: period, duty, phase, - | text picture: u0, v0, u1, v1
layout(location = 9) in float iCaps;
uniform mat4 uViewProj;
uniform mat4 uModel; // the layer's own placement (rigid, with one scale)
uniform vec2 uViewport; // pixels
uniform vec2 uJitter; // pixels: the sub-frame's shift
uniform float uProjF; // 1 / tan(fovY / 2)
uniform vec4 uField; // a field's life: time, twinkle amount, twinkle rate, the part of its lights that are on
uniform vec2 uFieldAir; // 1 for a field (else 0), how fast its lights fade with distance (1 / units)
uniform vec4 uRings[14]; // rings spreading over a field: x, z of the middle, radius, strength (0: none)
out vec2 vP;
flat out vec4 vShape;
flat out vec2 vTrim;
flat out vec4 vColor;
flat out vec4 vMisc;
flat out vec4 vAux;
flat out float vCaps;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 pos = (uModel * vec4(iPos, 1.0)).xyz;
  vec3 ax = mat3(uModel) * iAx;
  vec3 ay = mat3(uModel) * iAy;
  float sc = length(ax);
  ax /= sc;
  ay /= sc;
  float kind = iMisc.x;
  float soft = iMisc.y * sc;
  vec4 shape = iShape;
  if (kind < 0.5) shape.xy *= sc;
  else if (kind < 1.5) shape.xy *= sc;
  else shape *= sc;
  vec4 clip = uViewProj * vec4(pos, 1.0);
  float pxWorld = max(clip.w, 1e-4) * 2.0 / (uProjF * uViewport.y);
  float pad = soft * 1.25 + 1.5 * pxWorld;
  vec2 he;
  if (kind < 0.5) he = vec2(shape.x + shape.y + pad, shape.y + pad);
  else if (kind < 1.5) he = vec2(shape.x + shape.y + pad);
  else if (kind < 2.5) he = shape.xy + shape.w + pad;
  else he = shape.xy;
  vec2 lp = aCorner * he;
  vec3 wp = pos + ax * lp.x + ay * lp.y;
  gl_Position = uViewProj * vec4(wp, 1.0);
  gl_Position.xy += uJitter * 2.0 / uViewport * gl_Position.w;
  vP = lp;
  vShape = shape;
  vTrim = iTrim;
  vColor = iColor;
  // a field's lights: each comes on at its own moment, twinkles at its own pace, flares as a ring passes
  // it, and fades with distance
  if (uFieldAir.x > 0.5) {
    float h = hash(iPos * 7.31 + 0.5);
    float h2 = hash(iPos.zxy * 3.17 + 2.5);
    float h3 = hash(iPos.yzx * 5.77 + 9.1);
    float tw = 0.5 + 0.5 * sin(uField.x * uField.z * (0.35 + 1.3 * h2) + h * 6.2832);
    float lit = smoothstep(h3 - 0.015, h3 + 0.015, uField.w * 1.03 - 0.015);
    // a light that a ring is passing flares, whether it is on or not
    float ring = 0.0;
    for (int i = 0; i < 14; i++) {
      vec4 r = uRings[i];
      if (r.w > 0.0) {
        float dd = (distance(pos.xz, r.xy) - r.z) / (5.0 + 0.11 * r.z);
        ring += r.w * exp(-dd * dd);
      }
    }
    // in the ring a light burns toward white
    vColor.rgb = vColor.rgb * (lit * mix(1.0, tw * tw * 1.6, uField.y) + 3.0 * ring) + vec3(1.0, 0.94, 0.86) * (1.1 * ring);
    vColor.rgb *= exp(-clip.w * uFieldAir.y);
  }
  vMisc = vec4(kind, soft, iMisc.z, iMisc.w);
  vAux = iAux;
  if (kind < 2.5) vAux.xz *= sc;
  vCaps = iCaps;
}`;

export const STROKE_FRAG = `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vShape;
flat in vec2 vTrim;
flat in vec4 vColor;
flat in vec4 vMisc;
flat in vec4 vAux;
flat in float vCaps;
uniform sampler2D uTex;
uniform float uGain;
uniform vec2 uClip; // the layer is drawn only between these two heights of the frame (pixels from the bottom)
out vec4 o;
const float PI = 3.14159265358979;

float sdBox(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

void main() {
  float kind = vMisc.x;
  float soft = vMisc.y;
  float t0 = vTrim.x;
  float t1 = vTrim.y;
  if (t1 <= t0 || gl_FragCoord.y < uClip.x || gl_FragCoord.y > uClip.y) discard;
  // the size of a pixel here in the stroke's own units: across its x, across its y, and on average. A
  // stroke seen at a slant (the words on the plain far below) has very different ones, and its edge is
  // smoothed by the one that lies across that edge.
  float pxX = length(vec2(dFdx(vP.x), dFdy(vP.x)));
  float pxY = length(vec2(dFdx(vP.y), dFdy(vP.y)));
  float px = 0.5 * (length(dFdx(vP)) + length(dFdy(vP)));
  float aa = px; // across the nearest edge
  float along = px; // along the stroke (the dashes)
  float capA = mod(vCaps, 2.0);
  float capB = floor(vCaps * 0.5);
  float d;
  float u = 0.0;
  float len = 1.0;
  float w = 1.0;
  float thin = 1.0; // 1: a line (its energy falls with its width), 2: a dot (with its area)
  if (kind < 0.5) {
    float L = vShape.x;
    w = vShape.y;
    float xa = mix(-L, L, t0);
    float xb = mix(-L, L, t1);
    vec2 q = vec2(abs(vP.x - 0.5 * (xa + xb)) - 0.5 * (xb - xa), abs(vP.y) - w);
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    if (capA > 0.5) d = min(d, length(vP - vec2(xa, 0.0)) - w);
    if (capB > 0.5) d = min(d, length(vP - vec2(xb, 0.0)) - w);
    len = 2.0 * L;
    u = clamp((vP.x + L) / max(len, 1e-6), 0.0, 1.0);
    thin = 1.0 + clamp(1.0 - L / max(px, 1e-9), 0.0, 1.0);
    aa = L > 0.0 ? pxY : px;
    along = pxX;
  } else if (kind < 1.5) {
    float r = vShape.x;
    w = vShape.y;
    float a1 = vShape.z;
    float sw = vShape.w - a1;
    float as = a1 + sw * t0;
    float ae = a1 + sw * t1;
    float mid = 0.5 * (as + ae);
    float hf = 0.5 * abs(ae - as);
    float cm = cos(mid);
    float sm = sin(mid);
    vec2 pr = vec2(cm * vP.x + sm * vP.y, -sm * vP.x + cm * vP.y);
    float ang = atan(pr.y, pr.x);
    float lr = length(vP);
    aa = max(length(vec2(dFdx(lr), dFdy(lr))), 0.35 * px);
    if (hf >= PI - 1e-4 || abs(ang) <= hf) {
      d = abs(lr - r) - w;
    } else {
      vec2 er = vec2(cos(hf), sin(hf));
      vec2 qd = vec2(pr.x, abs(pr.y)) - r * er;
      float capE = ((pr.y > 0.0) == (sw > 0.0)) ? capB : capA;
      if (capE > 0.5) {
        d = length(qd) - w;
      } else {
        vec2 qq = vec2(abs(dot(qd, er)) - w, dot(qd, vec2(-er.y, er.x)));
        d = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0);
      }
    }
    len = abs(sw) * r;
    float c1 = cos(a1);
    float s1 = sin(a1);
    vec2 p1 = vec2(c1 * vP.x + s1 * vP.y, -s1 * vP.x + c1 * vP.y);
    float phi = atan(p1.y, p1.x) * sign(sw);
    if (phi < -0.5 * (2.0 * PI - abs(sw))) phi += 2.0 * PI;
    u = clamp(phi / max(abs(sw), 1e-6), 0.0, 1.0);
  } else if (kind < 2.5) {
    vec2 hb = vShape.xy;
    float cr = min(vShape.z, min(hb.x, hb.y));
    float ow = vShape.w;
    d = sdBox(vP, hb - cr) - cr;
    w = min(hb.x, hb.y);
    aa = (abs(vP.x) - hb.x > abs(vP.y) - hb.y) ? pxX : pxY;
    along = pxX;
    if (ow > 0.0) {
      d = abs(d) - ow;
      w = ow;
    } else {
      thin = 1.0 + clamp(1.0 - max(hb.x, hb.y) / max(px, 1e-9), 0.0, 1.0);
    }
    float xa = mix(-hb.x - ow, hb.x + ow, t0);
    float xb = mix(-hb.x - ow, hb.x + ow, t1);
    if (t0 > 0.0) d = max(d, xa - vP.x);
    if (t1 < 1.0) d = max(d, vP.x - xb);
    len = 2.0 * hb.x;
    u = clamp((vP.x + hb.x) / max(len, 1e-6), 0.0, 1.0);
  } else {
    // a picture of text: its coverage, wiped from t0 to t1 across its width
    vec2 f = vP / vShape.xy * 0.5 + 0.5;
    vec2 uv = mix(vAux.xy, vAux.zw, vec2(f.x, 1.0 - f.y));
    float a = texture(uTex, uv).r;
    float edge = max(px / (2.0 * vShape.x), 1e-5);
    a *= clamp((f.x - t0) / edge + 0.5, 0.0, 1.0) * clamp((t1 - f.x) / edge + 0.5, 0.0, 1.0);
    o = vec4(vColor.rgb * a * uGain, vColor.a * a);
    return;
  }
  float amp = 1.0;
  // thinner than a pixel: drawn a pixel wide and that much dimmer, so a far stroke fades instead of
  // flickering
  float wmin = 0.6 * aa;
  if (w < wmin) {
    amp *= pow(w / wmin, thin);
    d -= wmin - w;
    w = wmin;
  }
  float k = max(0.75 * aa, soft);
  float cov = smoothstep(k, -k, d);
  if (soft > 0.0) amp *= w / (w + 0.75 * soft);
  if (cov <= 0.0) discard;
  if (vAux.x > 0.0) {
    float m = mod(u * len + vAux.z, vAux.x);
    float hd = 0.5 * vAux.x * vAux.y;
    // dashes too fine to see are drawn as their average
    float fine = clamp(along / (0.5 * vAux.x) - 0.5, 0.0, 1.0);
    cov *= mix(clamp(0.5 - (abs(m - hd) - hd) / max(max(0.75 * along, soft), 1e-6), 0.0, 1.0), vAux.y, fine);
  }
  if (vMisc.z > 0.0) amp *= 1.0 + vMisc.z * exp(-max((t1 - u) * len, 0.0) / (5.0 * w + 1e-6));
  if (vMisc.w > 0.0) {
    float f = clamp((u - t0) / max(t1 - t0, 1e-5), 0.0, 1.0);
    amp *= mix(1.0, f * f, vMisc.w);
  }
  o = vec4(vColor.rgb * (amp * cov * uGain), vColor.a * cov);
}`;

// ---- full-frame passes
export const FULL_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// The ground of the picture: the air's colour from the bottom of the frame to the top (three stops
// around a horizon), a glow of light somewhere in it, in linear light. When the camera is rolled the
// ground is turned with it about the frame's middle, so its horizon stays the world's.
export const BACK_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uBot;
uniform vec4 uHorizon; // y (-1 .. 1), softness above, softness below, -
uniform float uRoll; // the camera's roll (radians)
uniform vec4 uGlow; // x, y (-1 .. 1), radius x, radius y
uniform vec4 uGlowColor; // rgb, power
uniform float uAspect;
out vec4 o;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  // the frame's point as the camera would see it unrolled (x in half heights while it is turned)
  float cr = cos(uRoll);
  float sr = sin(uRoll);
  vec2 q = vec2(p.x * uAspect, p.y);
  p = vec2((cr * q.x - sr * q.y) / uAspect, sr * q.x + cr * q.y);
  float y = p.y - uHorizon.x;
  vec3 c = y > 0.0 ? mix(uMid, uTop, 1.0 - exp(-y / max(uHorizon.y, 1e-4))) : mix(uMid, uBot, 1.0 - exp(y / max(uHorizon.z, 1e-4)));
  vec2 g = (p - uGlow.xy) / max(uGlow.zw, vec2(1e-4));
  g.x *= uAspect;
  float gl = exp(-pow(dot(g, g), 0.5 * uGlowColor.a));
  c += uGlowColor.rgb * gl;
  o = vec4(c, 1.0);
}`;

export const COPY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uK;
out vec4 o;
void main() {
  o = vec4(texture(uTex, vUv).rgb * uK, 1.0);
}`;

// Bloom: the picture halved again and again (13 taps), then widened back up level by level (a 3 x 3 tent).
export const DOWN_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel; // of the source
out vec4 o;
void main() {
  vec2 t = uTexel;
  vec3 a = texture(uTex, vUv + t * vec2(-2.0, 2.0)).rgb;
  vec3 b = texture(uTex, vUv + t * vec2(0.0, 2.0)).rgb;
  vec3 c = texture(uTex, vUv + t * vec2(2.0, 2.0)).rgb;
  vec3 d = texture(uTex, vUv + t * vec2(-2.0, 0.0)).rgb;
  vec3 e = texture(uTex, vUv).rgb;
  vec3 f = texture(uTex, vUv + t * vec2(2.0, 0.0)).rgb;
  vec3 g = texture(uTex, vUv + t * vec2(-2.0, -2.0)).rgb;
  vec3 h = texture(uTex, vUv + t * vec2(0.0, -2.0)).rgb;
  vec3 i = texture(uTex, vUv + t * vec2(2.0, -2.0)).rgb;
  vec3 j = texture(uTex, vUv + t * vec2(-1.0, 1.0)).rgb;
  vec3 k = texture(uTex, vUv + t * vec2(1.0, 1.0)).rgb;
  vec3 l = texture(uTex, vUv + t * vec2(-1.0, -1.0)).rgb;
  vec3 m = texture(uTex, vUv + t * vec2(1.0, -1.0)).rgb;
  o = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
}`;

export const UP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex; // the smaller level, already widened
uniform sampler2D uBase; // this level
uniform vec2 uTexel; // of the smaller level
uniform float uSpread;
out vec4 o;
void main() {
  vec2 t = uTexel;
  vec3 s = texture(uTex, vUv).rgb * 4.0;
  s += (texture(uTex, vUv + t * vec2(1.0, 0.0)).rgb + texture(uTex, vUv + t * vec2(-1.0, 0.0)).rgb + texture(uTex, vUv + t * vec2(0.0, 1.0)).rgb + texture(uTex, vUv + t * vec2(0.0, -1.0)).rgb) * 2.0;
  s += texture(uTex, vUv + t * vec2(1.0, 1.0)).rgb + texture(uTex, vUv + t * vec2(-1.0, 1.0)).rgb + texture(uTex, vUv + t * vec2(1.0, -1.0)).rgb + texture(uTex, vUv + t * vec2(-1.0, -1.0)).rgb;
  o = vec4(texture(uBase, vUv).rgb + s * (uSpread / 16.0), 1.0);
}`;

// The lens and the print: the picture with its bloom (a near halo and a wide veil), exposed, toned on
// a soft shoulder, vignetted, grained, and written out as display values.
export const FINAL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uBloom; // the near halo
uniform sampler2D uVeil; // the wide veil
uniform vec4 uLens; // bloom, veil, exposure, vignette
uniform vec4 uFilm; // grain, grain seed x, grain seed y, fade to black (0 .. 1)
uniform vec3 uTint; // the print's colour balance
uniform vec2 uSize; // pixels
out vec4 o;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 toDisplay(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec3 c = texture(uTex, vUv).rgb;
  c += texture(uBloom, vUv).rgb * uLens.x + texture(uVeil, vUv).rgb * uLens.y;
  c *= uLens.z * uTint;
  // the shoulder: true up to the knee, then each channel rolls off toward 1, so a stroke keeps its
  // colour and only the core of a very bright one goes white
  const float KNEE = 0.55;
  c = mix(c, KNEE + (1.0 - KNEE) * (1.0 - exp(-(c - KNEE) / (1.0 - KNEE))), step(KNEE, c));
  vec2 q = vUv * 2.0 - 1.0;
  q.x *= uSize.x / uSize.y * 0.5625;
  c *= 1.0 - uLens.w * smoothstep(0.35, 1.45, length(q));
  c *= 1.0 - uFilm.w;
  c = toDisplay(c);
  // grain: finer than a pixel at 4K, stronger in the dark middle tones; the same at every size
  vec2 gp = floor(vUv * vec2(1920.0, 1080.0) * 1.5) + uFilm.yz * 977.0;
  float g = hash(gp) + hash(gp + 17.13) - 1.0;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c += g * uFilm.x * (0.35 + 0.65 * smoothstep(0.0, 0.25, lum) * (1.0 - 0.6 * lum));
  // a last half step of noise against banding in the dark gradients
  c += (hash(gl_FragCoord.xy + uFilm.yz * 31.7) - 0.5) / 255.0;
  o = vec4(c, 1.0);
}`;
