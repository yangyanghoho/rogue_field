import * as THREE from "./vendor/three.module.min.js";
import { createAudio } from "./audio.js";
import { STAGES, ETYPES, WEAPONS, PASSIVES, TALENTS, DIFFS } from "./data.js";
import { GEO, VMAT, enemyGeo, bossGeo, playerGeo, decorGeos, groundTexture, badgeTexture } from "./models.js";

/* ================= 存储 ================= */
const KEY = "huangye:v1";
const DEF_SET = { sound: true, music: true, vib: true, quality: "high", theme: "auto", diff: "normal", joy: 1 };
const isObj = (o) => o && typeof o === "object" && !Array.isArray(o);
// 金币拆成「累计获得 / 累计花费」两个只增不减的数，多设备同步时按设备分别记再相加，不会重复也不会丢
function normalize(d) {
  d = isObj(d) ? d : {};
  const bank = isObj(d.bank) ? { earned: Number(d.bank.earned) || 0, spent: Number(d.bank.spent) || 0 } : { earned: Number(d.gold) || 0, spent: 0 };
  return { set: { ...DEF_SET, ...(isObj(d.set) ? d.set : {}) }, bank, tal: isObj(d.tal) ? d.tal : {}, clear: Number(d.clear) || 0, stage: Number(d.stage) || 0, best: isObj(d.best) ? d.best : {}, seen: !!d.seen, runs: Number(d.runs) || 0 };
}
const store = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {} return normalize(d); })();
const gold = () => Math.max(0, Math.round((store.bank.earned || 0) - (store.bank.spent || 0)));
const writeStore = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
// 同步：金币按设备累加；天赋等级、解锁进度取最大；最高记录按场景较新的为准；只同步难度设置
const SYNC = window.createDocAdapter({
  store, metaKey: "huangye.syncmeta", deviceKey: "huangye.device",
  fields: { bank: "counter", tal: "maxmap", clear: "max", best: "map" },
  settings: ["diff"], settingsKey: "set", write: writeStore,
});
const save = () => { const c = SYNC.track(); writeStore(); if (c) dispatchEvent(new Event("huangye:changed")); };
const Sync = window.createSync({ app: "huangye", file: "huangye.json", accountKey: "huangye.sync", changeEvent: "huangye:changed", ...SYNC.adapter });

/* ================= 工具 ================= */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const D = () => DIFFS.find((d) => d.id === store.set.diff) || DIFFS.find((d) => d.id === "normal");
const easeOut = (k) => 1 - (1 - k) ** 3;
let toastT;
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2000); }

/* ================= 振动 ================= */
// 安卓用 Vibration API；iOS 没有，只能借「点击 switch 开关」触发系统轻触反馈（必须在手势事件里同步触发，所以抬手时再触发）。
let hapticAt = 0;
function iosHaptic() {
  try {
    const l = document.createElement("label"), i = document.createElement("input");
    i.type = "checkbox"; i.setAttribute("switch", ""); l.setAttribute("aria-hidden", "true"); l.style.display = "none";
    l.append(i); document.head.append(l); l.click(); l.remove();
  } catch {}
}
const vibrate = (ms) => { if (!store.set.vib) return; if (navigator.vibrate) { try { navigator.vibrate(ms); } catch {} return; } hapticAt = performance.now(); };
const flushHaptic = () => { const due = hapticAt && performance.now() - hapticAt < 600; hapticAt = 0; if (due) iosHaptic(); };
["touchend", "click", "keyup"].forEach((t) => addEventListener(t, flushHaptic, { capture: true, passive: true }));

const audio = createAudio(() => store.set);
const sfx = audio.sfx;

/* ================= 场景 ================= */
const canvas = $("#gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: store.set.quality !== "low", alpha: true, powerPreference: "high-performance" });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 24, 50);
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 120);
const hemi = new THREE.HemisphereLight(0xffffff, 0x7a84b8, 1.8);
const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-8, 14, 6);
const aura = new THREE.PointLight(0xffffff, 0, 12, 1.6); aura.position.set(0, 1.6, 0);
scene.add(hemi, sun, aura);

const CAM_Y = 17, CAM_Z = 10.5, CAM_D = Math.hypot(CAM_Y, CAM_Z), TILE = 16;
const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
ground.rotation.x = -Math.PI / 2; scene.add(ground);

const dummy = new THREE.Object3D(), WHITE = new THREE.Color(1, 1, 1), tmpCol = new THREE.Color();
const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); scene.add(m); return m; };

/* ---------- 地面装饰：围绕玩家的"环面"，滚出范围就从另一侧重新出现 ---------- */
const DEC_R = 34;
const decorMat = VMAT();
const decorSets = [{ key: "tall", n: 56, sc: [0.85, 1.4] }, { key: "mid", n: 52, sc: [0.8, 1.6] }, { key: "small", n: 120, sc: [0.8, 1.5] }].map((d) => ({ ...d, mesh: null, slots: [] }));
function buildDecor(si) {
  const geos = decorGeos(STAGES[si].decor);
  for (const d of decorSets) {
    if (d.mesh) { scene.remove(d.mesh); d.mesh.geometry.dispose(); d.mesh.dispose?.(); }
    d.mesh = inst(geos[d.key], decorMat, d.n); d.mesh.count = d.n;
    d.slots = Array.from({ length: d.n }, () => ({ x: rnd(-DEC_R, DEC_R) + cam.x, z: rnd(-DEC_R, DEC_R) + cam.z, s: rnd(...d.sc), r: rnd(0, 6.28), t: rnd(0.8, 1.15), dirty: true }));
  }
}
function updateDecor() {
  for (const d of decorSets) {
    let dirty = false;
    for (let i = 0; i < d.n; i++) {
      const s = d.slots[i]; let w = false;
      if (s.x - cam.x > DEC_R) { s.x -= 2 * DEC_R; w = true; } else if (s.x - cam.x < -DEC_R) { s.x += 2 * DEC_R; w = true; }
      if (s.z - cam.z > DEC_R) { s.z -= 2 * DEC_R; w = true; } else if (s.z - cam.z < -DEC_R) { s.z += 2 * DEC_R; w = true; }
      if (w) { s.s = rnd(...d.sc); s.r = rnd(0, 6.28); s.t = rnd(0.8, 1.15); }
      if (w || s.dirty) { s.dirty = false; dummy.position.set(s.x, 0, s.z); dummy.rotation.set(0, s.r, 0); dummy.scale.setScalar(s.s); dummy.updateMatrix(); d.mesh.setMatrixAt(i, dummy.matrix); tmpCol.setScalar(s.t); d.mesh.setColorAt(i, tmpCol); dirty = true; }
    }
    if (dirty) { d.mesh.instanceMatrix.needsUpdate = true; if (d.mesh.instanceColor) d.mesh.instanceColor.needsUpdate = true; }
  }
}

/* ---------- 敌人（每种一个 InstancedMesh） ---------- */
const mobMat = VMAT();
const MOB_CAP = { slime: 260, bat: 200, grunt: 200, archer: 90, boar: 90, brute: 24, boss: 2 };
const mob = {};
function buildMobs(si) {
  const M = STAGES[si].mob;
  for (const t in MOB_CAP) {
    if (mob[t]) { scene.remove(mob[t]); mob[t].geometry.dispose(); mob[t].dispose?.(); }
    mob[t] = inst(t === "boss" ? bossGeo(si, M) : enemyGeo(t, M), mobMat, MOB_CAP[t]);
  }
}

/* ---------- 弹幕 / 宝石 / 粒子 / 影子 / 特效 ---------- */
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const pbMesh = inst(new THREE.SphereGeometry(0.2, 8, 6), basic(0xffffff), 240);
const ebMesh = inst(new THREE.SphereGeometry(0.24, 8, 6), basic(0xffffff), 320);
const bladeMesh = inst(new THREE.ConeGeometry(0.2, 0.95, 4).rotateX(Math.PI / 2), basic(0xffffff), 14);
const gemMesh = inst(new THREE.OctahedronGeometry(0.24, 0), basic(0xffffff), 700);
const partMesh = inst(new THREE.BoxGeometry(1, 1, 1), basic(0xffffff), 420);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
const shadowMesh = inst(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), shadowMat, 420);
const fxRings = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 44).rotateX(-Math.PI / 2), basic(0xffffff, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.position.y = 0.06; scene.add(m); return { m, t: 0, max: 1, r0: 0, r1: 1, op: 0.8, follow: false }; });
const fxBolts = Array.from({ length: 18 }, () => { const m = new THREE.Mesh(GEO.box, basic(0xcfc2ff)); m.visible = false; scene.add(m); return { m, t: 0 }; });
function ring(x, z, r0, r1, dur, color, op = 0.8, follow = false) {
  const f = fxRings.find((q) => !q.m.visible) || fxRings[0];
  f.t = 0; f.max = dur; f.r0 = r0; f.r1 = r1; f.op = op; f.follow = follow; f.m.material.color.set(color); f.m.position.set(x, 0.06, z); f.m.visible = true;
}
function bolt(x1, z1, x2, z2, color = 0xcfc2ff) {
  const f = fxBolts.find((q) => !q.m.visible) || fxBolts[0], dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz);
  f.t = 0.16; f.m.visible = true; f.m.material.color.set(color); f.m.position.set((x1 + x2) / 2, 1.0, (z1 + z2) / 2); f.m.rotation.set(0, Math.atan2(dx, dz), 0); f.m.scale.set(0.09, 0.09, l);
}
const parts = [];
const C_FIRE = ["#ffd166", "#ff9f1c", "#ff5d3a", "#ffffff"].map((c) => new THREE.Color(c));
function spark(x, y, z, vx, vy, vz, life, s, col, g = 9) { if (parts.length >= (store.set.quality === "low" ? 160 : 420)) return; parts.push({ x, y, z, vx, vy, vz, life, max: life, s, col, g }); }
function burst(x, z, n, cols, sp = 3, up = 3, size = 0.16, y = 0.7) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(0.4, 1) * sp; spark(x, y, z, Math.cos(a) * v, rnd(0.5, 1) * up, Math.sin(a) * v, rnd(0.3, 0.7), size * rnd(0.7, 1.3), pick(cols)); } }

