import * as THREE from "./vendor/three.module.min.js";
import { LAYER_COLORS, SHELL_SCALES, journeyState, pausedAt } from "./scroll-state.mjs?v=20261213b";
import { CUT } from "./nodes.mjs?v=20261213b";

const FLOOR_Y = -1.05;

/* ---------- Geometry: a round brilliant cut built from rings ---------- */

function ring({ count, r: radius, y, offset = 0 }) {
  return Array.from({ length: count }, (_, i) => {
    const a = offset + (i / count) * Math.PI * 2;
    return { a, p: [Math.cos(a) * radius, y, Math.sin(a) * radius] };
  });
}

/** Zip two rings of possibly different counts into flat triangles. */
function zip(upper, lower, out) {
  const norm = a => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const A = upper.map(v => ({ ...v, a: norm(v.a) })).sort((x, y) => x.a - y.a);
  const B = lower.map(v => ({ ...v, a: norm(v.a) })).sort((x, y) => x.a - y.a);
  let i = 0;
  let j = 0;
  const tri = (p, q, r) => out.push(...p, ...q, ...r);
  while (i < A.length || j < B.length) {
    const a0 = A[i % A.length];
    const a1 = A[(i + 1) % A.length];
    const b0 = B[j % B.length];
    const b1 = B[(j + 1) % B.length];
    const nextA = (i + 1 < A.length ? A[i + 1].a : A[0].a + Math.PI * 2);
    const nextB = (j + 1 < B.length ? B[j + 1].a : B[0].a + Math.PI * 2);
    if ((i < A.length && nextA <= nextB) || j >= B.length) {
      tri(a0.p, b0.p, a1.p);
      i += 1;
    } else {
      tri(a0.p, b0.p, b1.p);
      j += 1;
    }
  }
}

function fan(center, ringPts, out, upward) {
  const sorted = [...ringPts].sort((x, y) => x.a - y.a);
  sorted.forEach((v, i) => {
    const w = sorted[(i + 1) % sorted.length];
    if (upward) out.push(...center, ...w.p, ...v.p);
    else out.push(...center, ...v.p, ...w.p);
  });
}

