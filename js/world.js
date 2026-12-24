// =====================================================
//  Die Spielwelt: Koppel, Stall, Zaun, Bäume, Blumen
// =====================================================
const World = (() => {
  // Zufall mit festem Startwert: die Welt sieht jedes Mal gleich aus
  let seed = 7;
  const rand = (a = 0, b = 1) => {
    seed = (seed * 16807) % 2147483647;
    return a + (seed / 2147483647) * (b - a);
  };

  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const dummy = new THREE.Object3D();

  // Viele gleiche Dinge in einem Zug zeichnen (schnell auf dem Handy)
  function instances(scene, geo, material, list, shadow = false) {
    const m = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((it, i) => {
      dummy.position.set(...it.pos);
      dummy.rotation.set(...(it.rot || [0, 0, 0]));
      dummy.scale.set(...(it.scale || [1, 1, 1]));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (it.color !== undefined) m.setColorAt(i, new THREE.Color(it.color));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // Punkt im Ring um die Mitte
  function ring(min, max) {
    const a = rand(0, Math.PI * 2), r = Math.sqrt(rand(min * min, max * max));
    return [Math.sin(a) * r, Math.cos(a) * r];
  }

  // Hinter diesem Bereich steht der Stall – dort keine Bäume
  const nearStable = (x, z) => z < -12 && Math.abs(x + 5) < 10;

  function sky(scene) {
    const geo = new THREE.SphereGeometry(90, 24, 16);
    const colors = [], top = new THREE.Color(0x4fb4ff), low = new THREE.Color(0xdff5ff);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const c = low.clone().lerp(top, Math.min(1, Math.max(0, p.getY(i) / 45)));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  }

  function ground(scene) {
    const geo = new THREE.PlaneGeometry(180, 180, 120, 120);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, colors = [];
    const a = new THREE.Color(0x78cf4e), b = new THREE.Color(0x9ade5c), sand = new THREE.Color(0xd9bd83);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      // weit hinten sanfte Hügel
      if (r > 18) p.setY(i, Math.max(0, r - 18) * 0.11 * (1 + Math.sin(x * 0.17) * Math.cos(z * 0.13)));
      const c = a.clone().lerp(b, 0.5 + 0.5 * Math.sin(x * 0.7) * Math.sin(z * 0.55));
      // Sandweg zum Stall
      const path = z < -2.5 && z > -18 ? Math.abs(x - (z + 2.5) * 0.3) : 9;
      if (path < 1.5) c.lerp(sand, Math.min(1, (1.5 - path) * 1.3));
      c.offsetHSL(0, 0, rand(-0.015, 0.015));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, lambert(0xffffff, { vertexColors: true }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  function fence(scene) {
    const posts = [], caps = [], rails = [];
    const R = 8.5, N = 30;
    const point = (i) => {
      const a = (i / N) * Math.PI * 2;
      return [Math.sin(a) * R, Math.cos(a) * R];
    };
    for (let i = 0; i < N; i++) {
      const [x, z] = point(i), [x2, z2] = point(i + 1);
      posts.push({ pos: [x, 0.55, z] });
      caps.push({ pos: [x, 1.12, z] });
      // Tor zum Stall offen lassen
      const mx = (x + x2) / 2, mz = (z + z2) / 2;
      if (mz < 0 && Math.abs(mx + 2.6) < 1.3) continue;
      const len = Math.hypot(x2 - x, z2 - z);
      const rot = [0, Math.atan2(x2 - x, z2 - z), 0];
      for (const y of [0.45, 0.85]) rails.push({ pos: [mx, y, mz], rot, scale: [1, 1, len] });
    }
    instances(scene, new THREE.CylinderGeometry(0.11, 0.13, 1.1, 8), lambert(0xb9824f), posts, true);
    instances(scene, new THREE.SphereGeometry(0.135, 8, 6), lambert(0xcf9a63), caps);
    instances(scene, new THREE.BoxGeometry(0.09, 0.13, 1), lambert(0xd8a56c), rails, true);
  }

  function stable(scene) {
    const g = new THREE.Group();
    g.position.set(-6, 0, -20);
    g.scale.setScalar(1.35);
    g.rotation.y = 0.28;
    scene.add(g);
    const add = (geo, color, pos, rot, scale) => {
      const m = new THREE.Mesh(geo, lambert(color));
      m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      if (scale) m.scale.set(...scale);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    add(box(5.2, 2.6, 3.4), 0xe2574c, [0, 1.3, 0]);
    // Giebel
    const tri = new THREE.Shape();
    tri.moveTo(-2.6, 0); tri.lineTo(2.6, 0); tri.lineTo(0, 1.6);
    add(new THREE.ExtrudeGeometry(tri, { depth: 3.4, bevelEnabled: false }), 0xe2574c, [0, 2.6, -1.7]);
    // Dach
    const slope = Math.atan2(1.6, 2.6);
    for (const s of [-1, 1]) add(box(3.45, 0.2, 3.9), 0x7a4a8c, [s * 1.45, 3.48, 0], [0, 0, -s * slope]);
    // Tor mit weissen Balken
    add(box(1.7, 1.8, 0.1), 0x8a4b32, [0, 0.9, 1.72]);
    for (const s of [-1, 1]) add(box(0.12, 2.15, 0.08), 0xfff3e0, [0, 0.9, 1.8], [0, 0, s * 0.76]);
    add(box(1.95, 0.14, 0.12), 0xfff3e0, [0, 1.86, 1.76]);
    for (const x of [-0.92, 0.92]) add(box(0.14, 1.85, 0.12), 0xfff3e0, [x, 0.92, 1.76]);
    // Fenster
    for (const x of [-1.8, 1.8]) {
      add(box(0.85, 0.85, 0.1), 0xfff3e0, [x, 1.5, 1.72]);
      add(box(0.64, 0.64, 0.1), 0x79c9ef, [x, 1.5, 1.76]);
      add(box(0.07, 0.66, 0.05), 0xfff3e0, [x, 1.5, 1.83]);
      add(box(0.66, 0.07, 0.05), 0xfff3e0, [x, 1.5, 1.83]);
    }
    add(new THREE.CircleGeometry(0.42, 20), 0xfff3e0, [0, 3.15, 1.72]);
    add(new THREE.CircleGeometry(0.3, 20), 0x5b3a2e, [0, 3.15, 1.73]);
    // Strohballen
    for (const [x, y, z, r] of [[3.2, 0.4, 1.2, 0.2], [3.35, 0.4, 0.2, -0.1], [3.25, 1.15, 0.7, 0.5]]) {
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.85, 16), 0xf2c94c, [x, y, z], [Math.PI / 2, 0, r]);
    }
  }

  function trees(scene) {
    const trunks = [], crowns = [], apples = [];
    const greens = [0x4caf50, 0x66bb4a, 0x3e9e57, 0x7cc653, 0xff9ec4];
    let count = 0;
    while (count < 46) {
      const [x, z] = ring(17, 34);   // weit genug weg, damit die Kamera nie im Baum steckt
      if (nearStable(x, z)) continue;
      count++;
      const s = rand(0.8, 1.5);
      const y = Math.max(0, Math.hypot(x, z) - 18) * 0.11 * (1 + Math.sin(x * 0.17) * Math.cos(z * 0.13));
      const color = greens[count % 9 === 0 ? 4 : Math.floor(rand(0, 4))];
      trunks.push({ pos: [x, y + 0.7 * s, z], scale: [s, s, s] });
      for (const [dx, dy, dz, r] of [[0, 2.0, 0, 1], [0.65, 1.65, 0.2, 0.7], [-0.6, 1.7, -0.15, 0.75], [0.05, 2.7, 0, 0.65]]) {
        crowns.push({ pos: [x + dx * s, y + dy * s, z + dz * s], scale: [r * s, r * s, r * s], color });
      }
      if (count % 4 === 0 && color !== 0xff9ec4) {
        const toCenter = Math.atan2(-x, -z);
        for (let i = 0; i < 5; i++) {
          const a = toCenter + rand(-1, 1);
          apples.push({ pos: [x + Math.sin(a) * 0.95 * s, y + rand(1.6, 2.4) * s, z + Math.cos(a) * 0.95 * s], scale: [s, s, s] });
        }
      }
    }
    instances(scene, new THREE.CylinderGeometry(0.17, 0.27, 1.5, 9), lambert(0x8d5a3b), trunks, true);
    instances(scene, new THREE.IcosahedronGeometry(1, 2), lambert(0xffffff), crowns, true);
    instances(scene, new THREE.SphereGeometry(0.11, 8, 6), lambert(0xe8364f), apples);
  }

  function flowersAndGrass(scene) {
    const stems = [], petals = [], centers = [], grass = [], bushes = [];
    const colors = [0xff6fb5, 0xffffff, 0xffd447, 0xb987ff, 0xff8a65];
    // Blumen in kleinen Gruppen
    for (let group = 0; group < 46; group++) {
      const [cx, cz] = ring(2.6, 13);
      const color = colors[group % colors.length];
      for (let i = 0; i < 6; i++) {
        const x = cx + rand(-0.55, 0.55), z = cz + rand(-0.55, 0.55), h = rand(0.12, 0.28);
        if (Math.hypot(x, z) < 2.2) continue;
        stems.push({ pos: [x, h / 2, z], scale: [1, h, 1] });
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          petals.push({ pos: [x + Math.sin(a) * 0.065, h, z + Math.cos(a) * 0.065], scale: [1, 0.4, 1], color });
        }
        centers.push({ pos: [x, h + 0.02, z] });
      }
    }
    for (let i = 0; i < 900; i++) {
      const [x, z] = ring(1.5, 17);
      const s = rand(0.6, 1.4);
      grass.push({ pos: [x, 0.09 * s, z], rot: [rand(-0.3, 0.3), rand(0, 3), rand(-0.3, 0.3)], scale: [s, s, s], color: i % 2 ? 0x7fd455 : 0xa6e86a });
    }
    for (let i = 0; i < 40; i++) {
      const [x, z] = ring(9.4, 11.5);
      if (z < -7 && x > -8 && x < 1) continue;   // Weg und Stall frei lassen
      const s = rand(0.35, 0.7);
      bushes.push({ pos: [x, s * 0.6, z], scale: [s * 1.3, s, s * 1.2], color: i % 2 ? 0x4fae4a : 0x6cc24f });
    }
    instances(scene, new THREE.CylinderGeometry(0.015, 0.02, 1, 5), lambert(0x3f8f35), stems);
    instances(scene, new THREE.SphereGeometry(0.06, 7, 5), lambert(0xffffff), petals);
    instances(scene, new THREE.SphereGeometry(0.038, 7, 5), lambert(0xffc02e), centers);
    instances(scene, new THREE.ConeGeometry(0.045, 0.18, 4), lambert(0xffffff), grass);
    instances(scene, new THREE.IcosahedronGeometry(1, 1), lambert(0xffffff), bushes, true);
  }

  function clouds(scene) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const group = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const cloud = new THREE.Group();
      for (const [x, y, r] of [[0, 0, 2], [1.8, -0.3, 1.5], [-1.9, -0.4, 1.3], [0.5, 0.8, 1.3]]) {
        const m = new THREE.Mesh(geo, material);
        m.position.set(x, y, 0);
        m.scale.set(r, r * 0.65, r * 0.7);
        cloud.add(m);
      }
      const a = (i / 9) * Math.PI * 2 + rand(-0.2, 0.2);
      cloud.position.set(Math.sin(a) * 55, rand(11, 22), Math.cos(a) * 55);
      cloud.lookAt(0, cloud.position.y, 0);
      group.add(cloud);
    }
    scene.add(group);
    return group;
  }

  function butterflies(scene) {
    const wing = new THREE.CircleGeometry(0.09, 10);
    wing.translate(0.09, 0, 0);
    wing.rotateX(-Math.PI / 2);
    return [0xff6fb5, 0xffd447, 0xb987ff, 0x55d6ff].map((color, i) => {
      const g = new THREE.Group();
      const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const wings = [1, -1].map(s => {
        const pivot = new THREE.Group();
        const m = new THREE.Mesh(wing, material);
        m.scale.x = s;
        pivot.add(m);
        g.add(pivot);
        return pivot;
      });
      scene.add(g);
      return { g, wings, radius: 2.3 + i * 0.7, speed: (i % 2 ? -1 : 1) * (0.25 + i * 0.05), phase: i * 1.7 };
    });
  }

  function create(scene) {
    scene.fog = new THREE.Fog(0xdff5ff, 30, 75);
    sky(scene);
    ground(scene);
    fence(scene);
    stable(scene);
    trees(scene);
    flowersAndGrass(scene);
    const cloudGroup = clouds(scene);
    const flies = butterflies(scene);

    return function animate(t) {
      cloudGroup.rotation.y = t * 0.006;
      for (const f of flies) {
        const a = t * f.speed + f.phase;
        f.g.position.set(Math.sin(a) * f.radius, 1.2 + Math.sin(t * 1.7 + f.phase) * 0.5, Math.cos(a) * f.radius);
        f.g.rotation.y = a + (f.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
        const flap = Math.sin(t * 17 + f.phase) * 0.9;
        f.wings[0].rotation.z = flap;
        f.wings[1].rotation.z = -flap;
      }
    };
  }

  return { create };
})();