/* ================= 主题 / 关卡配色 ================= */
let darkNow = false, stageI = 0, builtStage = -1;
const cam = { x: 0, z: 0 };
const isDark = () => store.set.theme === "dark" || (store.set.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
function applyTheme() {
  darkNow = isDark();
  const S = STAGES[stageI], pal = darkNow ? S.dark : S.light, st = document.documentElement.style;
  document.documentElement.dataset.theme = darkNow ? "dark" : "light";
  st.setProperty("--sky-t", pal.sky[0]); st.setProperty("--sky-h", pal.sky[1]); st.setProperty("--fog", pal.fog);
  scene.fog.color.set(pal.fog);
  hemi.intensity = pal.hemi[0]; hemi.color.set(pal.hemi[1]); hemi.groundColor.set(pal.hemi[2]); sun.intensity = pal.sun[0]; sun.color.set(pal.sun[1]);
  const tx = groundTexture(stageI, darkNow, pal); tx.repeat.set(240 / TILE, 240 / TILE); groundMat.map = tx; groundMat.needsUpdate = true;
  groundMat.color.set(darkNow ? "#c8d0ff" : "#ffffff");
  mobMat.emissive.set(darkNow ? "#2a3050" : "#000000"); mobMat.emissiveIntensity = darkNow ? 0.9 : 0;
  decorMat.emissive.set(darkNow ? "#1c2440" : "#000000"); decorMat.emissiveIntensity = darkNow ? 0.8 : 0;
  aura.intensity = darkNow ? 16 : 0; aura.color.set(pal.detail);
  $('meta[name="theme-color"]').setAttribute("content", pal.sky[0]);
  $$("#themeSeg button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.th === store.set.theme)));
  audio.setDark(darkNow); audio.setStage(stageI);
  if (builtStage !== stageI) { buildMobs(stageI); buildDecor(stageI); builtStage = stageI; }
}
function setStage(i) { stageI = i; applyTheme(); }
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

/* ---------- 相机 / 布局 ---------- */
let W = innerWidth, H = innerHeight;
function layout() {
  // 以铺满屏幕的 #stage 实际尺寸为准（iOS PWA 里 innerHeight 有时比屏幕矮，会在底部留白）
  const sr = $("#stage").getBoundingClientRect();
  W = Math.round(sr.width) || innerWidth; H = Math.round(sr.height) || innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, store.set.quality !== "low" ? 2 : 1.25));
  renderer.setSize(W, H, false);
  const a = W / H; camera.aspect = a; camera.fov = clamp((2 * Math.atan(5.4 / (a * CAM_D)) * 180) / Math.PI, 34, 62); camera.updateProjectionMatrix();
}
addEventListener("resize", layout); addEventListener("orientationchange", () => setTimeout(layout, 200));
window.visualViewport?.addEventListener("resize", layout);
addEventListener("pageshow", () => setTimeout(layout, 100));
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(layout, 100); });

/* ================= 玩家 ================= */
const playerRoot = new THREE.Group(), playerBody = new THREE.Mesh(playerGeo(), mobMat), orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), basic(0x7fd8ff));
orb.position.set(0.46, 1.62, 0.12); playerRoot.add(playerBody, orb); scene.add(playerRoot);
const P = { x: 0, z: 0, vx: 0, vz: 0, face: 0, hp: 100, maxHp: 100, lvl: 1, xp: 0, need: 8, w: {}, p: {}, wt: {}, inv: 0, dashT: 0, dashCd: 0, dashX: 0, dashZ: 1, flash: 0, bladeAng: 0,
  dmgMul: 1, haste: 1, speedMul: 1, magnetR: 2.4, regen: 0, armor: 0, xpMul: 1, goldMul: 1, revived: false, chain: 0, chainT: 0, bob: 0 };
const G = { state: "home", paused: false, t: 0, kills: 0, coins: 0, goldEarned: 0, shake: 0, ts: 1, deadT: 0, shown: false, win: false, spawnAcc: 0, pending: 0, rerolls: 2, eliteIdx: 0, bossSpawned: false, bossWarn: 0,
  nextSwarm: 28, ringDone: 0, boss: null, banner: 0, uid: 1, hitstop: 0 };
const enemies = [], pBul = [], eBul = [], gems = [], items = [], markers = [], timers = [];
const after = (t, fn) => timers.push({ t, fn });

function recompute() {
  const t = store.tal, p = P.p, df = D();
  const oldMax = P.maxHp;
  P.maxHp = Math.round((100 + (t.hp || 0) * 12 + (p.vital || 0) * 20) * df.hpP);
  P.dmgMul = (1 + (p.power || 0) * 0.12 + (t.dmg || 0) * 0.05) * (df.pdmg || 1);
  P.haste = 1 + (p.haste || 0) * 0.1;
  P.speedMul = 1 + (p.speed || 0) * 0.08 + (t.spd || 0) * 0.03;
  P.magnetR = 2.4 * (1 + (p.magnet || 0) * 0.3);
  P.regen = (p.regen || 0) * 0.6 + (df.regen || 0);
  P.armor = Math.min(0.6, (p.armor || 0) * 0.07);
  P.xpMul = (1 + (t.xp || 0) * 0.08) * (df.xp || 1); P.goldMul = (1 + (t.gold || 0) * 0.1) * (df.gold || 1);
  if (P.maxHp > oldMax && oldMax > 0) P.hp += P.maxHp - oldMax;
}

/* ================= 空间网格（只放普通小怪；精英 / Boss 直接线性检测） ================= */
const GC = 2.2, GN = 40, grid = new Int32Array(GN * GN), gnext = new Int32Array(640);
let gox = 0, goz = 0;
function buildGrid() {
  grid.fill(-1); gox = P.x - (GN * GC) / 2; goz = P.z - (GN * GC) / 2;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (e.dead || e.big) continue;
    const cx = Math.floor((e.x - gox) / GC), cz = Math.floor((e.z - goz) / GC);
    if (cx < 0 || cz < 0 || cx >= GN || cz >= GN) { e.cell = -1; continue; }
    const c = cz * GN + cx; e.cell = c; gnext[i] = grid[c]; grid[c] = i;
  }
}
const QB = [];
function query(x, z, rad) { // 把半径内的小怪下标放进 QB
  QB.length = 0;
  const c0 = Math.floor((x - rad - gox) / GC), c1 = Math.floor((x + rad - gox) / GC), r0 = Math.floor((z - rad - goz) / GC), r1 = Math.floor((z + rad - goz) / GC);
  for (let r = Math.max(0, r0); r <= Math.min(GN - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(GN - 1, c1); c++) for (let i = grid[r * GN + c]; i !== -1; i = gnext[i]) QB.push(i);
}

/* ================= 敌人 ================= */
function spawnEnemy(type, x, z, o = {}) {
  if (enemies.length >= 600 && type !== "boss") return null;
  const d = ETYPES[type], df = D(), si = stageI, t = G.t, sMul = 1 + 0.5 * si, tMul = 1 + t / 110;
  const big = !!(d.elite || d.boss);
  let hp = d.hp * df.hp * sMul * tMul;
  if (type === "boss") hp = [6000, 7800, 9500, 11500][si] * (df.boss ?? df.hp);
  if (type === "brute") hp *= 1 + G.eliteIdx * 0.35;
  const e = { id: G.uid++, type, d, x, z, kx: 0, kz: 0, hp, maxHp: hp, r: d.r, spd: d.spd * df.spd * (1 + t / 700) * (o.spdMul || 1), dmg: d.dmg * (1 + t / 420 + si * 0.2), t: 0, ph: rnd(0, 6.28), flash: 0, dead: false, big,
    cd: rnd(0.8, 2), st: 0, st2: 0, bt: -9, cell: -1, face: 0, scale: type === "boss" ? 1 : 1, xpM: o.xpM || 1 };
  if (type === "boss") { e.c1 = 2; e.c2 = 4; e.c3 = 3; e.charge = 0; e.cst = 0; G.boss = e; }
  enemies.push(e); return e;
}
function ringPos(rad = 14.5) { const a = rnd(0, 6.283); return [P.x + Math.cos(a) * rad, P.z + Math.sin(a) * rad, a]; }
function pickType() {
  const t = G.t, w = [["slime", Math.max(2, 6 - t / 50)], ["bat", t > 15 ? 3 : 0], ["grunt", t > 45 ? 3 + t / 60 : 0], ["archer", t > 100 ? 2.2 : 0], ["boar", t > 140 ? 1.8 : 0]];
  let s = 0; for (const x of w) s += x[1]; let r = Math.random() * s; for (const x of w) { r -= x[1]; if (r <= 0) return x[0]; } return "slime";
}
function director(dt) {
  const t = G.t, df = D();
  const bossAlive = !!G.boss;
  const rate = (0.95 + (t / 300) * 3.8) * df.spawn * (bossAlive ? 0.5 : 1), cap = Math.min(190, 36 + t * 0.55);
  G.spawnAcc += rate * dt;
  while (G.spawnAcc >= 1) { G.spawnAcc -= 1; if (enemies.length < cap) { const [x, z] = ringPos(rnd(14, 16)), ty = pickType(); spawnEnemy(ty, x, z); } }
  // 蝙蝠群
  if (t >= G.nextSwarm && !bossAlive && t < 225) {
    G.nextSwarm = t + 32; const [x0, z0, a] = ringPos(15);
    for (let i = 0; i < 6 + Math.floor(t / 40); i++) spawnEnemy("bat", x0 + rnd(-2, 2), z0 + rnd(-2, 2), { spdMul: 1.1 });
    popText("蝙蝠群来袭！");
  }
  // 包围圈
  const rt = [100, 190];
  if (G.ringDone < rt.length && t >= rt[G.ringDone] && !bossAlive) {
    G.ringDone++; const n = 26; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; spawnEnemy(i % 4 === 0 ? "grunt" : "slime", P.x + Math.cos(a) * 13.5, P.z + Math.sin(a) * 13.5); }
    popText("被包围了！", "冲出缺口");
  }
  // 精英
  const et = [55, 115, 175];
  if (G.eliteIdx < et.length && t >= et[G.eliteIdx]) { const [x, z] = ringPos(15); spawnEnemy("brute", x, z); G.eliteIdx++; popText("精英怪出现", "击杀可获得宝箱"); sfx.boss(); }
  // Boss
  const bt = STAGES[stageI].bossT;
  if (!G.bossSpawned && t >= bt - 3) { if (!G.bossWarn) { G.bossWarn = 3; $("#warn").hidden = false; sfx.boss(); audio.setIntensity(1); } }
  if (G.bossWarn > 0) { G.bossWarn -= dt; if (G.bossWarn <= 0) { $("#warn").hidden = true; G.bossSpawned = true; const [x, z] = ringPos(13); spawnEnemy("boss", x, z); $("#bossBar").hidden = false; $("#bossName").textContent = STAGES[stageI].boss; } }
  audio.setIntensity(clamp(t / 280 + (G.boss ? 0.4 : 0), 0, 1));
}