function brilliantGeometry() {
  // The rings are shared with nodes.mjs so node anchors sit on real corners.
  const table = ring(CUT.table);
  const star = ring(CUT.star);
  const bezel = ring(CUT.bezel);
  const girdleTop = ring(CUT.girdleTop);
  const girdleBottom = ring(CUT.girdleBottom);
  const lowerGirdle = ring(CUT.lowerGirdle);
  const pavilion = ring(CUT.pavilion);
  const v = [];
  fan(CUT.top, table, v, true);
  zip(table, star, v);
  zip(star, bezel, v);
  zip(bezel, girdleTop, v);
  zip(girdleTop, girdleBottom, v);
  zip(girdleBottom, lowerGirdle, v);
  zip(lowerGirdle, pavilion, v);
  fan(CUT.culet, pavilion, v, false);
  // Wind every triangle counter-clockwise from outside so front/back culling is reliable.
  for (let t = 0; t < v.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = v.slice(t, t + 9);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const wx = cx - ax, wy = cy - ay, wz = cz - az;
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nx * (ax + bx + cx) + ny * (ay + by + cy) + nz * (az + bz + cz) < 0) {
      v.splice(t + 3, 6, cx, cy, cz, bx, by, bz);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  geometry.computeVertexNormals(); // non-indexed -> flat facet normals
  return geometry;
}

/* ---------- Procedural studio environment (no external images) ---------- */

function studioEnvironment() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#c9d0d2");
  sky.addColorStop(0.42, "#f6f7f6");
  sky.addColorStop(0.55, "#e2e5e4");
  sky.addColorStop(1, "#5c6266");
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  g.filter = "blur(5px)";
  // Black flags give a brilliant cut its contrast.
  g.fillStyle = "#15191c";
  [[60, 120, 120, 260], [330, 60, 70, 300], [560, 150, 150, 200], [820, 90, 90, 280], [0, 420, 1024, 92]]
    .forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
  // Soft boxes.
  g.fillStyle = "#ffffff";
  [[200, 90, 110, 170], [430, 40, 110, 110], [730, 120, 80, 200], [930, 60, 70, 140], [460, 250, 70, 70]]
    .forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
  // Faint colour from the room for a touch of fire.
  g.globalAlpha = 0.55;
  [["#7fb7c9", 120, 300, 90, 80], ["#f1c27d", 650, 330, 90, 60], ["#b7a3e6", 880, 300, 80, 70]]
    .forEach(([col, x, y, w, h]) => { g.fillStyle = col; g.fillRect(x, y, w, h); });
  g.globalAlpha = 1;
  g.filter = "none";
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function radialTexture(stops, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, col]) => grad.addColorStop(at, col));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function causticTexture() {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.translate(size / 2, size / 2);
  g.globalCompositeOperation = "lighter";
  const hues = ["255,255,255", "255,236,200", "200,235,255", "255,210,235"];
  for (let i = 0; i < 46; i += 1) {
    const a = (i / 46) * Math.PI * 2 + Math.sin(i * 7.3) * 0.08;
    const len = size * (0.22 + 0.22 * Math.abs(Math.sin(i * 3.1)));
    const grad = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
    const hue = hues[i % hues.length];
    grad.addColorStop(0, `rgba(${hue},0.55)`);
    grad.addColorStop(1, `rgba(${hue},0)`);
    g.strokeStyle = grad;
    g.lineWidth = 2 + (i % 4) * 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    g.stroke();
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, size * 0.18);
  core.addColorStop(0, "rgba(255,255,255,0.9)");
  core.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = core;
  g.fillRect(-size / 2, -size / 2, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- Diamond material: faceted reflection + dispersive refraction ---------- */

const vertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vObjNormal;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vObjNormal = normal;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragmentShader = /* glsl */ `
  uniform mat4 modelMatrix;
  uniform sampler2D uEnv;
  uniform vec3 uTint;
  uniform float uTintAmount;
  uniform float uGlow;
  uniform float uOpacity;
  uniform float uBody;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vObjNormal;

  vec3 env(vec3 d) {
    d = normalize(d);
    vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    return texture2D(uEnv, uv).rgb;
  }
  vec3 hash3(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  // World <-> object rotation (uniform scale, so transpose is the inverse).
  vec3 toObj(vec3 d) { return normalize(transpose(mat3(modelMatrix)) * d); }
  vec3 toWorld(vec3 d) { return normalize(mat3(modelMatrix) * d); }
  vec3 pavilionNormal(vec3 d, float offset, float count) {
    float sector = 6.2831853 / count;
    float a = (floor(atan(d.z, d.x) / sector + offset) + 0.5 - offset) * sector;
    return normalize(vec3(cos(a) * 0.87, -0.75, sin(a) * 0.87));
  }
  vec3 trace(vec3 V, vec3 N, float ior, vec3 h) {
    vec3 t = toObj(refract(V, N, 1.0 / ior));
    vec3 n1 = pavilionNormal(t, 0.0, 16.0);
    if (dot(t, n1) > 0.0) t = reflect(t, n1);
    vec3 n2 = pavilionNormal(t, 0.5, 32.0);
    if (dot(t, n2) > 0.0) t = reflect(t, n2);
    // A small per-facet scatter keeps neighbouring facets from matching.
    t = normalize(t + h * 0.35);
    vec3 col = env(toWorld(t));
    // Rays still heading down leak out of the pavilion and read darker.
    return col * mix(0.35, 1.0, smoothstep(-0.2, 0.25, t.y));
  }
  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vWorldPos - cameraPosition);
    if (!gl_FrontFacing) N = -N;
    float cosi = clamp(dot(-V, N), 0.0, 1.0);
    float F = 0.17 + 0.83 * pow(1.0 - cosi, 5.0);
    vec3 R = reflect(V, N);
    vec3 refl = env(R);

    // Light path inside a brilliant: refract in, bounce off two pavilion
    // facets, leave through the crown. Separate IOR per channel = fire.
    vec3 h = hash3(floor(vObjNormal * 31.0 + 0.5) + 7.0) - 0.5;
    vec3 inner = vec3(
      trace(V, N, 2.34, h).r,
      trace(V, N, 2.42, h).g,
      trace(V, N, 2.51, h).b);
    inner = pow(inner, vec3(1.45)) * 1.2;

    vec3 tinted = mix(inner, inner * uTint * 1.85 + uTint * 0.1, uTintAmount);
    vec3 col = mix(tinted, refl, F);
    float glint = pow(max(dot(R, normalize(vec3(0.45, 0.8, 0.55))), 0.0), 240.0)
                + pow(max(dot(R, normalize(vec3(-0.55, 0.7, 0.35))), 0.0), 320.0)
                + pow(max(dot(R, normalize(vec3(0.1, 0.35, 0.95))), 0.0), 400.0);
    col += glint * 1.8;
    col += uTint * uGlow;
    float alpha = uOpacity * mix(uBody, 1.0, F);
    gl_FragColor = vec4(min(col, vec3(1.0)), alpha);
  }
`;

/* ---------- Interior: the view from inside a cut stone ---------- */

/** Jittered geodesic sphere; each face split at its centroid so facets meet in starbursts. */
function interiorGeometry() {
  const base = new THREE.IcosahedronGeometry(1, 3); // non-indexed
  const p = base.attributes.position;
  const key = v => `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
  const jitter = new Map();
  const rand = seed => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const moved = v => {
    const k = key(v);
    if (!jitter.has(k)) {
      const n = jitter.size + 1;
      const offset = new THREE.Vector3(rand(n) - 0.5, rand(n + 0.37) - 0.5, rand(n + 0.71) - 0.5).multiplyScalar(0.12);
      jitter.set(k, v.clone().add(offset).normalize());
    }
    return jitter.get(k);
  };
  const positions = [];
  const bary = [];
  const facet = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let id = 0;
  for (let t = 0; t < p.count; t += 3) {
    const A = moved(a.fromBufferAttribute(p, t));
    const B = moved(b.fromBufferAttribute(p, t + 1));
    const C = moved(c.fromBufferAttribute(p, t + 2));
    const M = A.clone().add(B).add(C).multiplyScalar(1 / 3).normalize().multiplyScalar(0.97);
    for (const [u, v] of [[A, B], [B, C], [C, A]]) {
      // Inward-facing winding: the camera sits inside this sphere.
      positions.push(u.x, u.y, u.z, M.x, M.y, M.z, v.x, v.y, v.z);
      bary.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
      const r = rand(id += 1);
      facet.push(r, r, r);
    }
  }
  base.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("bary", new THREE.Float32BufferAttribute(bary, 3));
  geometry.setAttribute("facet", new THREE.Float32BufferAttribute(facet, 1));
  geometry.computeVertexNormals();
  return geometry;
}

const interiorVertex = /* glsl */ `
  attribute vec3 bary;
  attribute float facet;
  varying vec3 vBary;
  varying float vFacet;
  varying vec3 vDir;
  varying vec3 vNormal;
  void main() {
    vBary = bary;
    vFacet = facet;
    vDir = normalize(mat3(modelMatrix) * position);
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

const interiorFragment = /* glsl */ `
  uniform sampler2D uEnv;
  uniform float uOpacity;
  varying vec3 vBary;
  varying float vFacet;
  varying vec3 vDir;
  varying vec3 vNormal;
  vec3 env(vec3 d) {
    d = normalize(d);
    vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    return texture2D(uEnv, uv).rgb;
  }
  vec3 spectrum(float x) {
    return clamp(abs(fract(x + vec3(0.0, 0.66, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
  }
  void main() {
    // Each facet mirrors a different part of the room, with a soft gradient across it.
    vec3 n = normalize(vNormal + (vec3(fract(vFacet * 13.7), fract(vFacet * 7.3), fract(vFacet * 3.1)) - 0.5) * 1.4);
    vec3 col = env(reflect(vDir, n));
    float lum = dot(col, vec3(0.333));
    // Silvery, slightly green-grey tones like the reference.
    col = mix(vec3(lum), col, 0.25) * vec3(0.95, 1.0, 0.97);
    col = mix(col, vec3(0.92), 0.35 * step(0.55, fract(vFacet * 5.9)));
    col = 0.3 + 0.7 * col; // mostly bright silver; deep greys only, no flat blacks
    col *= mix(0.78, 1.12, smoothstep(0.0, 1.0, vBary.y)); // light pools toward the starburst

    // Thin bright facet edges.
    float e = min(min(vBary.x, vBary.y), vBary.z);
    float w = fwidth(e);
    col = mix(col, vec3(1.0), (1.0 - smoothstep(0.0, w * 0.9, e)) * 0.7);
    col *= 1.0 - (smoothstep(w * 0.9, w * 1.6, e) - smoothstep(w * 1.6, w * 3.0, e)) * 0.18;

    // Starbursts where facets meet.
    float star = pow(max(max(vBary.x, vBary.z), vBary.y * 0.9), 40.0);
    col += star * 0.8;

    // Occasional rainbow fire streaks.
    if (fract(vFacet * 3.7) > 0.72) {
      float band = smoothstep(0.02, 0.07, vBary.x) * (1.0 - smoothstep(0.07, 0.16, vBary.x));
      col += spectrum(vBary.z * 1.6 + vFacet) * band * 0.4;
    }
    gl_FragColor = vec4(min(col, vec3(1.0)), uOpacity);
  }
`;

const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * @param mount        element that receives the canvas
 * @param onFailure    called if the GPU context is lost
 * @param overlay      element for the clickable node dots (HTML, so they stay crisp and focusable)
 * @param onNodeClick  (layerIndex, nodeIndex) => void
 * @param onInspect    called when the visitor starts dragging the stone
 */
export function createScene(mount, onFailure, { overlay = null, onNodeClick = () => {}, onInspect = null } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
  } catch (error) {
    renderer?.dispose();
    throw error;
  }

  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "A diamond with eight colored layers. Scrolling moves inside to the core, then back out one layer at a time.");
  canvas.style.cssText = "display:block;width:100%;height:100%;";
  mount.append(canvas);

  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 60);
  const envMap = studioEnvironment();

  const stone = new THREE.Group();
  world.add(stone);
  const geometry = brilliantGeometry();
  const shells = SHELL_SCALES.map((scale, j) => {
    const color = new THREE.Color(LAYER_COLORS[j]);
    const make = side => {
      const material = new THREE.ShaderMaterial({
        vertexShader, fragmentShader, side,
        transparent: true, depthWrite: false,
        uniforms: {
          uEnv: { value: envMap },
          uTint: { value: color },
          uTintAmount: { value: 0 },
          uGlow: { value: 0 },
          uOpacity: { value: 1 },
          uBody: { value: 0.9 },
        },
      });
      return new THREE.Mesh(geometry, material);
    };
    const back = make(THREE.BackSide);
    const front = make(THREE.FrontSide);
    // Painter's order for nested convex shells: back faces outer->inner, then fronts inner->outer.
    back.renderOrder = 10 + (SHELL_SCALES.length - 1 - j);
    front.renderOrder = 100 + j;
    const holder = new THREE.Group();
    holder.scale.setScalar(scale);
    holder.rotation.y = j * 0.21; // offset facets between layers so sparkle doesn't line up
    holder.add(back, front);
    stone.add(holder);
    return { holder, back, front };
  });

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture([[0, "rgba(255,255,255,0.9)"], [0.35, "rgba(255,255,255,0.28)"], [1, "rgba(255,255,255,0)"]]),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.renderOrder = 60;
  stone.add(glow);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: radialTexture([[0, "rgba(18,22,24,0.62)"], [0.3, "rgba(18,22,24,0.34)"], [0.65, "rgba(18,22,24,0.1)"], [1, "rgba(18,22,24,0)"]]),
      transparent: true, depthWrite: false,
    }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  world.add(shadow);
  const caustic = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: causticTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  caustic.rotation.x = -Math.PI / 2;
  caustic.renderOrder = 2;
  world.add(caustic);

  const interior = new THREE.Mesh(interiorGeometry(), new THREE.ShaderMaterial({
    vertexShader: interiorVertex, fragmentShader: interiorFragment,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false,
    uniforms: { uEnv: { value: envMap }, uOpacity: { value: 0 } },
  }));
  interior.renderOrder = -10; // drawn first, behind every shell
  interior.frustumCulled = false;
  world.add(interior);

  // Resting pose, like a loose stone lying on its side.
  const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, 0.5, -0.98, "YXZ"));
  const restPos = new THREE.Vector3();
  {
    const probe = new THREE.Vector3();
    let minY = Infinity;
    const pos = geometry.attributes.position;
    for (let k = 0; k < pos.count; k += 1) {
      probe.fromBufferAttribute(pos, k).applyQuaternion(restQuat);
      minY = Math.min(minY, probe.y);
    }
    restPos.set(0.08, FLOOR_Y - minY, 0);
  }

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = event => {
    pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (event.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });

  let disposed = false;
  let progress = 0;
  let layout = { offset: 0, raise: 0 };
  let intro = null; // { start, onImpact, impacted, resolve }

  const tmpQ = new THREE.Quaternion();
  const uprightQ = new THREE.Quaternion();
  const pointerQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const target = new THREE.Vector3();
  const dir = new THREE.Vector3();

  // Opening: a beat of white, a slow tumbling fall, a hard landing with two
  // small bounces, then the stone sits alone before the page fades in.
  const INTRO = { wait: 0.55, fall: 1.45, height: 5.6, settle: 1.0, pause: 1.5 };

  function introPose(now) {
    const t = (now - intro.start) / 1000 - INTRO.wait;
    let lift;
    let tumble = 0;
    let wobble = 0;
    if (t < 0) {
      lift = INTRO.height + 2; // above the frame
    } else if (t < INTRO.fall) {
      const k = t / INTRO.fall;
      lift = INTRO.height * (1 - k * k); // gravity: slow at first, fast at the end
      tumble = Math.pow(1 - k, 1.6);
    } else {
      if (!intro.impacted) {
        intro.impacted = true;
        intro.onImpact?.();
      }
      const b = t - INTRO.fall;
      // Bounce timing matches the second tick in diamond-landing.mp3 (~0.35 s).
      if (b < 0.34) lift = 0.2 * Math.sin((b / 0.34) * Math.PI);
      else if (b < 0.48) lift = 0.045 * Math.sin(((b - 0.34) / 0.14) * Math.PI);
      else lift = 0;
      wobble = b < INTRO.settle ? 0.09 * Math.exp(-b * 5) * Math.cos(b * 26) : 0;
      if (b > INTRO.settle + INTRO.pause) {
        intro.resolve();
        intro = null;
      }
    }
    euler.set(2.1 * tumble + wobble, -4.4 * tumble - 1.6 * wobble, 1.2 * tumble + 0.5 * wobble);
    tmpQ.setFromEuler(euler).multiply(restQuat);
    return { lift, quat: tmpQ };
  }

  /* ---------- Nodes ---------- */

  // nodeSets[j] = [{ anchor: Object3D in layer j, el: button, label }]
  let nodeSets = SHELL_SCALES.map(() => []);
  let guideSet = [];
  let guideLayer = -1;
  let guide = null; // [[name, point]] for the ?positions review map
  let selected = null; // { layer, index }
  let autoFace = false;
  let inspecting = false; // turned by drag; holds until main.js releases it
  let turn = 0;
  const drag = { active: false, x: 0, id: null };
  const proj = new THREE.Vector3();
  const rel = new THREE.Vector3();

  function clearNodes(list) {
    list.forEach(n => { n.anchor.removeFromParent(); n.el.remove(); });
  }

  function makeDot(j, point, label, className) {
    const anchor = new THREE.Object3D();
    anchor.position.set(point[0], point[1], point[2]).multiplyScalar(1.03);
    shells[j].holder.add(anchor);
    const el = document.createElement(className === "is-guide" ? "span" : "button");
    el.className = `node-dot ${className}`;
    el.style.setProperty("--layer", LAYER_COLORS[j]);
    el.innerHTML = `<i aria-hidden="true"></i><span class="node-dot-label"></span>`;
    el.querySelector(".node-dot-label").textContent = label;
    if (el.tagName === "BUTTON") {
      el.type = "button";
      el.tabIndex = -1; // the card lists the same nodes for keyboard and screen readers
      el.setAttribute("aria-hidden", "true");
    }
    el.hidden = true;
    overlay?.append(el);
    return { anchor, el, label };
  }

  function placeDots(list, s, width, height, layerIndex, visible) {
    const camDir = rel.copy(camera.position).sub(stone.position).normalize();
    list.forEach((n, i) => {
      if (!visible) { n.el.hidden = true; return; }
      n.anchor.getWorldPosition(proj);
      const facing = proj.clone().sub(stone.position).normalize().dot(camDir);
      proj.project(camera);
      if (proj.z > 1) { n.el.hidden = true; return; }
      n.el.hidden = false;
      n.el.style.transform = `translate(${((proj.x + 1) / 2) * width}px, ${((1 - proj.y) / 2) * height}px)`;
      n.el.style.opacity = (visible * (facing > -0.05 ? 1 : 0.35)).toFixed(3);
      n.el.classList.toggle("is-back", facing <= -0.05);
      n.el.classList.toggle("is-active", !!selected && selected.layer === layerIndex && selected.index === i);
    });
  }

  function faceSelected() {
    if (!selected || !autoFace || drag.active) return;
    const n = nodeSets[selected.layer]?.[selected.index];
    if (!n) return;
    n.anchor.getWorldPosition(proj).sub(stone.position);
    rel.copy(camera.position).sub(stone.position);
    if (Math.hypot(proj.x, proj.z) < 0.15 * Math.hypot(proj.x, proj.y, proj.z)) return; // top/bottom point
    const error = wrapAngle(Math.atan2(proj.x, proj.z) - Math.atan2(rel.x, rel.z));
    turn -= error * 0.08;
  }

  const onDown = event => {
    if (event.pointerType === "touch" || event.button !== 0 || pausedAt(progress) < 0.5 || intro) return;
    drag.active = true;
    drag.x = event.clientX;
    drag.id = event.pointerId;
    autoFace = false;
    inspecting = true;
    onInspect?.();
    mount.setPointerCapture?.(event.pointerId);
    mount.classList.add("is-dragging");
  };
  const onMove = event => {
    if (!drag.active || event.pointerId !== drag.id) return;
    turn += (event.clientX - drag.x) * 0.008;
    drag.x = event.clientX;
  };
  const onUp = () => {
    drag.active = false;
    mount.classList.remove("is-dragging");
  };
  mount.addEventListener("pointerdown", onDown);
  mount.addEventListener("pointermove", onMove);
  mount.addEventListener("pointerup", onUp);
  mount.addEventListener("pointercancel", onUp);

  function frame(now) {
    if (disposed) return;
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== width || size.y !== height) renderer.setSize(width, height, false);
    camera.aspect = width / height;

    const s = journeyState(progress);
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    // Paused on a layer: turn to the chosen node, or hold where a drag left it.
    // Otherwise ease back, so the same scroll position always shows the same view.
    const paused = pausedAt(progress);
    if (drag.active) { /* the drag sets the turn */ }
    else if (paused >= 0.5 && selected && autoFace) faceSelected();
    else if (paused < 0.5 || !inspecting) turn += wrapAngle(-turn) * 0.06;

    // Stone pose: rest on the floor -> upright and centred for the dive.
    uprightQ.setFromEuler(euler.set(0.42, s.spin + turn * s.upright, 0.05, "YXZ"));
    const quat = intro ? null : tmpQ.copy(restQuat).slerp(uprightQ, s.upright);
    let lift = 0;
    if (intro) {
      const p = introPose(now);
      lift = p.lift;
      stone.quaternion.copy(p.quat);
    } else {
      stone.quaternion.copy(quat);
    }
    pointerQ.setFromEuler(euler.set(pointer.y * 0.16, pointer.x * 0.32, 0, "YXZ"));
    stone.quaternion.premultiply(pointerQ);
    stone.position.copy(restPos).multiplyScalar(1 - s.upright);
    stone.position.y += lift;

    // Floor shadow and caustic fade as the stone rises or lifts off.
    const air = Math.min(1, lift / 3);
    shadow.position.set(restPos.x - 0.55, FLOOR_Y, -0.35);
    shadow.scale.set(3.4 + air * 2, 2.3 + air * 1.4, 1);
    shadow.material.opacity = s.floor * (1 - air); // sharpens as the falling stone nears the floor
    caustic.position.set(restPos.x + 0.75, FLOOR_Y + 0.001, 0.55);
    caustic.scale.setScalar(2.2);
    caustic.material.opacity = s.floor * (1 - air) * 0.1;

    // Shells: visibility, colour highlight and body opacity.
    let glowAmount = 0;
    let glowScale = 1;
    let glowColor = null;
    shells.forEach((shell, j) => {
      const vis = s.visibility[j];
      const hi = s.highlight[j];
      shell.holder.visible = vis > 0.002;
      // Hero: one solid clear stone. Inside: glassier layers so the growth rings show through.
      const body = j === 0 ? 0.9 : 0.95 - 0.62 * s.innerReveal + 0.2 * hi;
      for (const mesh of [shell.back, shell.front]) {
        const u = mesh.material.uniforms;
        u.uOpacity.value = vis;
        u.uTintAmount.value = 0.28 * s.innerReveal * (1 - hi) + 0.8 * hi;
        u.uGlow.value = 0.1 * hi;
        u.uBody.value = Math.min(0.97, body);
      }
      if (hi * vis > glowAmount) {
        glowAmount = hi * vis;
        glowScale = SHELL_SCALES[j] * 3.4;
        glowColor = shell.front.material.uniforms.uTint.value;
      }
    });
    glow.visible = glowAmount > 0.01;
    if (glowColor) glow.material.color.copy(glowColor);
    glow.material.opacity = glowAmount * (s.outro > 0.5 ? 0.25 : 0.5);
    glow.scale.setScalar(glowScale);

    // Camera: orbit distance from scroll, looking at the stone.
    target.set(0, -0.72, 0).multiplyScalar(1 - s.upright).add(stone.position.clone().multiplyScalar(s.upright));
    target.y -= 0.6 * s.outro; // leave room for the closing text below the stone
    dir.set(0, 0.3, 1).normalize();
    // Portrait screens: step back so the stone fits the narrow width.
    const zoom = Math.pow(Math.max(1, 0.9 / camera.aspect), 0.85);
    camera.position.copy(target).addScaledVector(dir, s.distance * zoom);
    camera.lookAt(target);
    camera.fov = 32 + 18 * s.upright * (1 - 0.5 * s.outro);
    camera.filmOffset = layout.offset * Math.min(1, s.f) * (1 - s.outro);
    // Phones: lift the stone above the bottom text card.
    const raise = (layout.raise || 0) * Math.min(1, s.f) * (1 - s.outro);
    if (raise > 0.001) camera.setViewOffset(width, height, 0, raise * height, width, height);
    else camera.clearViewOffset();
    camera.near = Math.max(0.005, s.distance * 0.02);
    camera.updateProjectionMatrix();

    // Interior facets surround the camera and turn with the stone.
    interior.visible = s.interior > 0.002;
    interior.material.uniforms.uOpacity.value = s.interior;
    interior.position.copy(camera.position);
    interior.quaternion.copy(stone.quaternion);
    interior.scale.setScalar(Math.max(0.5, camera.near * 40));

    renderer.render(world, camera);

    // Node dots for the layer the camera is paused on.
    const focusLayer = s.focus;
    const show = intro ? 0 : paused * (focusLayer >= 0 ? 1 : 0);
    nodeSets.forEach((list, j) => placeDots(list, s, width, height, j, j === focusLayer ? show : 0));
    if (guide && focusLayer >= 0 && focusLayer !== guideLayer) {
      clearNodes(guideSet);
      guideSet = guide.map(([name, point]) => makeDot(focusLayer, point, name, "is-guide"));
      guideLayer = focusLayer;
      stone.updateMatrixWorld(true);
    }
    placeDots(guideSet, s, width, height, guideLayer, focusLayer === guideLayer ? show : 0);
    canvas.dataset.progress = s.f.toFixed(6);
    canvas.dataset.distance = s.distance.toFixed(6);
    canvas.dataset.focus = String(s.focus + 1);
  }

  const lost = event => {
    event.preventDefault();
    onFailure();
  };
  canvas.addEventListener("webglcontextlost", lost);

  // Compile everything now so shader failures fall back instead of a blank stage.
  let shaderFailed = false;
  renderer.debug.onShaderError = () => { shaderFailed = true; };
  renderer.setSize(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight), false);
  renderer.compile(world, camera);
  renderer.render(world, camera);
  if (shaderFailed) {
    window.removeEventListener("pointermove", onPointer);
    renderer.dispose();
    canvas.remove();
    throw new Error("Diamond shader failed to compile on this device.");
  }
  requestAnimationFrame(frame);

  return {
    setProgress(f) { progress = f; },
    /** layers[j] = [{ name, point: [x, y, z] }] in unit-stone coordinates. */
    setNodes(layers) {
      nodeSets.forEach(clearNodes);
      nodeSets = SHELL_SCALES.map((_, j) => (layers[j] || []).map((node, i) => {
        const dot = makeDot(j, node.point, node.name, "is-node");
        dot.el.addEventListener("click", () => onNodeClick(j, i));
        return dot;
      }));
    },
    /**
     * Highlight a node and (unless turn is false, e.g. reduced motion) turn the
     * stone until it faces the viewer. null clears the selection and any drag,
     * and the stone eases back to the angle for the current scroll position.
     */
    select(layer, index, { turn: rotate = true } = {}) {
      selected = layer === null ? null : { layer, index };
      autoFace = !!selected && rotate;
      inspecting = !!selected && !rotate;
    },
    /** Review aid: label every corner a position name can land on ([label, point] pairs). */
    showPositions(list) { guide = list; },
    setLayout(next) { layout = next; },
    playIntro(onImpact) {
      return new Promise(resolve => {
        intro = { start: performance.now(), onImpact, impacted: false, resolve };
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", lost);
      mount.removeEventListener("pointerdown", onDown);
      mount.removeEventListener("pointermove", onMove);
      mount.removeEventListener("pointerup", onUp);
      mount.removeEventListener("pointercancel", onUp);
      nodeSets.forEach(clearNodes);
      clearNodes(guideSet);
      world.traverse(object => {
        object.geometry?.dispose();
        object.material?.map?.dispose();
        object.material?.dispose();
      });
      envMap.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
