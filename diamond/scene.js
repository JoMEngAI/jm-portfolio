import * as THREE from "./vendor/three.module.min.js";

/** An original faceted cutaway built from vertices, with no imported models. */
function cutawayGeometry(radius) {
  // An open sector exposes the inner layers; each band has crisp flat normals.
  const profiles = [[0, 1.3], [0.72, 0.52], [1, 0.1], [0.85, -0.28], [0, -1.3]];
  const vertices = [];
  const facets = 8;
  const start = Math.PI * 0.38;
  const sweep = Math.PI * 1.24;
  for (let band = 0; band < profiles.length - 1; band += 1) {
    for (let face = 0; face < facets; face += 1) {
      const a = start + sweep * face / facets;
      const b = start + sweep * (face + 1) / facets;
      const point = ([r, y], theta) => [Math.sin(theta) * r * radius, y * radius, Math.cos(theta) * r * radius];
      const p = point(profiles[band], a);
      const q = point(profiles[band], b);
      const r = point(profiles[band + 1], a);
      const s = point(profiles[band + 1], b);
      vertices.push(...p, ...r, ...q, ...q, ...r, ...s);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createScene(mount, onFailure) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
  } catch (error) {
    renderer?.dispose();
    throw error;
  }

  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Four-layer engineering diamond. Its rotation follows your scroll position.");
  canvas.style.cssText = "display:block;width:100%;height:100%;";
  mount.append(canvas);
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  camera.position.set(0, 0.35, 7.7);
  camera.lookAt(0, 0, 0);
  world.add(new THREE.HemisphereLight(0xe9efff, 0x22252c, 3));
  const key = new THREE.DirectionalLight(0xffffff, 4);
  key.position.set(-3, 5, 5);
  world.add(key);
  const rim = new THREE.DirectionalLight(0xc5d6e7, 2);
  rim.position.set(4, 1, -3);
  world.add(rim);

  const model = new THREE.Group();
  model.rotation.z = -0.12;
  world.add(model);
  const colors = [0x3b82f6, 0x10b981, 0xb8c2cc, 0xd97745];
  const radii = [0.46, 0.72, 0.98, 1.24];
  const layers = radii.map((radius, index) => {
    const group = new THREE.Group();
    const geometry = cutawayGeometry(radius);
    const material = new THREE.MeshStandardMaterial({
      color: colors[index], metalness: 0.55, roughness: 0.54,
      flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 1,
    });
    group.add(new THREE.Mesh(geometry, material));
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry, 18),
      new THREE.LineBasicMaterial({ color: 0xc4ccd4, transparent: true, opacity: 0.58 }),
    );
    group.add(edges);
    // Small stagger makes the exposed cutaway edges legible, without artwork.
    group.position.x = index * 0.055 - 0.0825;
    model.add(group);
    return { group, material, edgeMaterial: edges.material };
  });

  let disposed = false;
  let lastState = null;
  function render(state) {
    if (disposed) return;
    lastState = state;
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    model.rotation.y = state.radians;
    layers.forEach((layer, index) => {
      const amount = state.reveal[index];
      layer.group.visible = amount > 0;
      layer.material.opacity = amount * (index === 0 ? 1 : 0.82);
      layer.edgeMaterial.opacity = amount * 0.58;
      layer.group.scale.setScalar(0.88 + 0.12 * amount);
    });
    renderer.render(world, camera);
    // Read-only observables for direct verification of the rendered state.
    canvas.dataset.angle = (model.rotation.y * 180 / Math.PI).toFixed(9);
    canvas.dataset.reveal = state.reveal.map(value => value.toFixed(9)).join(",");
  }
  const resize = new ResizeObserver(() => lastState && render(lastState));
  resize.observe(mount);
  const lost = event => {
    event.preventDefault();
    onFailure();
  };
  canvas.addEventListener("webglcontextlost", lost);
  return {
    render,
    dispose() {
      if (disposed) return;
      disposed = true;
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      world.traverse(object => {
        object.geometry?.dispose();
        if (object.material) object.material.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}