/* ---------- 伤害 / 击杀 ---------- */
function hurtEnemy(e, dmg, kx = 0, kz = 0, silent = false) {
  if (e.dead) return;
  let d = dmg * P.dmgMul; if (Math.random() < 0.08) d *= 2;
  e.hp -= d; e.flash = 0.12; e.kx += kx; e.kz += kz;
  if (!silent) { if (e.type === "boss") sfx.bossHit(); else sfx.hit(); }
  if (e.hp <= 0) killEnemy(e); else if (parts.length < 380) spark(e.x, 0.9, e.z, rnd(-1.5, 1.5), rnd(1, 3), rnd(-1.5, 1.5), 0.3, 0.1, C_FIRE[3]);
}
function addGem(x, z, k, v) { if (gems.length < 690) gems.push({ x: x + rnd(-0.3, 0.3), z: z + rnd(-0.3, 0.3), k, v, fly: false, t: rnd(0, 6) }); }
const BADGE = { heal: badgeTexture("🍖", "#ff9aa8", "#d8324b"), magnet: badgeTexture("🧲", "#c08aff", "#6a2bd8"), bomb: badgeTexture("💣", "#8a94a8", "#2a3040"), chest: badgeTexture("🎁", "#ffe066", "#e08a00") };
function dropItem(kind, x, z) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: BADGE[kind], depthWrite: false })); s.scale.setScalar(kind === "chest" ? 1.4 : 1.1); s.position.set(x, 1, z); scene.add(s);
  items.push({ kind, x, z, obj: s, t: 0 });
}
function killEnemy(e) {
  e.dead = true; G.kills++; sfx.kill();
  const MC = STAGES[stageI].mob, col = [new THREE.Color(MC[e.type === "boss" ? "boss" : e.type] || MC.slime), new THREE.Color(MC.accent), C_FIRE[3]];
  burst(e.x, e.z, e.big ? 22 : 7, col, e.big ? 5 : 3, e.big ? 5 : 3, e.big ? 0.3 : 0.16);
  if (e.type === "boss") { bossDown(e); return; }
  const d = e.d;
  if (e.type === "brute") { for (let i = 0; i < 8; i++) addGem(e.x, e.z, 2, 10); dropItem("chest", e.x, e.z); for (let i = 0; i < 6; i++) addGem(e.x, e.z, 3, 4); }
  else {
    const x = d.xp * e.xpM; addGem(e.x, e.z, x >= 3 ? 1 : 0, x >= 3 ? 5 : 1 * e.xpM);
    if (Math.random() < d.gold) addGem(e.x, e.z, 3, 1 + (Math.random() < 0.25 ? 2 : 0));
    const r = Math.random(); if (r < 0.012) dropItem("heal", e.x, e.z); else if (r < 0.018) dropItem("magnet", e.x, e.z); else if (r < 0.023) dropItem("bomb", e.x, e.z);
  }
}
function bossDown(e) {
  G.boss = null; $("#bossBar").hidden = true; G.state = "win"; G.deadT = 0; G.shown = false; G.win = true; G.ts = 0.4; audio.musicStop();
  for (const q of enemies) if (!q.dead && q !== e) { q.dead = true; burst(q.x, q.z, 3, [C_FIRE[0], C_FIRE[1]], 2, 2); } eBul.length = 0; markers.length = 0;
  for (let i = 0; i < 12; i++) after(i * 0.13, () => { burst(e.x + rnd(-2, 2), e.z + rnd(-2, 2), 14, C_FIRE, 5, 5, 0.3, rnd(0.4, 2.5)); sfx.meteor(); });
  for (let i = 0; i < 30; i++) addGem(e.x + rnd(-2, 2), e.z + rnd(-2, 2), 2, 10);
  G.shake = 1.4; vibrate([60, 40, 120]); popText("击败 Boss！", STAGES[stageI].boss);
}

/* ---------- 弹幕 ---------- */
function eShot(x, z, ang, sp, dmg, r = 0.26, life = 7, col = 0) { if (eBul.length >= 310) return; eBul.push({ x, z, vx: Math.sin(ang) * sp, vz: Math.cos(ang) * sp, dmg, r, life, col }); }
const aimAt = (e) => Math.atan2(P.x - e.x, P.z - e.z);
const bspd = () => (5.2 + stageI * 0.4 + G.t / 120) * D().spd;
function fan(e, n, spread, sp, dmg, base = aimAt(e)) { for (let i = 0; i < n; i++) eShot(e.x, e.z, base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread), sp, dmg); }
function ringShot(e, n, sp, dmg, off = 0) { for (let i = 0; i < n; i++) eShot(e.x, e.z, off + (i / n) * 6.283, sp, dmg); }
function marker(x, z, t, r, dmg, mine) { if (markers.length < 24) markers.push({ x, z, t, max: t, r, dmg, mine }); }

function bossAI(e, dt) {
  const si = stageI, dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1, hr = e.hp / e.maxHp, ph = hr > 0.66 ? 1 : hr > 0.33 ? 2 : 3, sp = bspd(), df = D();
  let mv = d > 6.5 ? 1 : 0.2;
  if (e.charge > 0) { e.charge -= dt; e.x += e.cx * 12 * dt; e.z += e.cz * 12 * dt; mv = 0; }
  else if (e.cst > 0) { e.cst -= dt; mv = 0; e.flash = 0.06; if (e.cst <= 0) { e.charge = 0.65; e.cx = dx / d; e.cz = dz / d; } }
  e.x += (dx / d) * e.spd * mv * dt; e.z += (dz / d) * e.spd * mv * dt; e.face = Math.atan2(dx, dz);
  e.c1 -= dt; e.c2 -= dt; e.c3 -= dt;
  const k = 1 / df.spawn; // 难度越高攻击越密
  if (si === 0) {
    if (e.c1 <= 0) { fan(e, ph >= 2 ? 7 : 5, 1.1, sp, 10); e.c1 = (2.6 - ph * 0.3) * k; }
    if (e.c2 <= 0) { e.c2 = 6.5 * k; for (let i = 0; i < 4 + ph; i++) { const a = rnd(0, 6.283); spawnEnemy("slime", e.x + Math.cos(a) * 2.6, e.z + Math.sin(a) * 2.6); } }
    if (ph === 3 && e.c3 <= 0) { ringShot(e, 12, sp * 0.8, 9, rnd(0, 1)); e.c3 = 3.2 * k; }
  } else if (si === 1) {
    if (e.c1 <= 0) { fan(e, 3 + ph, 0.8, sp, 11); e.c1 = 2.3 * k; }
    if (e.c2 <= 0) { e.cst = 0.7; e.c2 = (5.6 - ph * 0.5) * k; }
    if (ph >= 2 && e.c3 <= 0) { ringShot(e, 10, sp * 0.8, 9, rnd(0, 1)); e.c3 = 4 * k; }
  } else if (si === 2) {
    if (e.c1 <= 0) { ringShot(e, 12 + ph * 2, sp * 0.85, 10, rnd(0, 1)); e.c1 = 2.9 * k; }
    if (e.c2 <= 0) { fan(e, 7, 1.5, sp * 0.8, 10); e.c2 = 3.6 * k; }
    if (ph === 3 && e.c3 <= 0) { e.c3 = 7 * k; for (let i = 0; i < 4; i++) { const a = rnd(0, 6.283); spawnEnemy("bat", e.x + Math.cos(a) * 2.5, e.z + Math.sin(a) * 2.5); } }
  } else {
    if (e.c1 <= 0) { ringShot(e, 10 + ph * 2, sp * 0.85, 11, rnd(0, 1)); e.c1 = 3 * k; }
    if (e.c2 <= 0) { e.c2 = 3.6 * k; for (let i = 0; i < 2 + ph * 1; i++) marker(P.x + rnd(-3.5, 3.5), P.z + rnd(-3.5, 3.5), 1.1, 1.9, 22, false); }
    if (e.c3 <= 0) { fan(e, 5, 1.0, sp, 11); e.c3 = 2.6 * k; }
  }
}

function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i]; if (e.dead) { enemies[i] = enemies[enemies.length - 1]; enemies.pop(); continue; }
    e.t += dt; e.flash = Math.max(0, e.flash - dt);
    let dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (d > 32 && e.type !== "boss") { const [x, z] = ringPos(15); e.x = x; e.z = z; dx = P.x - x; dz = P.z - z; d = Math.hypot(dx, dz) || 1; }
    let sp = e.spd, mx = dx / d, mz = dz / d;
    switch (e.type) {
      case "bat": { const w = Math.sin(e.t * 5 + e.ph) * 0.8; const px = -mz, pz = mx; mx += px * w; mz += pz * w; break; }
      case "archer": {
        if (d > 8.5) { /* 靠近 */ } else if (d < 5.5) { mx = -mx; mz = -mz; } else { const px = -mz, pz = mx; mx = px * (Math.sin(e.ph) > 0 ? 1 : -1) * 0.5; mz = pz * (Math.sin(e.ph) > 0 ? 1 : -1) * 0.5; }
        e.cd -= dt; if (e.cd <= 0 && d < 12) { eShot(e.x, e.z, aimAt(e), bspd(), e.dmg * 0.9); e.cd = rnd(2.0, 3.0) / D().spawn; }
        break; }
      case "boar": {
        if (e.st === 0) { e.cd -= dt; sp *= 0.7; if (e.cd <= 0 && d < 9) { e.st = 1; e.st2 = 0.5; e.dx = mx; e.dz = mz; } }
        else if (e.st === 1) { e.st2 -= dt; sp = 0; e.flash = 0.05; if (e.st2 <= 0) { e.st = 2; e.st2 = 0.8; } }
        else { e.st2 -= dt; sp = e.spd * 3.6; mx = e.dx; mz = e.dz; if (e.st2 <= 0) { e.st = 0; e.cd = rnd(2.5, 4); } }
        break; }
      case "boss": bossAI(e, dt); sp = 0; break;
    }
    if (e.type !== "boss") {
      e.x += mx * sp * dt + e.kx * dt; e.z += mz * sp * dt + e.kz * dt; e.face = Math.atan2(mx, mz);
    } else { e.x += e.kx * dt * 0.2; e.z += e.kz * dt * 0.2; }
    const kd = Math.exp(-dt * 7); e.kx *= kd; e.kz *= kd;
    // 小怪互相挤开
    if (!e.big && e.cell >= 0) {
      query(e.x, e.z, e.r * 1.6);
      for (let q = 0; q < QB.length; q++) { const o = enemies[QB[q]]; if (!o || o === e || o.dead) continue; const ox = e.x - o.x, oz = e.z - o.z, od = ox * ox + oz * oz, rr = (e.r + o.r) * 0.85; if (od < rr * rr && od > 1e-4) { const m = Math.sqrt(od), push = ((rr - m) / m) * 0.5; e.x += ox * push * 0.5; e.z += oz * push * 0.5; } }
    }
    // 接触玩家
    if (P.inv <= 0 && P.dashT <= 0 && G.state === "play") { const cx = e.x - P.x, cz = e.z - P.z, rr = e.r + 0.42; if (cx * cx + cz * cz < rr * rr) hurtPlayer(e.dmg, e); }
  }
}

