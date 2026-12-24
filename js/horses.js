// =====================================================
//  Die drei Pferde: Modelle aus Blender (js/models.js),
//  hier werden sie zusammengesetzt und bewegt
// =====================================================
const HORSE_DATA = {
  early:  { name: "Early",  text: "D'Stallchefin – mit Chrönli, natürlich." },
  elisca: { name: "Elisca", text: "Di Elegant – schwarz mit wiissem Stern." },
  jacci:  { name: "Jacci",  text: "De Frech – mit breiter Blesse." },
};

const Horses = (() => {
  // Text aus models.js wieder in Zahlen verwandeln
  function decode(text, Type) {
    const raw = atob(text);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Type(bytes.buffer);
  }

  function geometry(part) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(decode(part.p, Float32Array), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(decode(part.n, Int8Array), 3, true));
    g.setAttribute("color", new THREE.BufferAttribute(decode(part.c, Uint16Array), 3, true));
    g.setIndex(new THREE.BufferAttribute(decode(part.i, Uint16Array), 1));
    return g;
  }

  const materials = new Map();
  function material(part) {
    const key = part.rough + "_" + part.unlit;
    if (!materials.has(key)) {
      materials.set(key, part.unlit
        ? new THREE.MeshBasicMaterial({ vertexColors: true })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: part.rough, metalness: 0 }));
    }
    return materials.get(key);
  }

  function shadows(mesh) {
    mesh.castShadow = true;
    mesh.receiveShadow = !mesh.material.isMeshBasicMaterial;
    return mesh;
  }

  // ---------- Ein ganzes Pferd zusammensetzen (schaut Richtung +z) ----------
  function create(id) {
    const model = HORSE_MODELS[id];
    const root = new THREE.Group();

    // Skelett
    const bones = {}, list = [], world = {};
    for (const [name, parent, pos] of HORSE_BONES) {
      const bone = new THREE.Bone();
      bone.name = name;
      world[name] = new THREE.Vector3(...pos);
      bone.position.copy(world[name]);
      if (parent >= 0) {
        bone.position.sub(world[HORSE_BONES[parent][0]]);
        list[parent].add(bone);
      }
      bones[name] = bone;
      list.push(bone);
    }
    root.add(bones.root);

    for (const part of model.parts) {
      const geo = geometry(part);
      if (part.bone === "skin") {
        // Die Haut biegt sich mit den Knochen mit
        geo.setAttribute("skinIndex", new THREE.BufferAttribute(decode(part.j, Uint8Array), 4));
        geo.setAttribute("skinWeight", new THREE.BufferAttribute(decode(part.w, Float32Array), 4));
        const skin = shadows(new THREE.SkinnedMesh(geo, material(part)));
        skin.frustumCulled = false;
        root.add(skin);
        root.updateMatrixWorld(true);
        skin.bind(new THREE.Skeleton(list));
      } else {
        const p = world[part.bone];
        geo.translate(-p.x, -p.y, -p.z);
        bones[part.bone].add(shadows(new THREE.Mesh(geo, material(part))));
      }
    }

    const eyes = model.eyes.map((eye) => {
      const g = new THREE.Group();
      g.position.set(...eye.pos).sub(world.head);
      g.quaternion.set(...eye.quat);
      for (const part of eye.parts) g.add(shadows(new THREE.Mesh(geometry(part), material(part))));
      bones.head.add(g);
      return g;
    });

    return {
      id, root, eyes,
      body: bones.body, head: bones.head, tail: bones.tail,
      legs: [bones.legFL, bones.legFR, bones.legBL, bones.legBR],
      ears: [bones.earL, bones.earR],
      // nur Early hat etwas am Kronen-Knochen
      crown: bones.crown.children.length ? bones.crown : null,
      phase: Math.random() * 10,
    };
  }

  // ---------- Kleine Bewegungen ----------
  // t = Zeit in Sekunden, joy = Sekunden seit dem letzten Antippen
  function animate(h, t, joy, calm) {
    const k = calm ? 0.35 : 1;
    const s = t + h.phase;
    const breath = Math.sin(s * 2.1) * 0.014 * k;
    h.body.scale.set(1 + breath, 1 + breath * 0.6, 1);

    h.head.rotation.x = Math.sin(s * 1.3) * 0.045 * k;
    h.head.rotation.y = Math.sin(s * 0.55) * 0.16 * k;
    h.head.rotation.z = Math.sin(s * 0.8) * 0.05 * k;
    h.tail.rotation.z = Math.sin(s * 2.4) * 0.3 * k;
    h.tail.rotation.x = Math.sin(s * 1.2) * 0.07 * k;

    // Blinzeln
    const blink = (s % 3.7) < 0.14 ? 0.12 : 1;
    h.eyes.forEach(e => (e.scale.y = blink));
    // Ohrenzucken
    const twitch = (s % 4.9) < 0.35 ? Math.sin((s % 4.9) * 18) * 0.22 * k : 0;
    h.ears[0].rotation.x = twitch;
    h.ears[1].rotation.x = -twitch * 0.5;

    // ab und zu mit einem Vorderhuf scharren
    const paw = (s % 7.3) < 1.1 ? Math.abs(Math.sin((s % 7.3) * Math.PI / 0.55)) : 0;
    h.legs[1].rotation.x = -paw * 0.38 * k;

    // Freudensprung beim Antippen
    let jump = 0;
    if (joy < 0.9) {
      jump = Math.abs(Math.sin((joy / 0.9) * Math.PI * 2)) * 0.45 * (1 - joy * 0.6);
      h.head.rotation.x -= Math.sin((joy / 0.9) * Math.PI) * 0.2;
      h.tail.rotation.z = Math.sin(joy * 22) * 0.5;
    }
    h.root.position.y = jump;

    // Earlys Krone wackelt leicht; sie dreht sich um ihren Fuss und bleibt so auf dem Kopf
    if (h.crown) {
      const bounce = joy < 1.4 ? Math.sin(joy * 24) * Math.exp(-joy * 2.6) : 0;
      h.crown.rotation.z = Math.sin(s * 3.1) * 0.025 * k + bounce * 0.13 * k;
      h.crown.rotation.x = Math.sin(s * 2.3) * 0.018 * k + bounce * 0.07 * k;
    }
  }

  return { create, animate };
})();
