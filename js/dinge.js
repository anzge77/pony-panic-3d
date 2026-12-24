// =====================================================
//  Die Gegenstände zum Einsammeln, als kleine 3D-Modelle
//  (jeder ist ungefähr 1 Einheit gross)
// =====================================================
const Dinge = (() => {
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const materials = new Map();
  const mat = (color, glow = 0.18) => {
    if (!materials.has(color)) {
      materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: glow }));
    }
    return materials.get(color);
  };

  function mesh(parent, geo, color, pos, scale, rot) {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(...pos);
    if (scale) m.scale.set(...scale);
    if (rot) m.rotation.set(...rot);
    parent.add(m);
    return m;
  }
  const ball = (p, color, pos, scale, rot) => mesh(p, sphere, color, pos, scale, rot);

  const carrotBody = new THREE.ConeGeometry(0.21, 0.72, 18);
  const leaf = new THREE.ConeGeometry(0.07, 0.34, 8);
  const horn = new THREE.ConeGeometry(0.07, 0.36, 12);
  const ear = new THREE.ConeGeometry(0.09, 0.22, 10);
  const stalk = new THREE.CylinderGeometry(0.025, 0.03, 0.2, 8);

  // Weicher Lichtschein hinter jedem Gegenstand, damit man ihn gut sieht
  const glows = new Map();
  function glow(parent, color, size) {
    if (!glows.has(color)) {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      const grad = g.createRadialGradient(32, 32, 6, 32, 32, 32);
      grad.addColorStop(0, `rgba(${color},0.95)`);
      grad.addColorStop(0.55, `rgba(${color},0.55)`);
      grad.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      glows.set(color, new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
    }
    const s = new THREE.Sprite(glows.get(color));
    s.scale.setScalar(size);
    s.position.z = -0.35;
    parent.add(s);
  }

  const build = {
    karotte(g) {
      glow(g, "255,255,255", 1.5);
      const c = new THREE.Group();
      c.rotation.z = -0.6;
      g.add(c);
      mesh(c, carrotBody, 0xff8a1f, [0, -0.08, 0], null, [Math.PI, 0, 0]);
      ball(c, 0xff8a1f, [0, 0.27, 0], [0.21, 0.09, 0.21]);
      for (const [x, r] of [[-0.1, 0.55], [0, 0], [0.1, -0.55]]) mesh(c, leaf, 0x3fae3a, [x, 0.47, 0], null, [0, 0, r]);
    },
    apfel(g) {
      glow(g, "255,255,255", 1.5);
      ball(g, 0xe5283f, [-0.11, -0.04, 0], [0.3, 0.36, 0.32]);
      ball(g, 0xe5283f, [0.11, -0.04, 0], [0.3, 0.36, 0.32]);
      mesh(g, stalk, 0x6b4128, [0.02, 0.37, 0], null, [0, 0, -0.25]);
      ball(g, 0x4cb944, [0.17, 0.39, 0], [0.15, 0.06, 0.08], [0, 0, 0.5]);
      ball(g, 0xff9aa6, [-0.2, 0.1, 0.28], [0.07, 0.1, 0.04]);
    },
    pferdeapfel(g) {
      glow(g, "190,215,90", 1.5);
      const brown = 0x7a5230;
      for (const [x, y, r] of [[-0.21, -0.2, 0.25], [0.21, -0.2, 0.25], [0, -0.24, 0.27], [-0.11, 0.08, 0.23], [0.13, 0.07, 0.22], [0.01, 0.3, 0.17]]) {
        ball(g, brown, [x, y, 0], [r, r * 0.9, r]);
      }
      for (const s of [-1, 1]) {
        ball(g, 0xffffff, [s * 0.13, -0.08, 0.27], [0.09, 0.1, 0.05]);
        ball(g, 0x1a1010, [s * 0.12, -0.09, 0.32], [0.045, 0.055, 0.025]);
      }
    },
    einhorn(g) {
      glow(g, "255,225,80", 2.1);
      const white = 0xffffff;
      ball(g, white, [0, 0, 0], [0.33, 0.32, 0.3]);
      ball(g, 0xffc9d8, [0, -0.19, 0.22], [0.22, 0.16, 0.18]);
      for (const s of [-1, 1]) {
        mesh(g, ear, white, [s * 0.22, 0.32, 0], null, [0, 0, -s * 0.4]);
        ball(g, 0x2b1b3a, [s * 0.14, 0.03, 0.28], [0.06, 0.08, 0.03]);
        ball(g, white, [s * 0.155, 0.065, 0.315], [0.02, 0.02, 0.01]);
        ball(g, 0x6a3050, [s * 0.07, -0.18, 0.39], [0.025, 0.035, 0.015]);
      }
      mesh(g, horn, 0xffc933, [0, 0.45, 0.1], null, [0.25, 0, 0]);
      [[-0.14, 0.26, 0xff6fb5], [-0.29, 0.13, 0xb987ff], [-0.34, -0.06, 0x55c8ff], [-0.29, -0.24, 0x7ee05a]]
        .forEach(([x, y, color]) => ball(g, color, [x, y, -0.06], [0.14, 0.14, 0.12]));
    },
  };

  function create(type) {
    const g = new THREE.Group();
    build[type](g);
    return g;
  }

  return { create };
})();