/* ================= 玩家受伤 / 武器 ================= */
function hurtPlayer(dmg, src) {
  if (P.inv > 0 || P.dashT > 0 || G.state !== "play") return;
  P.hp -= dmg * (D().dmg ?? 1) * (1 - P.armor); P.inv = 0.55; P.flash = 0.25; G.shake = Math.max(G.shake, 0.45); sfx.hurt(); vibrate(40); fx("#hurtfx");
  if (src && src.x !== undefined) { const dx = P.x - src.x, dz = P.z - src.z, d = Math.hypot(dx, dz) || 1; P.vx += (dx / d) * 4; P.vz += (dz / d) * 4; }
  if (P.hp <= 0) onDeath();
}
function onDeath() {
  if ((store.tal.revive || 0) > 0 && !P.revived) {
    P.revived = true; P.hp = Math.round(P.maxHp * 0.5); P.inv = 2.5; popText("涅槃重生！", "回复 50% 生命");
    for (const e of enemies) if (!e.dead && !e.big && Math.hypot(e.x - P.x, e.z - P.z) < 9) { e.dead = true; burst(e.x, e.z, 4, C_FIRE, 3, 3); }
    eBul.length = 0; ring(P.x, P.z, 0.5, 9, 0.6, 0xffb03a, 0.9, true); sfx.level(); vibrate([40, 30, 80]); return;
  }
  G.state = "dead"; G.deadT = 0; G.shown = false; G.ts = 0.3; audio.musicStop(); sfx.lose(); vibrate([60, 40, 120]); G.shake = 1.2; fx("#flash"); $("#hurtfx").classList.add("hold");
  burst(P.x, P.z, 24, [new THREE.Color("#3b6fe0"), new THREE.Color("#ffd166"), C_FIRE[3]], 5, 5, 0.22);
}
function nearest(k, maxD, from = null) { // 最近的 k 个敌人
  const out = [], md2 = maxD * maxD;
  for (const e of enemies) {
    if (e.dead) continue; const dx = e.x - P.x, dz = e.z - P.z, d2 = dx * dx + dz * dz; if (d2 > md2 || (from && from.has(e.id))) continue;
    let i = out.length; while (i > 0 && out[i - 1].d2 > d2) i--; if (i < k) { out.splice(i, 0, { e, d2 }); if (out.length > k) out.pop(); }
  }
  return out.map((o) => o.e);
}
function updateWeapons(dt) {
  const hs = P.haste, wt = P.wt;
  // 魔法飞弹
  if (P.w.bolt) {
    const L = WEAPONS.bolt.lv[P.w.bolt - 1]; wt.bolt = (wt.bolt ?? 0) - dt * hs;
    if (wt.bolt <= 0) {
      const tg = nearest(L.n, 15);
      if (tg.length) {
        wt.bolt = L.cd;
        for (let i = 0; i < L.n; i++) {
          const t = tg[i % tg.length], base = Math.atan2(t.x - P.x, t.z - P.z), off = tg.length >= L.n ? 0 : (i - (L.n - 1) / 2) * 0.16;
          if (pBul.length < 230) pBul.push({ x: P.x, z: P.z, vx: Math.sin(base + off) * 15, vz: Math.cos(base + off) * 15, dmg: L.dmg, pierce: L.pierce, life: 1.1, hits: [] });
        }
        sfx.shoot(); P.cast = 0.12;
      } else wt.bolt = 0.1;
    }
  }
  // 旋转飞刃
  if (P.w.blade) {
    const L = WEAPONS.blade.lv[P.w.blade - 1]; P.bladeAng += L.spd * dt * (0.85 + hs * 0.15);
    for (let b = 0; b < L.n; b++) {
      const a = P.bladeAng + (b / L.n) * 6.283, bx = P.x + Math.cos(a) * L.r, bz = P.z + Math.sin(a) * L.r;
      query(bx, bz, 1.1);
      for (let q = 0; q < QB.length; q++) { const e = enemies[QB[q]]; if (!e || e.dead) continue; const dx = e.x - bx, dz = e.z - bz, rr = e.r + 0.5; if (dx * dx + dz * dz < rr * rr && G.t - e.bt > 0.4) { e.bt = G.t; hurtEnemy(e, L.dmg, (dx / (Math.hypot(dx, dz) || 1)) * 2.2, (dz / (Math.hypot(dx, dz) || 1)) * 2.2); } }
      for (const e of enemies) { if (!e.big || e.dead) continue; const dx = e.x - bx, dz = e.z - bz, rr = e.r + 0.5; if (dx * dx + dz * dz < rr * rr && G.t - e.bt > 0.4) { e.bt = G.t; hurtEnemy(e, L.dmg); } }
    }
  }
  // 闪电链
  if (P.w.chain) {
    const L = WEAPONS.chain.lv[P.w.chain - 1]; wt.chain = (wt.chain ?? 0.5) - dt * hs;
    if (wt.chain <= 0) {
      const first = nearest(1, L.range)[0];
      if (first) {
        wt.chain = L.cd; const hit = new Set(); let cur = first, px = P.x, pz = P.z;
        for (let j = 0; j <= L.jumps && cur; j++) {
          hit.add(cur.id); bolt(px, pz, cur.x, cur.z); hurtEnemy(cur, L.dmg * (j === 0 ? 1 : 0.85), 0, 0, true); px = cur.x; pz = cur.z;
          let best = null, bd = 4.8 * 4.8; for (const e of enemies) { if (e.dead || hit.has(e.id)) continue; const dx = e.x - px, dz = e.z - pz, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = e; } }
          cur = best;
        }
        sfx.thunder();
      } else wt.chain = 0.2;
    }
  }
  // 冲击波
  if (P.w.nova) {
    const L = WEAPONS.nova.lv[P.w.nova - 1]; wt.nova = (wt.nova ?? 1) - dt * hs;
    if (wt.nova <= 0) {
      let any = false; for (const e of enemies) { if (!e.dead && Math.hypot(e.x - P.x, e.z - P.z) < L.r + 3) { any = true; break; } }
      if (any) {
        wt.nova = L.cd; ring(P.x, P.z, 0.4, L.r, 0.45, WEAPONS.nova.color, 0.85, true); sfx.nova();
        for (const e of enemies) { if (e.dead) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; if (d < L.r + e.r) hurtEnemy(e, L.dmg, (dx / d) * L.kb * (e.big ? 0.25 : 1), (dz / d) * L.kb * (e.big ? 0.25 : 1), true); }
        for (let i = eBul.length - 1; i >= 0; i--) if (Math.hypot(eBul[i].x - P.x, eBul[i].z - P.z) < L.r) { eBul.splice(i, 1); }
      } else wt.nova = 0.3;
    }
  }
  // 陨石术
  if (P.w.meteor) {
    const L = WEAPONS.meteor.lv[P.w.meteor - 1]; wt.meteor = (wt.meteor ?? 1.5) - dt * hs;
    if (wt.meteor <= 0) {
      const tg = nearest(Math.max(L.n, 6), 10).sort(() => Math.random() - 0.5);
      if (tg.length) { wt.meteor = L.cd; for (let i = 0; i < L.n; i++) { const t = tg[i % tg.length]; marker(t.x + rnd(-0.6, 0.6), t.z + rnd(-0.6, 0.6), 0.65, L.r, L.dmg, true); } } else wt.meteor = 0.3;
    }
  }
}
function updateMarkers(dt) {
  for (let i = markers.length - 1; i >= 0; i--) {
    const m = markers[i]; if (!m) continue; // 陨石砸死 Boss 时 bossDown 会清空 markers
    m.t -= dt;
    if (m.t <= 0) {
      markers.splice(i, 1); burst(m.x, m.z, 16, C_FIRE, 4, 4.5, 0.26, 0.6); ring(m.x, m.z, 0.3, m.r, 0.3, m.mine ? 0xff7a3d : 0xff4d4d, 0.9); sfx.meteor(); G.shake = Math.max(G.shake, 0.25);
      if (m.mine) { for (const e of enemies) { if (e.dead) continue; const dx = e.x - m.x, dz = e.z - m.z, d = Math.hypot(dx, dz) || 1; if (d < m.r + e.r) hurtEnemy(e, m.dmg, (dx / d) * 3, (dz / d) * 3, true); } }
      else if (P.inv <= 0 && P.dashT <= 0 && Math.hypot(P.x - m.x, P.z - m.z) < m.r + 0.35) hurtPlayer(m.dmg, m);
    }
  }
}
function updateBullets(dt) {
  // 玩家飞弹
  for (let i = pBul.length - 1; i >= 0; i--) {
    const b = pBul[i]; b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt; let dead = b.life <= 0;
    if (!dead) {
      query(b.x, b.z, 1.2);
      for (let q = 0; q < QB.length && !dead; q++) {
        const e = enemies[QB[q]]; if (!e || e.dead || b.hits.includes(e.id)) continue; const dx = e.x - b.x, dz = e.z - b.z, rr = e.r + 0.2;
        if (dx * dx + dz * dz < rr * rr) { b.hits.push(e.id); hurtEnemy(e, b.dmg, (b.vx / 15) * 1.4, (b.vz / 15) * 1.4); if (b.pierce-- <= 0) dead = true; }
      }
      if (!dead) for (const e of enemies) {
        if (!e.big || e.dead || b.hits.includes(e.id)) continue; const dx = e.x - b.x, dz = e.z - b.z, rr = e.r + 0.2;
        if (dx * dx + dz * dz < rr * rr) { b.hits.push(e.id); hurtEnemy(e, b.dmg, 0, 0); if (b.pierce-- <= 0) { dead = true; break; } }
      }
    }
    if (dead) { pBul[i] = pBul[pBul.length - 1]; pBul.pop(); }
  }
  // 敌人子弹
  for (let i = eBul.length - 1; i >= 0; i--) {
    const b = eBul[i]; b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
    let dead = b.life <= 0 || Math.hypot(b.x - P.x, b.z - P.z) > 30;
    if (!dead && P.inv <= 0 && P.dashT <= 0 && G.state === "play") { const dx = b.x - P.x, dz = b.z - P.z, rr = b.r + 0.35; if (dx * dx + dz * dz < rr * rr) { hurtPlayer(b.dmg, b); dead = true; } }
    if (dead) { eBul[i] = eBul[eBul.length - 1]; eBul.pop(); }
  }
}

