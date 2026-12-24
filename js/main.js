// =====================================================
//  Start, Kamera, Pferdewahl und Bildschleife
// =====================================================
(() => {
  const canvas = document.getElementById("scene");

  function showError(text) {
    const box = document.getElementById("error");
    box.textContent = text;
    box.hidden = false;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    showError("Dein Browser kann leider kein 3D (WebGL) anzeigen. Probiere Chrome, Edge oder Samsung Internet.");
    return;
  }
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  // Licht: Himmel, Sonne mit weichen Schatten, Aufhellung von hinten
  scene.add(new THREE.HemisphereLight(0xf4faff, 0xb4d890, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.7);
  sun.position.set(6, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffd6ec, 0.6);
  fill.position.set(-6, 4, -5);
  scene.add(fill);

  const animateWorld = World.create(scene);

  // ---------- Pferde ----------
  const horses = {};
  for (const id of Object.keys(HORSE_DATA)) {
    horses[id] = Horses.create(id);
    horses[id].root.visible = false;
    scene.add(horses[id].root);
  }
  let current = null;
  let joyStart = -10;
  const clock = new THREE.Clock();

  function select(id) {
    if (current) current.root.visible = false;
    current = horses[id];
    current.root.visible = true;
    joyStart = clock.getElapsedTime();  // das neue Pferd begrüsst mit einem Hüpfer
    document.getElementById("horse-name").textContent = HORSE_DATA[id].name;
    document.getElementById("horse-text").textContent = HORSE_DATA[id].text;
    window.Spiel?.horseChanged();
    resize();  // die Infobox kann ihre Höhe ändern
    document.querySelectorAll("#picker button").forEach(b =>
      b.setAttribute("aria-pressed", String(b.dataset.horse === id)));
  }
  document.querySelectorAll("#picker button").forEach(b =>
    b.addEventListener("click", () => select(b.dataset.horse)));

  // ---------- Kamera: mit Finger oder Maus drehen, zoomen ----------
  const view = { yaw: 0.55, pitch: 0.2, zoom: 1 };
  const goal = { ...view };
  const pointers = new Map();
  let moved = 0;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  canvas.addEventListener("pointerdown", (e) => {
    // Im Spiel zuerst prüfen, ob ein Gegenstand getroffen wurde
    if (window.Spiel?.tap(e.clientX, e.clientY)) { e.preventDefault(); return; }
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) moved = 0;
    else moved = 100; // zwei Finger sind kein Antippen
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const before = pointers.size === 2 ? spread() : 0;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) {
      goal.yaw -= dx * 0.008;
      goal.pitch = clamp(goal.pitch + dy * 0.004, 0.08, 0.6);
    } else if (pointers.size === 2) {
      const after = spread();
      if (after > 0 && before > 0) goal.zoom = clamp(goal.zoom * before / after, 0.75, 1.3);
    }
  });
  const release = (e) => {
    const had = pointers.delete(e.pointerId);
    if (had && e.type === "pointerup" && pointers.size === 0 && moved < 8) tap(e);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    goal.zoom = clamp(goal.zoom * (e.deltaY > 0 ? 1.08 : 0.93), 0.75, 1.3);
  }, { passive: false });
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") goal.yaw -= 0.25;
    if (e.key === "ArrowRight") goal.yaw += 0.25;
  });

  // Antippen des Pferds: Freudensprung mit Herzchen
  const ray = new THREE.Raycaster();
  const hearts = [];
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.13);
  heartShape.bezierCurveTo(-0.22, 0.03, -0.11, 0.18, 0, 0.06);
  heartShape.bezierCurveTo(0.11, 0.18, 0.22, 0.03, 0, -0.13);
  const heartGeo = new THREE.ShapeGeometry(heartShape);
  const heartMat = new THREE.MeshBasicMaterial({ color: 0xff4f93, side: THREE.DoubleSide });

  function tap(e) {
    if (window.Spiel?.running) return;
    const rect = canvas.getBoundingClientRect();
    const point = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(point, camera);
    if (!ray.intersectObject(current.root, true).length) return;
    joyStart = clock.getElapsedTime();
    showHearts();
  }

  function showHearts() {
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(heartGeo, heartMat);
      m.position.set((Math.random() - 0.5) * 1.6, 2.95 + Math.random() * 0.35, 1.0 + (Math.random() - 0.5) * 0.6);
      scene.add(m);
      hearts.push({ m, born: clock.getElapsedTime() + i * 0.07 });
    }
  }

  // ---------- Bildschirmgrösse ----------
  // Freier Platz zwischen Titel und Bedienfeld (in Pixeln)
  const free = { top: 0, bottom: 1 };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Das Pferd in die Mitte des freien Platzes rücken, nicht hinter die Knöpfe
    const state = document.body.dataset.state;
    const playing = state === "play";
    free.top = document.getElementById(playing ? "hud" : "title").getBoundingClientRect().bottom;
    free.bottom = document.getElementById(playing ? "gamebar" : "ui").getBoundingClientRect().top;
    if (state === "end") { free.top = 0; free.bottom = h; }  // Titel und Knöpfe sind dann ausgeblendet
    camera.setViewOffset(w, h, 0, h / 2 - (free.top + free.bottom) / 2, w, h);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);

  function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 10);
    for (const key of ["yaw", "pitch", "zoom"]) view[key] += (goal[key] - view[key]) * k;
    // Abstand so wählen, dass das Pferd hoch- und querformatig ganz ins Bild passt
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const share = Math.max(0.35, (free.bottom - free.top) / (canvas.clientHeight || 1));
    const dist = Math.max(2.05 / (half * camera.aspect), 1.85 / (half * share)) * view.zoom;
    const target = new THREE.Vector3(0, 1.5, 0);
    camera.position.set(
      Math.sin(view.yaw) * Math.cos(view.pitch) * dist,
      target.y + Math.sin(view.pitch) * dist,
      Math.cos(view.yaw) * Math.cos(view.pitch) * dist);
    camera.lookAt(target);
  }

  // ---------- Bildschleife ----------
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = 0, slowTime = 0, frames = 0;

  function frame() {
    const t = clock.getElapsedTime();
    const dt = Math.min(t - last, 0.1);
    last = t;

    Horses.animate(current, t, t - joyStart, calm);
    animateWorld(t);
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i], age = t - h.born;
      h.m.visible = age > 0;
      h.m.position.y += dt * 0.8;
      h.m.quaternion.copy(camera.quaternion);
      h.m.scale.setScalar(Math.max(0.001, Math.min(1, age * 5) * (1.3 - age)));
      if (age > 1.3) { scene.remove(h.m); hearts.splice(i, 1); }
    }
    updateCamera(dt);
    camera.updateMatrixWorld();
    window.Spiel?.update();
    renderer.render(scene, camera);

    // Läuft es auf dem Handy zu langsam, wird die Auflösung etwas gesenkt
    slowTime += dt;
    frames++;
    if (slowTime > 2) {
      if (frames / slowTime < 40 && pixelRatio > 1) {
        pixelRatio = Math.max(1, pixelRatio - 0.25);
        resize();
      }
      slowTime = 0;
      frames = 0;
    }
  }

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    showError("Die 3D-Anzeige wurde unterbrochen. Bitte die Seite neu laden.");
  });

  // Schnittstelle für die Spiellogik (js/spiel.js)
  const mouth = new THREE.Vector3();
  window.Stage = {
    scene, camera, canvas, resize,
    target: new THREE.Vector3(0, 1.5, 0),
    get horse() { return current; },
    get horseId() { return current.id; },
    cheer(withHearts) {
      const t = clock.getElapsedTime();
      if (t - joyStart > 0.9) joyStart = t;
      if (withHearts) showHearts();
    },
    mouthOnScreen() {
      current.root.updateMatrixWorld();
      current.head.getWorldPosition(mouth).project(camera);
      return { x: (mouth.x + 1) / 2 * canvas.clientWidth, y: (1 - mouth.y) / 2 * canvas.clientHeight };
    },
  };

  select("early");
  resize();
  updateCamera(1);
  renderer.setAnimationLoop(frame);

  // für Tests in der Browser-Konsole
  window.pony3d = { renderer, horses, view, goal, select, get current() { return current.id; } };
})();
