// =====================================================
//  Pony Panic 3D – die Spiellogik
// =====================================================
(() => {
  if (!window.Stage) return;   // ohne 3D (WebGL) gibt es nichts zu spielen

  // ---------- Einstellungen ----------
  const GAME_SECONDS = 30;
  const ABILITY_SECONDS = 5;
  const HIGHSCORE_PREFIX = "ponyPanic3dHighscore_";
  const SOUND_KEY = "ponyPanic3dSound";
  const ITEM_PIXELS = 72;      // Grösse auf dem Bildschirm
  const TOUCH_RADIUS = 52;     // so nah muss der Finger sein

  const TYPES = {
    karotte:     { points: 10,  weight: 50 },
    apfel:       { points: 20,  weight: 25 },
    pferdeapfel: { points: -10, weight: 25 },
    einhorn:     { points: 50,  weight: 3 },
  };

  const ABILITIES = {
    early:  { kind: "turbo",  title: "⚡ Turbo-Galopp", info: "⚡ 1× pro Rundi: 5 s doppelti Pünkt" },
    elisca: { kind: "apfel",  title: "🍎 Öpfel = 30",   info: "🍎 Öpfel gäbed immer 30 Pünkt" },
    jacci:  { kind: "magnet", title: "🧲 Rüebli-Magnet", info: "🧲 1× pro Rundi: 5 s Karotten-Magnet" },
  };

  const SAYINGS = {
    karotte: ["Mmmh, Rüebli!", "Fein, fein!", "Mampf mampf!", "Meh devo!", "Knusper-Rüebli!"],
    apfel: ["Öpfel-Party!", "Hammer, en Öpfel!", "Uuh, wie saftig!", "Mega guet!"],
    pferdeapfel: ["Wäh, e Rossbolle!", "Igitt, gopf!", "Pfui Tüüfel!", "Das isch nöd zum Ässe!"],
    einhorn: ["Es Einhorn! Wahnsinn!", "Jööö, es Einhorn!", "Zauberhaft!"],
    verpasst: ["Hoppla, z'langsam!", "Wo isch es hii?", "Weg isch es!"],
    schnell: ["Schnell, schnell!", "Nur no chli Ziit!", "Hopp hopp!"],
    turbo: ["Turbo-Galopp! Hüü!", "Ich flüüge!", "Alles doppelt!"],
    magnet: ["Rüebli, chömed zu mir!", "Magnet a!", "Alles mini Rüebli!"],
    start: {
      early: ["D'Chefin isch parat!", "Alles lost uf mis Kommando!"],
      elisca: ["Mit Stil, bitte.", "Ich bi parat, ganz elegant."],
      jacci: ["Hehe, los gaht's!", "Ich chlau mir alli Rüebli!"],
    },
  };

  const END_COMMENTS = [
    { min: 400, text: "Du bisch e Legände! D'Stallchefin isch sprachlos." },
    { min: 250, text: "Wow, huere starch! S'Ross isch kugelrund!" },
    { min: 150, text: "Super gmacht! S'Ross isch zfride." },
    { min: 50, text: "Nöd schlächt! Aber s'Ross hät no Hunger." },
    { min: 1, text: "Das chasch besser! Nöd so vill Rossbolle tippe!" },
    { min: -Infinity, text: "Oje... s'Ross isch hässig. Nomal probiere!" },
  ];

  const { scene, camera, canvas } = Stage;
  const $ = (id) => document.getElementById(id);
  const randomFrom = (list) => list[Math.floor(Math.random() * list.length)];

  // ---------- Spielzustand ----------
  let running = false;
  let score = 0;
  let elapsed = 0;        // gespielte Sekunden (steht still, wenn die Seite versteckt ist)
  let last = 0;
  let spawnIn = 0;
  let abilityUsed = false;
  let abilityUntil = 0;
  let hurrySaid = false;
  let lastSecond = GAME_SECONDS;
  let yuckUntil = 0;
  let autoSpawn = true;   // Tests können das Zufalls-Erscheinen abschalten
  let items = [];
  let area = { left: 0, top: 0, width: 1, height: 1 };

  // ---------- Speichern ----------
  const memory = {};
  const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return memory[key] ?? null; } };
  const save = (key, value) => { memory[key] = String(value); try { localStorage.setItem(key, String(value)); } catch (e) { /* dann halt nur bis zum Neuladen */ } };
  const highscore = (id) => Math.max(parseInt(load(HIGHSCORE_PREFIX + id), 10) || 0, parseInt(memory[HIGHSCORE_PREFIX + id], 10) || 0);

  // ---------- Töne (im Browser erzeugt, keine Dateien nötig) ----------
  let audio = null;
  let soundOn = load(SOUND_KEY) !== "off";
  function initAudio() {
    if (!soundOn) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audio && AC) audio = new AC();
    if (audio && audio.state === "suspended") audio.resume();
  }
  function tone(from, to, duration, type = "sine", volume = 0.2, delay = 0) {
    if (!audio || !soundOn) return;
    const t = audio.currentTime + delay;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }
  const sounds = {
    karotte() { tone(500, 900, 0.12, "triangle"); },
    apfel() { tone(600, 1200, 0.1, "triangle"); tone(900, 1600, 0.12, "triangle", 0.2, 0.08); },
    pferdeapfel() { tone(220, 70, 0.35, "sawtooth", 0.15); },
    einhorn() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.12, "sine", 0.18, i * 0.06)); },
    start() { [523, 659, 784].forEach((f, i) => tone(f, f, 0.15, "square", 0.08, i * 0.12)); },
    power() { tone(300, 1400, 0.4, "square", 0.08); },
    tick() { tone(1000, 1000, 0.05, "square", 0.05); },
    end() { [[700, 1100], [1100, 600], [900, 500], [700, 300]].forEach(([a, b], i) => tone(a, b, 0.16, "sawtooth", 0.08, i * 0.15)); },
    record() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, "triangle", 0.15, 0.8 + i * 0.12)); },
  };

  // ---------- Anzeige ----------
  function say(text) {
    const b = $("bubble");
    b.textContent = text;
    b.classList.remove("pop");
    void b.offsetWidth;
    b.classList.add("pop");
  }

  function showMenuInfo() {
    const id = Stage.horseId;
    $("ability-info").textContent = ABILITIES[id].info;
    $("menu-record").textContent = highscore(id);
  }

  const abilityActive = () => running && elapsed < abilityUntil;

  function showAbility() {
    const a = ABILITIES[Stage.horseId], btn = $("ability-btn");
    const active = abilityActive();
    let text = a.title, disabled = !running || abilityUsed, cls = "";
    if (a.kind === "apfel") { disabled = true; cls = "passive"; }
    else if (active) { text = `${a.title} ${Math.ceil(abilityUntil - elapsed)}s`; disabled = true; cls = "active"; }
    else if (abilityUsed) text = "✔ Verbrucht";
    if (btn.textContent !== text) btn.textContent = text;
    btn.disabled = disabled;
    btn.className = cls;
    document.body.dataset.power = active ? a.kind : "";
  }

  function floatPoints(x, y, points) {
    const el = document.createElement("div");
    el.className = "points " + (points > 0 ? "plus" : "minus");
    el.textContent = (points > 0 ? "+" : "") + points;
    el.style.left = x + "px";
    el.style.top = y + "px";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  // ---------- Vom Bildschirm in die 3D-Welt ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const forward = new THREE.Vector3();

  function measureArea() {
    const top = $("hud").getBoundingClientRect().bottom + 8;
    const bottom = $("gamebar").getBoundingClientRect().top - 8;
    const width = Math.min(canvas.clientWidth, 720);
    area = { left: (canvas.clientWidth - width) / 2, top, width, height: Math.max(80, bottom - top) };
  }

  // Ort auf dem Bildschirm: fx/fy zwischen 0 und 1 innerhalb der Spielfläche
  function screenPos(fx, fy) {
    const m = ITEM_PIXELS / 2 + 6;
    return {
      x: area.left + m + fx * Math.max(1, area.width - 2 * m),
      y: area.top + m + fy * Math.max(1, area.height - 2 * m),
    };
  }

  // Gegenstand so vor die Kamera stellen, dass er genau an (x, y) erscheint
  function place(mesh, x, y, scale) {
    ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    camera.getWorldDirection(forward);
    const depth = camera.position.distanceTo(Stage.target) * 0.5;
    mesh.position.copy(ray.ray.origin).addScaledVector(ray.ray.direction, depth / ray.ray.direction.dot(forward));
    const perPixel = (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
    mesh.scale.setScalar(Math.max(0.0001, ITEM_PIXELS * perPixel * scale));
    mesh.quaternion.copy(camera.quaternion);
  }

  // ---------- Gegenstände ----------
  function pickType() {
    // Je höher der Punktestand, desto mehr Pferdeäpfel
    const extra = Math.min(15, Math.floor(Math.max(score, 0) / 30));
    const list = Object.entries(TYPES).map(([type, d]) => [type, d.weight + (d.points < 0 ? extra : 0)]);
    let r = Math.random() * list.reduce((sum, [, w]) => sum + w, 0);
    for (const [type, w] of list) {
      r -= w;
      if (r < 0) return type;
    }
    return "karotte";
  }

  // Mehr Punkte = schneller neue Gegenstände, die auch kürzer bleiben
  const spawnDelay = () => Math.max(0.3, 0.9 - Math.max(score, 0) * 0.002);
  const lifetime = () => Math.max(1.1, 2.2 - Math.max(score, 0) * 0.003);

  function freeSpot() {
    let best = null, bestDistance = -1;
    for (let i = 0; i < 12; i++) {
      const spot = { fx: Math.random(), fy: Math.random() };
      const p = screenPos(spot.fx, spot.fy);
      const nearest = Math.min(999, ...items.map(it => {
        const q = screenPos(it.fx, it.fy);
        return Math.hypot(p.x - q.x, p.y - q.y);
      }));
      if (nearest > ITEM_PIXELS * 1.2) return spot;
      if (nearest > bestDistance) { best = spot; bestDistance = nearest; }
    }
    return best;
  }

  function spawn(type = pickType(), fx, fy) {
    const spot = fx === undefined ? freeSpot() : { fx, fy };
    const item = { type, ...spot, mesh: Dinge.create(type), age: 0, life: lifetime(), state: "live", since: 0 };
    scene.add(item.mesh);
    items.push(item);
    const p = screenPos(item.fx, item.fy);
    place(item.mesh, p.x, p.y, 0.01);
    return item;
  }

  function remove(item) {
    scene.remove(item.mesh);
    items = items.filter(i => i !== item);
  }

  function clearItems() {
    items.forEach(i => scene.remove(i.mesh));
    items = [];
    document.querySelectorAll(".points").forEach(el => el.remove());
  }

  // Wie viele Punkte ein Gegenstand gerade bringt
  function pointsFor(type) {
    const kind = ABILITIES[Stage.horseId].kind;
    let points = TYPES[type].points;
    if (kind === "apfel" && type === "apfel") points = 30;
    if (kind === "turbo" && abilityActive() && points > 0) points *= 2;   // Abzüge werden nicht verdoppelt
    return points;
  }

  function collect(item, state) {
    const p = screenPos(item.fx, item.fy);
    const points = pointsFor(item.type);
    item.state = state;
    item.since = 0;
    item.from = p;
    score += points;
    $("score").textContent = score;
    floatPoints(p.x, p.y - 30, points);
    sounds[item.type]();
    say(randomFrom(SAYINGS[item.type]));
    if (points < 0) {
      yuckUntil = elapsed + 0.45;
      if (navigator.vibrate) navigator.vibrate(120);
    } else {
      Stage.cheer(item.type === "einhorn");
    }
  }

  // Antippen: liefert true, wenn ein Gegenstand getroffen wurde
  function tap(x, y) {
    if (!running) return false;
    let hit = null, best = TOUCH_RADIUS;
    for (const item of items) {
      if (item.state !== "live") continue;
      const p = screenPos(item.fx, item.fy);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best) { best = d; hit = item; }
    }
    if (!hit) return false;
    collect(hit, "caught");
    return true;
  }

  function useAbility() {
    const kind = ABILITIES[Stage.horseId].kind;
    if (!running || abilityUsed || kind === "apfel") return;
    abilityUsed = true;
    abilityUntil = elapsed + ABILITY_SECONDS;
    sounds.power();
    say(randomFrom(SAYINGS[kind]));
    Stage.cheer(false);
    showAbility();
  }

  // ---------- Ablauf ----------
  function setState(state) {
    document.body.dataset.state = state;
    Stage.resize();
  }

  function start() {
    if (running) return;
    initAudio();
    sounds.start();
    clearItems();
    score = 0;
    elapsed = 0;
    last = performance.now();
    spawnIn = 0.4;
    abilityUsed = false;
    abilityUntil = 0;
    hurrySaid = false;
    lastSecond = GAME_SECONDS;
    yuckUntil = 0;
    running = true;
    $("score").textContent = "0";
    $("time").textContent = GAME_SECONDS;
    $("time-box").classList.remove("hurry");
    $("highscore").textContent = highscore(Stage.horseId);
    $("end-screen").hidden = true;
    setState("play");
    measureArea();
    showAbility();
    say(randomFrom(SAYINGS.start[Stage.horseId]));
  }

  function end() {
    running = false;
    clearItems();
    $("time-box").classList.remove("hurry");
    showAbility();
    const id = Stage.horseId;
    const record = score > highscore(id);
    if (record) save(HIGHSCORE_PREFIX + id, score);
    $("highscore").textContent = highscore(id);
    $("final-score").textContent = score;
    $("new-record").hidden = !record;
    $("end-comment").textContent = END_COMMENTS.find(c => score >= c.min).text;
    $("end-name").textContent = HORSE_DATA[id].name;
    $("end-record").textContent = highscore(id);
    say(record ? "Rekord! Juhuuu!" : "Puh, fertig!");
    sounds.end();
    if (record) { sounds.record(); Stage.cheer(true); }
    $("end-screen").hidden = false;
    setState("end");
    // kurz sperren, damit wildes Weitertippen nichts auslöst
    $("again-btn").disabled = $("change-btn").disabled = true;
    setTimeout(() => { $("again-btn").disabled = $("change-btn").disabled = false; }, 800);
  }

  function toMenu() {
    $("end-screen").hidden = true;
    setState("menu");
    showMenuInfo();
    Stage.resize();
  }

  // Wird bei jedem Bild aufgerufen
  function update() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (!running) return;
    elapsed += dt;

    const second = Math.max(0, Math.ceil(GAME_SECONDS - elapsed - 1e-6));
    if (second !== lastSecond) {
      lastSecond = second;
      $("time").textContent = second;
      if (second <= 5 && second > 0) {
        $("time-box").classList.add("hurry");
        sounds.tick();
        if (!hurrySaid) { say(randomFrom(SAYINGS.schnell)); hurrySaid = true; }
      }
    }
    if (elapsed >= GAME_SECONDS) return end();

    showAbility();
    measureArea();
    spawnIn -= dt;
    if (autoSpawn && spawnIn <= 0) {
      spawn();
      spawnIn = spawnDelay();
    }

    const magnet = abilityActive() && ABILITIES[Stage.horseId].kind === "magnet";
    const mouth = Stage.mouthOnScreen();
    for (const item of [...items]) {
      item.age += dt;
      item.since += dt;
      let { x, y } = screenPos(item.fx, item.fy);
      let scale = Math.min(1, item.age / 0.2) * (1 + 0.15 * Math.max(0, 1 - Math.abs(item.age - 0.2) / 0.12));

      // Magnet: jedes sichtbare Rüebli holen (neue bleiben kurz sichtbar)
      if (magnet && item.type === "karotte" && item.state === "live" && item.age > 0.2) collect(item, "fly");

      if (item.state === "live" && item.age > item.life) {
        item.state = "fading";
        item.since = 0;
        if (TYPES[item.type].points > 0 && Math.random() < 0.3) say(randomFrom(SAYINGS.verpasst));
      }
      if (item.state === "fading") {
        scale *= Math.max(0, 1 - item.since / 0.3);
        if (item.since >= 0.3) { remove(item); continue; }
      } else if (item.state === "caught") {
        scale = 1 + item.since * 3;
        if (item.since >= 0.18) { remove(item); continue; }
      } else if (item.state === "fly") {
        const t = Math.min(1, item.since / 0.4);
        x = item.from.x + (mouth.x - item.from.x) * t * t;
        y = item.from.y + (mouth.y - item.from.y) * t * t;
        scale = 1 - 0.7 * t;
        if (t >= 1) { remove(item); continue; }
      }
      place(item.mesh, x, y, scale);
      item.mesh.rotateZ(Math.sin(item.age * 5) * 0.16);
      item.mesh.rotateY(Math.sin(item.age * 3) * 0.35);
    }

    // Bei einem Pferdeapfel schüttelt sich das Pferd
    Stage.horse.root.rotation.z = elapsed < yuckUntil ? Math.sin(elapsed * 40) * 0.09 : 0;
  }

  // ---------- Knöpfe ----------
  $("start-btn").addEventListener("click", start);
  $("again-btn").addEventListener("click", start);
  $("change-btn").addEventListener("click", toMenu);
  $("ability-btn").addEventListener("pointerdown", useAbility);
  $("ability-btn").addEventListener("click", useAbility);
  function showSound() {
    $("sound-btn").textContent = soundOn ? "🔊" : "🔇";
    $("sound-btn").setAttribute("aria-label", soundOn ? "Ton ausschalten" : "Ton einschalten");
  }
  $("sound-btn").addEventListener("click", () => {
    soundOn = !soundOn;
    save(SOUND_KEY, soundOn ? "on" : "off");
    showSound();
    initAudio();
    sounds.karotte();
  });

  window.Spiel = {
    tap, update, horseChanged: showMenuInfo,
    get running() { return running; },
    // nur für Tests
    test: {
      spawn, clearItems, screenPos, highscore,
      get score() { return score; }, set score(v) { score = v; },
      get elapsed() { return elapsed; }, set elapsed(v) { elapsed = v; },
      get items() { return items; }, get active() { return abilityActive(); },
      set autoSpawn(v) { autoSpawn = v; },
      spawnDelay, lifetime,
    },
  };

  showSound();
  showMenuInfo();
  toMenu();
})();