/* ================= 宝石 / 道具 / 升级 ================= */
const GEMCOL = [new THREE.Color("#4aa8ff"), new THREE.Color("#4ade80"), new THREE.Color("#ff5a7a"), new THREE.Color("#ffd23f")];
let chainGem = 0, chainGemT = 0;
function updateGems(dt) {
  const mr = P.magnetR, mr2 = mr * mr;
  if (chainGemT > 0) { chainGemT -= dt; if (chainGemT <= 0) chainGem = 0; }
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i]; g.t += dt; const dx = P.x - g.x, dz = P.z - g.z, d2 = dx * dx + dz * dz;
    if (!g.fly && d2 < mr2) g.fly = true;
    if (g.fly) { const d = Math.sqrt(d2) || 1, sp = 11 + (1 - clamp(d / 8)) * 14; g.x += (dx / d) * sp * dt; g.z += (dz / d) * sp * dt; }
    if (d2 < 0.5) {
      gems[i] = gems[gems.length - 1]; gems.pop();
      if (g.k === 3) { G.coins += g.v; sfx.coin(); } else { chainGem++; chainGemT = 0.5; sfx.gem(chainGem); addXp(g.v); }
    }
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]; it.t += dt; it.obj.position.set(it.x, 0.9 + Math.sin(it.t * 4) * 0.14, it.z);
    const dx = P.x - it.x, dz = P.z - it.z;
    if (dx * dx + dz * dz < 1.1) {
      scene.remove(it.obj); items.splice(i, 1); sfx.pick(); vibrate(20);
      if (it.kind === "heal") { P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.3); popText("回复生命"); }
      else if (it.kind === "magnet") { for (const g of gems) g.fly = true; popText("磁铁", "吸取全部宝石"); }
      else if (it.kind === "bomb") { popText("炸弹！"); ring(P.x, P.z, 0.5, 13, 0.55, 0xffffff, 0.9, true); G.shake = 0.7; sfx.nova(); for (const e of enemies) if (!e.dead && Math.hypot(e.x - P.x, e.z - P.z) < 13) hurtEnemy(e, e.big ? 120 : 9999, 0, 0, true); eBul.length = 0; }
      else { G.pending++; popText("宝箱", "获得一次强化"); }
    }
  }
}
function addXp(v) {
  P.xp += v * P.xpMul;
  while (P.xp >= P.need) { P.xp -= P.need; P.lvl++; P.need = Math.round(8 + (P.lvl - 1) * 7 + (P.lvl - 1) ** 1.4); G.pending++; sfx.level(); ring(P.x, P.z, 0.5, 5, 0.6, 0x7fd8ff, 0.8, true); }
}
function genOptions() {
  const pool = [];
  for (const id in WEAPONS) { const l = P.w[id] || 0; if (l < WEAPONS[id].max) pool.push({ kind: "w", id, l, w: l ? 2.2 : Object.keys(P.w).length < 3 ? 3.2 : 1.4 }); }
  for (const id in PASSIVES) { const l = P.p[id] || 0; if (l < PASSIVES[id].max) pool.push({ kind: "p", id, l, w: l ? 1.6 : 1.2 }); }
  const out = [];
  while (out.length < 3 && pool.length) { let s = 0; for (const o of pool) s += o.w; let r = Math.random() * s, k = 0; for (; k < pool.length; k++) { r -= pool[k].w; if (r <= 0) break; } out.push(pool.splice(Math.min(k, pool.length - 1), 1)[0]); }
  if (!out.length) out.push({ kind: "heal" }, { kind: "gold" });
  return out;
}
let curOpts = [];
function openLevelUp() {
  G.state = "levelup"; audio.musicStop(); curOpts = genOptions(); renderCards(); show("#levelup"); $("#rerollN").textContent = G.rerolls; $("#rerollBtn").disabled = G.rerolls <= 0;
}
function renderCards() {
  $("#cards").innerHTML = curOpts.map((o, i) => {
    if (o.kind === "heal") return `<button class="card" data-i="${i}"><span class="ic">🍖</span><div><b>美味烤肉</b><small>回复 40% 生命</small></div></button>`;
    if (o.kind === "gold") return `<button class="card" data-i="${i}"><span class="ic">💰</span><div><b>一袋金币</b><small>获得 120 金币</small></div></button>`;
    const d = o.kind === "w" ? WEAPONS[o.id] : PASSIVES[o.id], info = o.kind === "w" ? d.info[o.l] : d.info, nw = o.kind === "w" && !o.l;
    const pips = Array.from({ length: d.max }, (_, k) => `<i class="${k <= o.l - 1 ? "on" : k === o.l ? "nx" : ""}"></i>`).join("");
    return `<button class="card${nw ? " new" : ""}" data-i="${i}"><span class="ic">${d.icon}</span><div><b>${d.name}${nw ? '<em>新</em>' : ` <em>Lv.${o.l + 1}</em>`}</b><small>${info}</small><span class="pips">${pips}</span></div></button>`;
  }).join("");
  $$("#cards .card").forEach((b) => b.addEventListener("click", () => chooseOpt(+b.dataset.i)));
}
function chooseOpt(i) {
  const o = curOpts[i]; if (!o) return;
  if (o.kind === "w") { P.w[o.id] = o.l + 1; if (!o.l) P.wt[o.id] = 0.3; }
  else if (o.kind === "p") { P.p[o.id] = o.l + 1; }
  else if (o.kind === "heal") P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.4);
  else G.coins += 120;
  recompute(); sfx.pickCard(); vibrate(15); G.pending--; show("#levelup", false); renderWeapons();
  if (G.pending > 0) { curOpts = genOptions(); renderCards(); show("#levelup"); } else { G.state = "play"; audio.ensure(); if (store.set.music) audio.musicStart(); }
}

/* ================= 主更新 ================= */
const input = { x: 0, z: 0 }, keys = {};
function update(rdt) {
  let dt = rdt * G.ts;
  if (G.hitstop > 0) { G.hitstop -= rdt; dt = 0; }
  if (G.state === "dead" || G.state === "win") {
    G.deadT += rdt; G.ts = G.state === "dead" ? 0.3 + 0.7 * clamp((G.deadT - 1.0) / 0.8) : 0.4 + 0.6 * clamp((G.deadT - 1.4) / 1);
    if (G.deadT > (G.state === "dead" ? 2.3 : 3.2) && !G.shown) { G.shown = true; showResult(); }
  }
  if (G.state === "play") {
    G.t += dt;
    // 移动
    let ix = input.x, iz = input.z; if (keys.a || keys.ArrowLeft) ix -= 1; if (keys.d || keys.ArrowRight) ix += 1; if (keys.w || keys.ArrowUp) iz -= 1; if (keys.s || keys.ArrowDown) iz += 1;
    const im = Math.hypot(ix, iz); if (im > 1) { ix /= im; iz /= im; }
    const spd = 4.3 * P.speedMul;
    if (P.dashT > 0) { P.dashT -= dt; P.x += P.dashX * 17 * dt; P.z += P.dashZ * 17 * dt; if (Math.random() < 0.6) spark(P.x, 0.8, P.z, rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1), 0.3, 0.14, new THREE.Color("#7fd8ff"), 0); }
    else { P.vx += (ix * spd - P.vx) * Math.min(1, dt * 14); P.vz += (iz * spd - P.vz) * Math.min(1, dt * 14); P.x += P.vx * dt; P.z += P.vz * dt; }
    if (im > 0.1) P.face = Math.atan2(ix, iz);
    P.inv = Math.max(0, P.inv - dt); P.dashCd = Math.max(0, P.dashCd - dt); P.flash = Math.max(0, P.flash - dt); P.cast = Math.max(0, (P.cast || 0) - dt);
    if (P.regen > 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + P.regen * dt);
    director(dt); buildGrid(); updateWeapons(dt); updateEnemies(dt); updateBullets(dt); updateMarkers(dt); updateGems(dt);
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
    if (G.pending > 0 && G.state === "play") openLevelUp();
  } else if (G.state === "dead" || G.state === "win") {
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
    if (G.state === "win") { buildGrid(); updateGems(dt); updateMarkers(dt); }
  }
}
function dash() {
  if (G.state !== "play" || G.paused || P.dashCd > 0) return;
  let dx = input.x, dz = input.z; if (keys.a || keys.ArrowLeft) dx -= 1; if (keys.d || keys.ArrowRight) dx += 1; if (keys.w || keys.ArrowUp) dz -= 1; if (keys.s || keys.ArrowDown) dz += 1;
  const m = Math.hypot(dx, dz); if (m < 0.1) { dx = Math.sin(P.face); dz = Math.cos(P.face); } else { dx /= m; dz /= m; }
  P.dashX = dx; P.dashZ = dz; P.dashT = 0.2; P.dashCd = 3.2; P.inv = Math.max(P.inv, 0.35); sfx.dash(); vibrate(15);
}

/* ================= 渲染：把游戏状态写进各个 InstancedMesh ================= */
const markerPool = Array.from({ length: 24 }, () => {
  const g = new THREE.Group(), disc = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), basic(0xff4d4d, { transparent: true, opacity: 0.22, depthWrite: false })), edge = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), basic(0xff4d4d, { transparent: true, opacity: 0.9, depthWrite: false }));
  g.add(disc, edge); g.visible = false; g.position.y = 0.05; scene.add(g); return { g, disc, edge };
});
const EB_COL = [new THREE.Color("#ff4d6d"), new THREE.Color("#ffb03a")];
function renderWorld(rdt) {
  const dt = rdt;
  // 相机
  cam.x += (P.x - cam.x) * Math.min(1, dt * 7); cam.z += (P.z - cam.z) * Math.min(1, dt * 7);
  G.shake = Math.max(0, G.shake - rdt * 2.4); const sh = G.shake * G.shake * 0.5;
  let zoom = 0; if (G.state === "dead") zoom = easeOut(clamp(G.deadT / 0.9));
  camera.position.set(cam.x + rnd(-sh, sh), CAM_Y - 3.5 * zoom, cam.z + CAM_Z - 2.2 * zoom + rnd(-sh, sh)); camera.lookAt(cam.x, 0, cam.z - 1.2);
  ground.position.set(cam.x, 0, cam.z); if (groundMat.map) groundMat.map.offset.set(cam.x / TILE, -cam.z / TILE);
  updateDecor();
  // 玩家
  P.bob += rdt * (Math.hypot(P.vx, P.vz) > 0.3 || G.state === "home" ? 11 : 3);
  const moving = Math.hypot(P.vx, P.vz) / 4.3;
  playerRoot.position.set(P.x, 0, P.z);
  let ra = playerRoot.rotation.y, da = P.face - ra; da = Math.atan2(Math.sin(da), Math.cos(da)); playerRoot.rotation.y = ra + da * Math.min(1, rdt * 14);
  playerBody.position.y = Math.abs(Math.sin(P.bob)) * 0.09 * (moving > 0.1 || G.state === "home" ? 1 : 0.3);
  playerBody.rotation.x = 0.12 * Math.min(1, moving) + (G.state === "dead" ? clamp(G.deadT * 3, 0, 1.5) : 0);
  playerBody.rotation.z = Math.sin(P.bob * 0.5) * 0.04 * moving;
  const os = 1 + Math.sin(performance.now() / 160) * 0.12 + (P.cast > 0 ? 0.5 : 0); orb.scale.setScalar(os);
  playerRoot.visible = G.state !== "dead" || G.deadT < 2.4; if (P.inv > 0 && G.state === "play") playerRoot.visible = Math.floor(P.inv * 18) % 2 === 0 || P.dashT > 0;
  aura.position.set(P.x, 2, P.z);
  // 敌人
  const cnt = {}; for (const t in mob) cnt[t] = 0; let sc = 0;
  shadowMesh.setMatrixAt(sc++, dummyShadow(P.x, P.z, 0.7));
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i]; if (e.dead) continue; const m = mob[e.type]; let n = cnt[e.type]; if (n >= MOB_CAP[e.type]) continue; cnt[e.type] = n + 1;
    const grow = Math.min(1, e.t * 4), s = grow * (e.type === "boss" ? 1 + e.flash * 0.3 : 1 + e.flash * 0.5);
    let y = 0, sy = 1, sxz = 1, roll = 0;
    if (e.type === "slime") { const b = Math.sin(e.t * 6 + e.ph); y = Math.abs(b) * 0.14; sy = 1 + b * 0.12; sxz = 1 - b * 0.07; }
    else if (e.type === "bat") { y = 0.25 + Math.sin(e.t * 4 + e.ph) * 0.18; roll = Math.sin(e.t * 22 + e.ph) * 0.45; }
    else if (e.type === "boss") { y = Math.abs(Math.sin(e.t * 2)) * 0.1; if (e.cst > 0) sy = 0.88; }
    else { y = Math.abs(Math.sin(e.t * 8 + e.ph)) * 0.07; roll = Math.sin(e.t * 8 + e.ph) * 0.05; if (e.type === "boar" && e.st === 1) { sy = 0.85; } }
    dummy.position.set(e.x, y, e.z); dummy.rotation.set(0, e.face, roll); dummy.scale.set(s * sxz, s * sy, s * sxz); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix);
    tmpCol.setScalar(1 + e.flash * 9); m.setColorAt(n, tmpCol);
    if (sc < 418) shadowMesh.setMatrixAt(sc++, dummyShadow(e.x, e.z, e.r * (e.type === "bat" ? 0.7 : 1.25)));
  }
  for (const t in mob) { mob[t].count = cnt[t]; mob[t].instanceMatrix.needsUpdate = true; if (mob[t].instanceColor) mob[t].instanceColor.needsUpdate = true; }
  shadowMesh.count = sc; shadowMesh.instanceMatrix.needsUpdate = true;
  // 玩家飞弹 / 敌人子弹 / 飞刃
  let n = 0; const bc = new THREE.Color(WEAPONS.bolt.color);
  for (const b of pBul) { dummy.position.set(b.x, 0.95, b.z); dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0); dummy.scale.set(0.8, 0.8, 2.0); dummy.updateMatrix(); pbMesh.setMatrixAt(n, dummy.matrix); pbMesh.setColorAt(n++, bc); }
  pbMesh.count = n; pbMesh.instanceMatrix.needsUpdate = true; if (pbMesh.instanceColor) pbMesh.instanceColor.needsUpdate = true;
  n = 0; for (const b of eBul) { const s = b.r / 0.24; dummy.position.set(b.x, 0.9, b.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s * (1 + Math.sin(performance.now() / 70 + b.x) * 0.1)); dummy.updateMatrix(); ebMesh.setMatrixAt(n, dummy.matrix); ebMesh.setColorAt(n++, EB_COL[b.col || 0]); }
  ebMesh.count = n; ebMesh.instanceMatrix.needsUpdate = true; if (ebMesh.instanceColor) ebMesh.instanceColor.needsUpdate = true;
  n = 0; if (P.w.blade && (G.state === "play" || G.state === "levelup")) {
    const L = WEAPONS.blade.lv[P.w.blade - 1], gc = new THREE.Color(WEAPONS.blade.color);
    for (let b = 0; b < L.n; b++) { const a = P.bladeAng + (b / L.n) * 6.283; dummy.position.set(P.x + Math.cos(a) * L.r, 0.9, P.z + Math.sin(a) * L.r); dummy.rotation.set(0, -a + Math.PI, 0); dummy.scale.set(1.2, 1, 1.25); dummy.updateMatrix(); bladeMesh.setMatrixAt(n, dummy.matrix); bladeMesh.setColorAt(n++, gc); }
  }
  bladeMesh.count = n; bladeMesh.instanceMatrix.needsUpdate = true; if (bladeMesh.instanceColor) bladeMesh.instanceColor.needsUpdate = true;
  // 宝石
  n = 0; for (const g of gems) { dummy.position.set(g.x, 0.38 + Math.sin(g.t * 4) * 0.07, g.z); dummy.rotation.set(0, g.t * 3, 0); const s = g.k === 2 ? 1.5 : g.k === 1 ? 1.15 : 1; dummy.scale.set(s, s, g.k === 3 ? 0.35 : s); dummy.updateMatrix(); gemMesh.setMatrixAt(n, dummy.matrix); gemMesh.setColorAt(n++, GEMCOL[g.k]); }
  gemMesh.count = n; gemMesh.instanceMatrix.needsUpdate = true; if (gemMesh.instanceColor) gemMesh.instanceColor.needsUpdate = true;
  // 粒子
  if (!G.paused) for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= rdt; if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; } p.x += p.vx * rdt; p.y += p.vy * rdt; p.z += p.vz * rdt; p.vy -= p.g * rdt; if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.3; } }
  n = 0; for (const p of parts) { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.life * 5, p.life * 3, 0); dummy.scale.setScalar(p.s * (p.life / p.max)); dummy.updateMatrix(); partMesh.setMatrixAt(n, dummy.matrix); partMesh.setColorAt(n++, p.col); }
  partMesh.count = n; partMesh.instanceMatrix.needsUpdate = true; if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  // 环形特效 / 闪电 / 陨石预警
  for (const f of fxRings) { if (!f.m.visible) continue; f.t += rdt; const k = f.t / f.max; if (k >= 1) { f.m.visible = false; continue; } if (f.follow) f.m.position.set(P.x, 0.06, P.z); const r = f.r0 + (f.r1 - f.r0) * easeOut(k); f.m.scale.set(r, 1, r); f.m.material.opacity = f.op * (1 - k); }
  for (const f of fxBolts) if (f.m.visible) { f.t -= rdt; if (f.t <= 0) f.m.visible = false; }
  for (let i = 0; i < markerPool.length; i++) {
    const mk = markerPool[i], m = markers[i]; if (!m) { mk.g.visible = false; continue; }
    const k = 1 - m.t / m.max; mk.g.visible = true; mk.g.position.set(m.x, 0.05, m.z); mk.g.scale.set(m.r, 1, m.r); mk.disc.material.opacity = 0.15 + k * 0.3; mk.edge.material.opacity = 0.5 + 0.5 * Math.sin(k * 30);
    const c = m.mine ? 0xff7a3d : 0xff3d3d; mk.disc.material.color.setHex(c); mk.edge.material.color.setHex(c);
  }
  renderer.render(scene, camera);
}
const dsM = new THREE.Matrix4(), dsV = new THREE.Vector3(), dsQ = new THREE.Quaternion(), dsS = new THREE.Vector3();
function dummyShadow(x, z, r) { dsV.set(x, 0.03, z); dsS.set(r, 1, r); dsM.compose(dsV, dsQ, dsS); return dsM; }

/* ================= HUD / UI ================= */
const el = { timer: $("#timer"), hp: $("#hpFill"), hpT: $("#hpText"), xp: $("#xpFill"), lvl: $("#lvl"), kills: $("#kills"), coins: $("#coinsHud"), boss: $("#bossFill"), dash: $("#dashBtn") };
let hc = {};
const sT = (k, node, v) => { if (hc[k] !== v) { hc[k] = v; node.textContent = v; } };
const sW = (k, node, v) => { if (hc[k] !== v) { hc[k] = v; node.style.width = v; } };
function updateHud(force) {
  if (force) hc = {};
  sT("t", el.timer, mmss(G.t)); sW("hp", el.hp, `${clamp(P.hp / P.maxHp) * 100}%`); sT("hpt", el.hpT, `${Math.max(0, Math.ceil(P.hp))}/${P.maxHp}`);
  sW("xp", el.xp, `${clamp(P.xp / P.need) * 100}%`); sT("lvl", el.lvl, `Lv.${P.lvl}`); sT("k", el.kills, `☠ ${fmt(G.kills)}`); sT("c", el.coins, fmt(G.coins));
  if (G.boss) sW("boss", el.boss, `${clamp(G.boss.hp / G.boss.maxHp) * 100}%`);
  const cd = P.dashCd > 0 ? Math.round((1 - P.dashCd / 3.2) * 100) : 100; if (hc.cd !== cd) { hc.cd = cd; el.dash.style.setProperty("--cd", cd + "%"); el.dash.classList.toggle("ready", cd >= 100); }
}
function renderWeapons() {
  const a = Object.keys(P.w).map((id) => `<span title="${WEAPONS[id].name}">${WEAPONS[id].icon}<b>${P.w[id]}</b></span>`), b = Object.keys(P.p).map((id) => `<span class="p" title="${PASSIVES[id].name}">${PASSIVES[id].icon}<b>${P.p[id]}</b></span>`);
  $("#wlist").innerHTML = a.join("") + b.join("");
}
function popText(t, sub = "") { const p = $("#pop"); p.innerHTML = `${t}${sub ? `<small>${sub}</small>` : ""}`; p.classList.remove("show"); void p.offsetWidth; p.classList.add("show"); }
function fx(id) { const f = $(id); f.classList.remove("on"); void f.offsetWidth; f.classList.add("on"); }
function show(id, on = true) { $(id).hidden = !on; }
function setSegs() {
  $$("#diffSeg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.d === store.set.diff))); $("#diffDesc").textContent = D().desc;
  $$("#joySeg button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.j === store.set.joy)));
  $$("#qualSeg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.q === store.set.quality)));
  $$("[data-set]").forEach((c) => { c.checked = !!store.set[c.dataset.set]; });
}
function homeInfo() {
  const S = STAGES[stageI], b = store.best[`${stageI}_${store.set.diff}`];
  $("#stageRow").innerHTML = STAGES.map((s, i) => `<button class="chip${i === stageI ? " sel" : ""}${i > store.clear ? " lock" : ""}" data-i="${i}">${i > store.clear ? "🔒" : ["🌿", "🏜️", "❄️", "🌋"][i]}<small>${s.name}</small></button>`).join("");
  $$("#stageRow .chip").forEach((c) => c.addEventListener("click", () => { const i = +c.dataset.i; if (i > store.clear) { toast(`通关「${STAGES[i - 1].name}」后解锁`); return; } sfx.click(); store.stage = i; save(); setStage(i); homeInfo(); }));
  $("#stageName").textContent = S.name; $("#stageDesc").textContent = S.desc;
  $("#bestTxt").textContent = b ? `最长存活 ${mmss(b.t)}${b.win ? " · 已通关" : ""}` : "还没有记录，出发吧！";
  $("#diffBadge").textContent = D().name; $("#goldTxt").textContent = fmt(gold());
}

/* ---------- 天赋 ---------- */
function renderTalents() {
  $("#tGold").textContent = fmt(gold());
  $("#tList").innerHTML = Object.keys(TALENTS).map((id) => {
    const T = TALENTS[id], l = store.tal[id] || 0, max = l >= T.max, cost = T.cost(l);
    return `<div class="trow"><span class="ic">${T.icon}</span><div class="tt"><b>${T.name} <em>${l}/${T.max}</em></b><small>${max ? "已满级" : T.info(l)}</small></div><button class="btn buy" data-id="${id}" ${max || gold() < cost ? "disabled" : ""}>${max ? "MAX" : `<i class="coin" aria-hidden="true"></i> ${fmt(cost)}`}</button></div>`;
  }).join("");
  $$("#tList .buy").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.id, T = TALENTS[id], l = store.tal[id] || 0, c = T.cost(l); if (l >= T.max || gold() < c) return;
    store.bank.spent = (store.bank.spent || 0) + c; store.tal[id] = l + 1; save(); sfx.buy(); vibrate(15); renderTalents(); homeInfo();
  }));
}

/* ---------- 开始 / 暂停 / 结束 ---------- */
function resetRun() {
  for (const e of enemies) e.dead = true; enemies.length = 0; pBul.length = eBul.length = gems.length = markers.length = timers.length = parts.length = 0;
  for (const it of items) scene.remove(it.obj); items.length = 0;
  Object.assign(G, { state: "play", paused: false, t: 0, kills: 0, coins: 0, shake: 0, ts: 1, deadT: 0, shown: false, win: false, spawnAcc: 0, pending: 0, rerolls: 2, eliteIdx: 0, bossSpawned: false, bossWarn: 0, nextSwarm: 28, ringDone: 0, boss: null, hitstop: 0 });
  Object.assign(P, { x: 0, z: 0, vx: 0, vz: 0, face: Math.PI, lvl: 1, xp: 0, need: 8, w: { bolt: 1 }, p: {}, wt: {}, inv: 1, dashT: 0, dashCd: 0, flash: 0, bladeAng: 0, revived: false, cast: 0 });
  recompute(); P.hp = P.maxHp; cam.x = cam.z = 0; chainGem = 0; $("#hurtfx").classList.remove("hold"); $("#warn").hidden = true; $("#bossBar").hidden = true;
}
function startGame() {
  setStage(store.stage); resetRun(); layout(); store.runs++; save();
  ["#home", "#result", "#pause", "#talents", "#levelup"].forEach((s) => show(s, false)); show("#hud");
  renderWeapons(); updateHud(true); audio.ensure(); audio.setIntensity(0); sfx.start(); if (store.set.music) audio.musicStart();
  popText(STAGES[stageI].name, "坚持到 Boss 出现并击败它");
  if (!store.seen) { store.seen = true; save(); G.paused = true; audio.musicStop(); show("#tip"); }
}
function setPaused(v) {
  if (G.state !== "play" && G.state !== "levelup") return;
  if (G.state === "levelup") return;
  G.paused = v; show("#pause", v);
  if (v) { audio.musicStop(); $("#pauseInfo").textContent = `${mmss(G.t)} · 击杀 ${fmt(G.kills)} · Lv.${P.lvl}`; save(); } else { audio.ensure(); if (store.set.music) audio.musicStart(); }
}
function quitToHome() {
  G.state = "home"; G.paused = false; G.ts = 1; audio.musicStop(); $("#hurtfx").classList.remove("hold");
  for (const e of enemies) e.dead = true; enemies.length = 0; pBul.length = eBul.length = gems.length = markers.length = parts.length = 0; for (const it of items) scene.remove(it.obj); items.length = 0;
  ["#hud", "#pause", "#result", "#levelup", "#talents"].forEach((s) => show(s, false)); show("#home");
  P.x = P.z = 0; P.face = Math.PI; P.vx = P.vz = 0; P.w = {}; P.cast = 0; playerRoot.visible = true; cam.x = cam.z = 0; setStage(store.stage); homeInfo();
}
function showResult() {
  const win = G.win, df = D(), si = stageI, key = `${si}_${df.id}`;
  const got = Math.floor((G.kills * 0.4 + G.t / 5 + (win ? 120 + 70 * si : 0)) * P.goldMul) + Math.floor(G.coins * P.goldMul);
  store.bank.earned = (store.bank.earned || 0) + got; let unlock = ""; const prev = store.best[key];
  if (!prev || G.t > prev.t || (win && !prev.win)) store.best[key] = { t: Math.round(G.t), win: win || (prev && prev.win) || false };
  if (win && store.clear <= si && si < STAGES.length - 1) { store.clear = si + 1; unlock = `🔓 解锁新场景：${STAGES[si + 1].name}`; } else if (win && si === STAGES.length - 1) unlock = "🏆 所有场景已通关！";
  save();
  $("#rBadge").textContent = win ? "🏆 胜利" : "💀 倒下了"; $("#rTitle").textContent = win ? `击败了${STAGES[si].boss}` : (G.boss ? `倒在了${STAGES[si].boss}手下` : `坚持了 ${mmss(G.t)}`);
  $("#rStats").innerHTML = `<div><b>${mmss(G.t)}</b><small>存活时间</small></div><div><b>${fmt(G.kills)}</b><small>击杀</small></div><div><b>Lv.${P.lvl}</b><small>等级</small></div>`;
  $("#rGold").innerHTML = `<i class="coin" aria-hidden="true"></i> 金币 +${fmt(got)} <small>（钱包 ${fmt(gold())}）</small>`; $("#rUnlock").textContent = unlock;
  show("#hud", false); show("#levelup", false); show("#result");
  const panel = $("#result .panel"); panel.classList.remove("in"); void panel.offsetWidth; panel.classList.add("in");
  if (win) { sfx.win(); confetti(); }
}
function confetti() {
  const box = $("#confetti"); box.innerHTML = ""; const cols = ["#ffd23f", "#ff2e88", "#19e6ff", "#7a4dff", "#4ade80"];
  for (let i = 0; i < 40; i++) { const s = document.createElement("i"); s.style.cssText = `left:${rnd(0, 100)}%;background:${pick(cols)};animation-delay:${rnd(0, 0.6).toFixed(2)}s;animation-duration:${rnd(1.6, 2.8).toFixed(2)}s`; box.append(s); }
  setTimeout(() => (box.innerHTML = ""), 3600);
}
function share() {
  const text = `我在「荒野幸存者」的${STAGES[stageI].name}（${D().name}）${G.win ? "击败了 Boss" : `坚持了 ${mmss(G.t)}`}，击杀 ${fmt(G.kills)}，Lv.${P.lvl}！`;
  if (navigator.share) navigator.share({ title: "荒野幸存者", text }).catch(() => {}); else navigator.clipboard?.writeText(text).then(() => toast("已复制战绩"), () => toast(text));
}

/* ---------- 事件 ---------- */
const on = (s, ev, fn) => $(s).addEventListener(ev, fn);
const press = (s, fn) => on(s, "click", (e) => { sfx.click(); fn(e); });
press("#playBtn", startGame); press("#againBtn", startGame); press("#rHome", quitToHome); press("#restartBtn", startGame); press("#quitBtn", quitToHome); press("#shareBtn", share);
press("#setBtn", () => { setSegs(); renderData(); show("#settings"); }); press("#pauseSet", () => { setSegs(); renderData(); show("#settings"); }); press("#setDone", () => { show("#settings", false); homeInfo(); });
press("#talentBtn", () => { renderTalents(); show("#talents"); }); press("#rTalentBtn", () => { renderTalents(); show("#talents"); }); press("#tClose", () => { show("#talents", false); homeInfo(); });
press("#pauseBtn", () => setPaused(true)); press("#resumeBtn", () => setPaused(false)); press("#tipOk", () => { show("#tip", false); setPaused(false); });
press("#rerollBtn", () => { if (G.rerolls <= 0) return; G.rerolls--; curOpts = genOptions(); renderCards(); $("#rerollN").textContent = G.rerolls; $("#rerollBtn").disabled = G.rerolls <= 0; });
press("#themeBtn", () => { store.set.theme = darkNow ? "light" : "dark"; save(); applyTheme(); });
$$("#themeSeg button").forEach((b) => b.addEventListener("click", () => { store.set.theme = b.dataset.th; save(); applyTheme(); sfx.click(); }));
$$("#diffSeg button").forEach((b) => b.addEventListener("click", () => { store.set.diff = b.dataset.d; save(); setSegs(); homeInfo(); sfx.click(); }));
$$("#joySeg button").forEach((b) => b.addEventListener("click", () => { store.set.joy = +b.dataset.j; save(); setSegs(); applyJoy(); sfx.click(); }));
$$("#qualSeg button").forEach((b) => b.addEventListener("click", () => { store.set.quality = b.dataset.q; save(); setSegs(); layout(); sfx.click(); toast(b.dataset.q === "low" ? "省电模式已开启" : "高清画质（抗锯齿需重新打开应用生效）"); }));
$$("[data-set]").forEach((c) => c.addEventListener("change", () => {
  store.set[c.dataset.set] = c.checked; save(); audio.ensure();
  if (c.dataset.set === "music") { if (c.checked && G.state === "play" && !G.paused) audio.musicStart(); else audio.musicStop(); }
  if (c.dataset.set === "vib" && c.checked) vibrate(30); sfx.click();
}));
press("#resetBtn", () => { if (confirm("清除最高记录？（金币、天赋和已解锁的场景保留）" + syncWarn())) { store.best = {}; save(); homeInfo(); toast("已清除"); } });

/* ---------- 数据：WebDAV 多设备同步 / 持久化存储 / 备份 ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function syncWarn() { return Sync.account() ? "\n已开启同步，其他设备也会受影响。" : ""; }
function renderSync() {
  const a = Sync.account(), box = $("#syncBox");
  if (!a) {
    box.innerHTML = `<div class="set"><div class="sync-intro"><b>多设备同步（WebDAV）</b><small class="muted small">填上你自己的 WebDAV，手机、平板、电脑之间同步金币、天赋、解锁场景和最高记录。每台设备填一次，账号只存在这台设备上。</small></div>
      <form id="syncForm" class="sync-form">
        <label class="wide">WebDAV 文件夹地址<input id="dUrl" type="url" inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" placeholder="https://dav.example.com/huangye/" required></label>
        <label>用户名<input id="dUser" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
        <label>密码<input id="dPass" type="password" autocomplete="current-password" required></label>
        <div class="wide"><button class="btn sm" id="dLogin">连接并同步</button></div>
      </form></div>`;
    $("#syncForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("#dLogin"); btn.disabled = true; btn.textContent = "连接中…";
      try { await Sync.login($("#dUrl").value.trim(), $("#dUser").value.trim(), $("#dPass").value); toast("已连接，存档同步完成"); renderSync(); refreshAfterSync(); }
      catch (err) { toast(err.message || "连接失败"); btn.disabled = false; btn.textContent = "连接并同步"; }
    });
  } else {
    box.innerHTML = `<div class="set"><span>多设备同步（WebDAV）<small class="muted small" style="display:block">${esc(a.user)} · ${esc(a.url)}</small><small class="sync-state" id="syncState"></small></span>
      <div class="row tight"><button class="btn sm" id="dNow">立即同步</button><button class="btn sm" id="dOut">退出</button></div></div>`;
    $("#dNow").addEventListener("click", () => Sync.syncNow().then(() => { toast("同步完成"); refreshAfterSync(); }).catch((err) => toast(err.message)));
    $("#dOut").addEventListener("click", () => { if (!confirm("退出后这台设备不再同步，本机存档保留。确定退出？")) return; Sync.logout(); toast("已退出同步"); renderSync(); });
  }
  drawSyncState();
}
function syncStateText() {
  const st = Sync.status(), a = Sync.account();
  if (st.state === "syncing") return ["", "同步中…"];
  if (st.state === "error") return ["error", st.msg || "同步失败"];
  if (st.state === "offline") return ["offline", st.msg || "离线"];
  if (!a || !a.lastSync) return ["", "还没有同步过"];
  const d = new Date(a.lastSync);
  return ["ok", `上次同步 ${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}${a.dirty ? "，有改动等待上传" : ""}`];
}
function drawSyncState() {
  const a = Sync.account(), st = Sync.status(), btn = $("#syncBtn");
  btn.hidden = !a;
  btn.classList.toggle("spin", st.state === "syncing");
  btn.dataset.state = st.state === "error" ? "error" : st.state === "offline" ? "offline" : a && a.lastSync ? "ok" : "";
  const el = $("#syncState");
  if (el) { const [cls, t] = syncStateText(); el.className = "sync-state " + cls; el.textContent = t; }
}
function drawPersist(on) {
  const el = $("#persistState"), btn = $("#persistBtn");
  if (on === null) { el.textContent = "这个浏览器不支持"; btn.hidden = true; return; }
  el.textContent = on ? "已开启，存档不会被浏览器自动清除" : "未开启，浏览器空间紧张时可能清掉存档"; btn.hidden = !!on;
}
function renderData() { renderSync(); Sync.persisted().then(drawPersist); }
// 别的设备的改动合并进来：游戏中不打扰，在首页 / 设置 / 天赋页时刷新
function refreshAfterSync() {
  stageI = Math.min(store.stage, store.clear);
  if (G.state === "home") { setStage(stageI); homeInfo(); }
  if (!$("#settings").hidden) setSegs();
  if (!$("#talents").hidden) renderTalents();
  recompute();
}
Sync.on("status", drawSyncState);
Sync.on("applied", () => { refreshAfterSync(); if (!$("#settings").hidden && !document.activeElement?.closest?.("#syncForm")) renderSync(); });
on("#syncBtn", "click", () => {
  if (Sync.status().state === "error") { setSegs(); renderData(); show("#settings"); return; }
  Sync.syncNow().then(() => toast("同步完成")).catch((err) => toast(err.message));
});
on("#persistBtn", "click", async () => { const ok = await Sync.requestPersist(); drawPersist(ok); if (!ok) toast("浏览器暂未批准，常玩一段时间或装到桌面后更容易获批"); });
on("#expBtn", "click", () => {
  const { seen, ...rest } = store;
  const blob = new Blob([JSON.stringify({ app: "huangye", v: 1, at: new Date().toISOString(), ...rest }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `huangye-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
on("#impBtn", "click", () => $("#impFile").click());
on("#impFile", "change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || d.app !== "huangye") throw new Error("这不是荒野幸存者的存档文件");
    if (!confirm("导入会替换现在的金币、天赋、解锁场景和最高记录。确定导入？" + syncWarn())) return;
    const n = normalize(d);
    SYNC.reset();   // 导入替换：早于现在的数据在所有设备上作废
    Object.assign(store.set, n.set); store.bank = n.bank; store.tal = n.tal; store.clear = n.clear; store.best = n.best; store.stage = Math.min(n.stage, n.clear);
    save(); applyTheme(); refreshAfterSync(); setSegs(); toast("存档已导入");
  } catch (err) { toast(err.message || "导入失败：文件格式不对"); }
});

/* ---------- 浮动摇杆：手指按在屏幕任意位置就出现，一根手指边走边打 ---------- */
const joyEl = $("#joy"), knobEl = $("#knob");
let joyId = null, jox = 0, joy0 = 0, JR = 56;
function applyJoy() { JR = 56 * store.set.joy; joyEl.style.setProperty("--jr", JR * 2 + "px"); knobEl.style.setProperty("--kr", JR * 0.8 + "px"); }
canvas.addEventListener("pointerdown", (e) => {
  if (joyId !== null || (G.state !== "play" && G.state !== "home") || G.paused) return; if (G.state === "home") return;
  joyId = e.pointerId; jox = e.clientX; joy0 = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch {}
  joyEl.style.left = jox + "px"; joyEl.style.top = joy0 + "px"; knobEl.style.left = jox + "px"; knobEl.style.top = joy0 + "px"; joyEl.hidden = knobEl.hidden = false;
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerId !== joyId) return;
  let dx = e.clientX - jox, dy = e.clientY - joy0; const l = Math.hypot(dx, dy);
  if (l > JR) { // 手指拖出范围时，摇杆底座跟着走，不用回拉
    const k = (l - JR) / l; jox += dx * k; joy0 += dy * k; dx = e.clientX - jox; dy = e.clientY - joy0; joyEl.style.left = jox + "px"; joyEl.style.top = joy0 + "px";
  }
  const m = Math.min(1, Math.hypot(dx, dy) / JR), a = Math.atan2(dy, dx), dead = 0.12;
  const mag = m < dead ? 0 : (m - dead) / (1 - dead); input.x = Math.cos(a) * mag; input.z = Math.sin(a) * mag;
  knobEl.style.left = jox + Math.cos(a) * Math.min(Math.hypot(dx, dy), JR) + "px"; knobEl.style.top = joy0 + Math.sin(a) * Math.min(Math.hypot(dx, dy), JR) + "px";
});
const endJoy = (e) => { if (e.pointerId !== joyId) return; joyId = null; input.x = input.z = 0; joyEl.hidden = knobEl.hidden = true; };
canvas.addEventListener("pointerup", endJoy); canvas.addEventListener("pointercancel", endJoy);
on("#dashBtn", "pointerdown", (e) => { e.preventDefault(); dash(); });
addEventListener("keydown", (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = true;
  if (k === " " || k === "Shift") { dash(); e.preventDefault(); }
  if (k === "Escape" || k === "p") setPaused(!G.paused);
  if (k === "Enter" && !$("#home").hidden) startGame();
  if (G.state === "levelup" && ["1", "2", "3"].includes(k)) chooseOpt(+k - 1);
});
addEventListener("keyup", (e) => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
// 切后台自动暂停（回来后点「继续」会重建音频）
function autoPause() { save(); if (G.state === "play" && !G.paused) setPaused(true); }
document.addEventListener("visibilitychange", () => { if (document.hidden) autoPause(); });
addEventListener("pagehide", autoPause);
document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("gesturestart", (e) => e.preventDefault());

/* ---------- PWA 安装 ---------- */
let deferred = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; $("#installBtn").hidden = false; });
on("#installBtn", "click", async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $("#installBtn").hidden = true; });
addEventListener("appinstalled", () => { $("#installBtn").hidden = true; toast("已安装到桌面"); });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

/* ================= 主循环 ================= */
let last = performance.now(), frameN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); last = now;
  if (document.hidden) return;
  if (G.state === "home") { P.z -= 2.4 * rdt; P.face = Math.PI; P.vz = -2.4; G.t += rdt; }
  else if (!G.paused && G.state !== "levelup") update(rdt);
  else if (G.state === "levelup") { /* 选择升级时画面静止 */ }
  if (G.state === "play" || G.state === "dead" || G.state === "win") { if (!G.paused && (++frameN & 3) === 0) updateHud(); }
  renderWorld(G.paused || G.state === "levelup" ? 0 : rdt);
}

/* ================= 启动 ================= */
stageI = Math.min(store.stage, store.clear); store.stage = stageI;
applyTheme(); layout(); applyJoy(); setSegs(); homeInfo(); recompute(); P.hp = P.maxHp;
requestAnimationFrame(frame);
drawSyncState(); Sync.init(); Sync.requestPersist();
window.__hy = new URLSearchParams(location.search).has("debug") ? { G, P, store, enemies, gems, eBul, pBul, input, keys, hurtPlayer, startGame, update, setStage, chooseOpt, openLevelUp, hurtEnemy, spawnEnemy, killEnemy, showResult, dash, addXp, THREE, scene, camera, Sync, SYNC, D } : undefined;
