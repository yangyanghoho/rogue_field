// 程序生成的低多边形模型（顶点色合并成单个几何体，方便用 InstancedMesh 一次画几百个敌人）、地面贴图、道具图标。
import * as THREE from "./vendor/three.module.min.js";

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* ---------- 基础几何 + 合并工具 ---------- */
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 10, 8),
  ico0: new THREE.IcosahedronGeometry(1, 0),
  ico1: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 7),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  oct: new THREE.OctahedronGeometry(1, 0),
  torus: new THREE.TorusGeometry(1, 0.1, 5, 12, Math.PI),
};
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
/** parts: [{ g: GEO.xxx, c: "#hex", p: [x,y,z], r: [rx,ry,rz], s: [sx,sy,sz] }]，所有部件合并成一个带顶点色的几何体 */
export function merge(parts) {
  const pos = [], nor = [], col = [];
  for (const p of parts) {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
    tmpE.set(...(p.r || [0, 0, 0])); tmpQ.setFromEuler(tmpE); tmpV.set(...(p.p || [0, 0, 0]));
    const s = p.s || [1, 1, 1]; tmpS.set(s[0], s[1] ?? s[0], s[2] ?? s[0]); tmpM.compose(tmpV, tmpQ, tmpS);
    g.applyMatrix4(tmpM); g.computeVertexNormals(); tmpC.set(p.c);
    const pa = g.attributes.position, na = g.attributes.normal;
    for (let i = 0; i < pa.count; i++) { pos.push(pa.getX(i), pa.getY(i), pa.getZ(i)); nor.push(na.getX(i), na.getY(i), na.getZ(i)); col.push(tmpC.r, tmpC.g, tmpC.b); }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const lighten = (hex, k) => { const c = new THREE.Color(hex); c.lerp(new THREE.Color(k > 0 ? "#ffffff" : "#000000"), Math.abs(k)); return "#" + c.getHexString(); };
export const VMAT = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.04 });

/* ---------- 敌人（脚底在 y=0，朝向 +z） ---------- */
const eye = (x, y, z, s = 0.11) => [{ g: GEO.sph, c: "#ffffff", p: [x, y, z], s: [s] }, { g: GEO.sph, c: "#10131f", p: [x, y, z + s * 0.6], s: [s * 0.55] }];
export function enemyGeo(type, M) {
  const a = M.accent;
  switch (type) {
    case "slime": return merge([
      { g: GEO.ico1, c: M.slime, p: [0, 0.42, 0], s: [0.58, 0.46, 0.58] }, { g: GEO.ico0, c: M.slime2, p: [0, 0.2, 0], s: [0.5, 0.2, 0.5] },
      { g: GEO.ico0, c: lighten(M.slime, 0.35), p: [-0.15, 0.72, -0.05], s: [0.14, 0.1, 0.14] },
      ...eye(-0.19, 0.5, 0.46), ...eye(0.19, 0.5, 0.46), { g: GEO.box, c: "#10131f", p: [0, 0.3, 0.55], s: [0.18, 0.04, 0.04] }]);
    case "bat": return merge([
      { g: GEO.ico0, c: M.bat, p: [0, 0.95, 0], s: [0.22, 0.2, 0.28] }, { g: GEO.ico0, c: M.bat, p: [0, 1.02, 0.22], s: [0.17] },
      { g: GEO.cone, c: M.bat, p: [-0.1, 1.2, 0.2], s: [0.05, 0.14, 0.05] }, { g: GEO.cone, c: M.bat, p: [0.1, 1.2, 0.2], s: [0.05, 0.14, 0.05] },
      { g: GEO.box, c: lighten(M.bat, -0.25), p: [-0.42, 1.0, 0], r: [0, 0, 0.35], s: [0.62, 0.03, 0.36] }, { g: GEO.box, c: lighten(M.bat, -0.25), p: [0.42, 1.0, 0], r: [0, 0, -0.35], s: [0.62, 0.03, 0.36] },
      { g: GEO.sph, c: "#ff3b3b", p: [-0.07, 1.05, 0.36], s: [0.04] }, { g: GEO.sph, c: "#ff3b3b", p: [0.07, 1.05, 0.36], s: [0.04] }]);
    case "grunt": return merge([
      { g: GEO.box, c: M.grunt, p: [0, 0.62, 0], s: [0.5, 0.52, 0.34] }, { g: GEO.box, c: a, p: [0, 0.42, 0], s: [0.53, 0.08, 0.37] },
      { g: GEO.sph, c: lighten(M.grunt, 0.3), p: [0, 1.06, 0], s: [0.26] }, { g: GEO.cone, c: a, p: [0, 1.32, 0], s: [0.2, 0.22, 0.2] },
      ...eye(-0.1, 1.08, 0.22, 0.07), ...eye(0.1, 1.08, 0.22, 0.07),
      { g: GEO.box, c: lighten(M.grunt, -0.3), p: [-0.13, 0.17, 0], s: [0.16, 0.34, 0.18] }, { g: GEO.box, c: lighten(M.grunt, -0.3), p: [0.13, 0.17, 0], s: [0.16, 0.34, 0.18] },
      { g: GEO.box, c: lighten(M.grunt, 0.1), p: [-0.34, 0.62, 0.05], s: [0.13, 0.42, 0.13] }, { g: GEO.box, c: lighten(M.grunt, 0.1), p: [0.34, 0.62, 0.1], r: [-0.6, 0, 0], s: [0.13, 0.42, 0.13] },
      { g: GEO.box, c: "#8a6a3a", p: [0.36, 0.78, 0.38], r: [-0.6, 0, 0], s: [0.09, 0.62, 0.09] }, { g: GEO.ico0, c: "#555a66", p: [0.36, 1.05, 0.52], s: [0.14] }]);
    case "archer": return merge([
      { g: GEO.cone, c: M.archer, p: [0, 0.5, 0], s: [0.38, 1.0, 0.38] }, { g: GEO.sph, c: lighten(M.archer, 0.3), p: [0, 1.08, 0], s: [0.24] },
      { g: GEO.cone, c: lighten(M.archer, -0.25), p: [0, 1.32, -0.03], s: [0.27, 0.34, 0.27] }, ...eye(-0.09, 1.08, 0.2, 0.06), ...eye(0.09, 1.08, 0.2, 0.06),
      { g: GEO.torus, c: a, p: [0.38, 0.75, 0.2], r: [0, 0, Math.PI / 2], s: [0.42, 0.42, 0.42] }, { g: GEO.box, c: "#8a6a3a", p: [-0.18, 0.8, -0.22], r: [0.3, 0, 0.3], s: [0.12, 0.4, 0.1] }]);
    case "boar": return merge([
      { g: GEO.ico1, c: M.boar, p: [0, 0.58, -0.05], s: [0.62, 0.48, 0.85] }, { g: GEO.ico0, c: lighten(M.boar, -0.2), p: [0, 0.6, 0.78], s: [0.38, 0.36, 0.4] },
      { g: GEO.cone, c: "#fff6e0", p: [-0.22, 0.52, 1.0], r: [Math.PI / 2 - 0.4, 0, 0.3], s: [0.06, 0.34, 0.06] }, { g: GEO.cone, c: "#fff6e0", p: [0.22, 0.52, 1.0], r: [Math.PI / 2 - 0.4, 0, -0.3], s: [0.06, 0.34, 0.06] },
      { g: GEO.cone, c: lighten(M.boar, -0.2), p: [-0.2, 0.92, 0.6], s: [0.09, 0.2, 0.09] }, { g: GEO.cone, c: lighten(M.boar, -0.2), p: [0.2, 0.92, 0.6], s: [0.09, 0.2, 0.09] },
      { g: GEO.sph, c: "#ff3b3b", p: [-0.15, 0.74, 1.04], s: [0.06] }, { g: GEO.sph, c: "#ff3b3b", p: [0.15, 0.74, 1.04], s: [0.06] },
      { g: GEO.box, c: a, p: [0, 0.98, -0.1], s: [0.12, 0.22, 0.9] },
      ...[[-0.3, 0.45], [0.3, 0.45], [-0.3, -0.45], [0.3, -0.45]].map(([x, z]) => ({ g: GEO.box, c: lighten(M.boar, -0.35), p: [x, 0.16, z], s: [0.16, 0.32, 0.16] }))]);
    case "brute": return merge([
      { g: GEO.box, c: M.brute, p: [0, 1.15, 0], s: [0.95, 1.0, 0.62] }, { g: GEO.box, c: a, p: [0, 0.7, 0], s: [1.0, 0.14, 0.66] },
      { g: GEO.sph, c: lighten(M.brute, 0.3), p: [0, 1.95, 0.02], s: [0.42] }, ...eye(-0.17, 1.98, 0.38, 0.1), ...eye(0.17, 1.98, 0.38, 0.1),
      { g: GEO.cone, c: a, p: [-0.3, 2.4, 0], r: [0, 0, 0.35], s: [0.1, 0.5, 0.1] }, { g: GEO.cone, c: a, p: [0.3, 2.4, 0], r: [0, 0, -0.35], s: [0.1, 0.5, 0.1] },
      { g: GEO.cone, c: a, p: [-0.62, 1.75, 0], r: [0, 0, 0.9], s: [0.14, 0.4, 0.14] }, { g: GEO.cone, c: a, p: [0.62, 1.75, 0], r: [0, 0, -0.9], s: [0.14, 0.4, 0.14] },
      { g: GEO.box, c: lighten(M.brute, 0.12), p: [-0.7, 1.05, 0.05], s: [0.28, 0.9, 0.28] }, { g: GEO.box, c: lighten(M.brute, 0.12), p: [0.7, 1.05, 0.05], s: [0.28, 0.9, 0.28] },
      { g: GEO.ico0, c: lighten(M.brute, -0.2), p: [-0.7, 0.55, 0.1], s: [0.3] }, { g: GEO.ico0, c: lighten(M.brute, -0.2), p: [0.7, 0.55, 0.1], s: [0.3] },
      { g: GEO.box, c: lighten(M.brute, -0.35), p: [-0.26, 0.3, 0], s: [0.3, 0.6, 0.32] }, { g: GEO.box, c: lighten(M.brute, -0.35), p: [0.26, 0.3, 0], s: [0.3, 0.6, 0.32] }]);
  }
}

/* ---------- Boss（每个场景一个造型） ---------- */
export function bossGeo(stageIdx, M) {
  const B = M.boss, dk = lighten(B, -0.3), lt = lighten(B, 0.3), a = M.accent;
  if (stageIdx === 0) return merge([ // 史莱姆王
    { g: GEO.ico1, c: B, p: [0, 1.5, 0], s: [2.0, 1.6, 2.0] }, { g: GEO.ico0, c: dk, p: [0, 0.6, 0], s: [1.8, 0.6, 1.8] }, { g: GEO.ico0, c: lt, p: [-0.5, 2.5, -0.2], s: [0.4, 0.28, 0.4] },
    ...[0, 1, 2, 3, 4].map((i) => ({ g: GEO.cone, c: "#ffd23f", p: [Math.cos(i * 1.2566) * 0.7, 3.25, Math.sin(i * 1.2566) * 0.7], s: [0.2, 0.6, 0.2] })), { g: GEO.cyl, c: "#e0a800", p: [0, 2.95, 0], s: [0.8, 0.2, 0.8] },
    ...eye(-0.6, 1.9, 1.65, 0.32), ...eye(0.6, 1.9, 1.65, 0.32), { g: GEO.box, c: "#10131f", p: [0, 1.2, 1.95], s: [0.9, 0.12, 0.1] }]);
  if (stageIdx === 1) return merge([ // 沙漠蝎王
    { g: GEO.ico1, c: B, p: [0, 0.95, 0], s: [1.3, 0.75, 1.8] }, { g: GEO.ico0, c: dk, p: [0, 1.4, -0.3], s: [1.0, 0.4, 1.2] }, { g: GEO.ico1, c: lt, p: [0, 1.0, 1.7], s: [0.7, 0.55, 0.6] },
    ...eye(-0.28, 1.2, 2.15, 0.14), ...eye(0.28, 1.2, 2.15, 0.14),
    { g: GEO.box, c: B, p: [-1.15, 1.0, 1.9], r: [0, 0.4, 0], s: [0.3, 0.3, 1.4] }, { g: GEO.box, c: B, p: [1.15, 1.0, 1.9], r: [0, -0.4, 0], s: [0.3, 0.3, 1.4] },
    { g: GEO.cone4, c: a, p: [-1.55, 1.0, 2.9], r: [Math.PI / 2, 0, 0], s: [0.38, 0.9, 0.2] }, { g: GEO.cone4, c: a, p: [1.55, 1.0, 2.9], r: [Math.PI / 2, 0, 0], s: [0.38, 0.9, 0.2] },
    ...[0, 1, 2, 3].map((i) => ({ g: GEO.ico0, c: B, p: [0, 1.3 + i * 0.45, -1.4 - i * 0.35], s: [0.42 - i * 0.04] })), { g: GEO.cone, c: a, p: [0, 3.35, -2.7], r: [-2.2, 0, 0], s: [0.2, 0.7, 0.2] },
    ...[-1, 1].flatMap((sx) => [0, 1, 2].map((i) => ({ g: GEO.box, c: dk, p: [sx * 1.15, 0.35, -0.6 + i * 0.7], r: [0, 0, sx * 0.7], s: [0.8, 0.1, 0.1] })))]);
  if (stageIdx === 2) return merge([ // 冰霜巨人
    { g: GEO.box, c: B, p: [0, 2.0, 0], s: [1.9, 1.9, 1.2] }, { g: GEO.box, c: lt, p: [0, 1.2, 0], s: [2.0, 0.3, 1.3] },
    { g: GEO.ico1, c: lt, p: [0, 3.5, 0.1], s: [0.75, 0.7, 0.7] }, ...eye(-0.28, 3.55, 0.7, 0.14), ...eye(0.28, 3.55, 0.7, 0.14),
    ...[-2, -1, 0, 1, 2].map((i) => ({ g: GEO.cone, c: "#bff4ff", p: [i * 0.28, 4.25 - Math.abs(i) * 0.08, 0], s: [0.14, 0.75 - Math.abs(i) * 0.1, 0.14] })),
    { g: GEO.cone4, c: "#bff4ff", p: [-1.35, 3.1, 0], r: [0, 0, 0.5], s: [0.3, 1.1, 0.3] }, { g: GEO.cone4, c: "#bff4ff", p: [1.35, 3.1, 0], r: [0, 0, -0.5], s: [0.3, 1.1, 0.3] },
    { g: GEO.box, c: B, p: [-1.35, 1.7, 0.2], s: [0.55, 1.5, 0.55] }, { g: GEO.box, c: B, p: [1.35, 1.7, 0.2], s: [0.55, 1.5, 0.55] },
    { g: GEO.ico0, c: lt, p: [-1.35, 0.85, 0.3], s: [0.55] }, { g: GEO.ico0, c: lt, p: [1.35, 0.85, 0.3], s: [0.55] },
    { g: GEO.box, c: dk, p: [-0.5, 0.55, 0], s: [0.65, 1.1, 0.7] }, { g: GEO.box, c: dk, p: [0.5, 0.55, 0], s: [0.65, 1.1, 0.7] }]);
  return merge([ // 熔岩魔像
    { g: GEO.ico0, c: B, p: [0, 2.2, 0], s: [1.6, 1.7, 1.25] }, { g: GEO.ico0, c: "#2a1a1a", p: [0, 2.1, -0.3], s: [1.5, 1.6, 1.0] },
    ...[0, 1, 2, 3].map((i) => ({ g: GEO.box, c: "#ffb03a", p: [-0.6 + i * 0.4, 2.0 + (i % 2) * 0.4, 1.12], r: [0, 0, 0.3 * (i % 2 ? 1 : -1)], s: [0.1, 0.5, 0.08] })),
    { g: GEO.box, c: "#3a2420", p: [0, 3.7, 0.1], s: [0.95, 0.85, 0.95] }, ...eye(-0.28, 3.75, 0.6, 0.14).map((e) => ({ ...e, c: e.c === "#ffffff" ? "#ffd23f" : e.c })), ...eye(0.28, 3.75, 0.6, 0.14).map((e) => ({ ...e, c: e.c === "#ffffff" ? "#ffd23f" : e.c })),
    { g: GEO.cone, c: "#ff5a1a", p: [-0.45, 4.35, 0], r: [0, 0, 0.3], s: [0.16, 0.6, 0.16] }, { g: GEO.cone, c: "#ff5a1a", p: [0.45, 4.35, 0], r: [0, 0, -0.3], s: [0.16, 0.6, 0.16] },
    { g: GEO.ico0, c: "#4a2a24", p: [-1.6, 2.5, 0.2], s: [0.65] }, { g: GEO.ico0, c: "#4a2a24", p: [1.6, 2.5, 0.2], s: [0.65] },
    { g: GEO.box, c: "#3a2420", p: [-1.65, 1.5, 0.35], s: [0.6, 1.4, 0.6] }, { g: GEO.box, c: "#3a2420", p: [1.65, 1.5, 0.35], s: [0.6, 1.4, 0.6] },
    { g: GEO.ico0, c: "#ff7a2a", p: [-1.65, 0.75, 0.45], s: [0.55] }, { g: GEO.ico0, c: "#ff7a2a", p: [1.65, 0.75, 0.45], s: [0.55] },
    { g: GEO.box, c: "#2a1a1a", p: [-0.6, 0.7, 0], s: [0.75, 1.4, 0.8] }, { g: GEO.box, c: "#2a1a1a", p: [0.6, 0.7, 0], s: [0.75, 1.4, 0.8] }]);
}

/* ---------- 主角：法师（身体合并成一个几何体，法球单独发光） ---------- */
export function playerGeo() {
  return merge([
    { g: GEO.cone, c: "#3b6fe0", p: [0, 0.5, 0], s: [0.4, 1.0, 0.4] }, { g: GEO.cyl, c: "#ffd166", p: [0, 0.62, 0], s: [0.37, 0.08, 0.37] },
    { g: GEO.box, c: "#c1121f", p: [0, 0.78, -0.26], r: [0.18, 0, 0], s: [0.55, 0.85, 0.07] },
    { g: GEO.sph, c: "#f2c29b", p: [0, 1.22, 0], s: [0.25] }, { g: GEO.sph, c: "#5a3a1e", p: [0, 1.3, -0.08], s: [0.26, 0.2, 0.24] },
    ...eye(-0.09, 1.24, 0.2, 0.06), ...eye(0.09, 1.24, 0.2, 0.06),
    { g: GEO.cyl, c: "#2b3a8a", p: [0, 1.4, 0], s: [0.45, 0.05, 0.45] }, { g: GEO.cone, c: "#2b3a8a", p: [0, 1.7, 0], s: [0.3, 0.55, 0.3] }, { g: GEO.sph, c: "#ffd166", p: [0, 1.99, 0], s: [0.06] },
    { g: GEO.box, c: "#5a3a1e", p: [-0.11, 0.07, 0.02], s: [0.14, 0.16, 0.2] }, { g: GEO.box, c: "#5a3a1e", p: [0.11, 0.07, 0.02], s: [0.14, 0.16, 0.2] },
    { g: GEO.cyl, c: "#7a5230", p: [0.46, 0.8, 0.12], s: [0.04, 1.6, 0.04] }, { g: GEO.box, c: "#ffd166", p: [0.46, 1.5, 0.12], s: [0.14, 0.05, 0.14] },
    { g: GEO.box, c: "#ffd166", p: [-0.34, 0.75, 0.06], s: [0.09, 0.4, 0.09] }]);
}

/* ---------- 场景装饰（白天 / 夜晚共用，靠 instanceColor 微调） ---------- */
export function decorGeos(D) {
  const tall = {
    tree: () => merge([{ g: GEO.cyl, c: D.c2, p: [0, 0.7, 0], s: [0.2, 1.4, 0.2] }, { g: GEO.ico1, c: D.c1, p: [0, 2.0, 0], s: [1.0, 0.95, 1.0] }, { g: GEO.ico0, c: lighten(D.c1, 0.2), p: [0.35, 2.7, 0.1], s: [0.55] }]),
    cactus: () => merge([{ g: GEO.cyl, c: D.c1, p: [0, 0.9, 0], s: [0.28, 1.8, 0.28] }, { g: GEO.sph, c: D.c1, p: [0, 1.8, 0], s: [0.28] }, { g: GEO.cyl, c: D.c1, p: [0.5, 1.15, 0], s: [0.17, 0.8, 0.17] }, { g: GEO.cyl, c: D.c1, p: [0.3, 0.85, 0], r: [0, 0, 1.5], s: [0.14, 0.45, 0.14] }, { g: GEO.cyl, c: D.c1, p: [-0.45, 1.0, 0], s: [0.17, 0.6, 0.17] }, { g: GEO.cyl, c: D.c1, p: [-0.28, 0.75, 0], r: [0, 0, 1.5], s: [0.14, 0.4, 0.14] }]),
    pine: () => merge([{ g: GEO.cyl, c: D.c2, p: [0, 0.4, 0], s: [0.18, 0.8, 0.18] }, { g: GEO.cone, c: D.c1, p: [0, 1.2, 0], s: [0.85, 1.0, 0.85] }, { g: GEO.cone, c: D.c1, p: [0, 1.85, 0], s: [0.65, 0.9, 0.65] }, { g: GEO.cone, c: D.c1, p: [0, 2.45, 0], s: [0.4, 0.8, 0.4] }, { g: GEO.cone, c: "#ffffff", p: [0, 2.75, 0], s: [0.22, 0.4, 0.22] }, { g: GEO.cone, c: "#f4f8ff", p: [0, 1.62, 0], s: [0.5, 0.25, 0.5] }]),
    spire: () => merge([{ g: GEO.cone4, c: D.c1, p: [0, 1.5, 0], r: [0, 0.7, 0], s: [0.7, 3.0, 0.7] }, { g: GEO.cone4, c: D.c2, p: [0.6, 0.8, 0.2], r: [0, 0.3, 0.2], s: [0.4, 1.6, 0.4] }, { g: GEO.box, c: D.c4, p: [0, 1.0, 0.33], s: [0.06, 0.8, 0.06] }]),
  }[D.tall]();
  const mid = merge([{ g: GEO.ico0, c: D.c3, p: [0, 0.35, 0], s: [0.7, 0.5, 0.6] }, { g: GEO.ico0, c: lighten(D.c3, -0.15), p: [0.55, 0.2, 0.2], s: [0.35, 0.28, 0.32] }, { g: GEO.ico0, c: lighten(D.c3, 0.15), p: [-0.35, 0.58, 0], s: [0.22, 0.14, 0.2] }]);
  const small = {
    flower: () => merge([{ g: GEO.cyl, c: "#3f8a3a", p: [0, 0.18, 0], s: [0.02, 0.36, 0.02] }, { g: GEO.sph, c: D.c4, p: [0, 0.4, 0], s: [0.11] }, { g: GEO.sph, c: "#ffe27a", p: [0, 0.43, 0], s: [0.05] }, { g: GEO.cone, c: "#4f9a4a", p: [0.12, 0.1, 0], s: [0.08, 0.22, 0.08] }, { g: GEO.cone, c: "#4f9a4a", p: [-0.1, 0.09, 0.05], s: [0.07, 0.18, 0.07] }]),
    bush: () => merge([{ g: GEO.ico0, c: D.c4, p: [0, 0.2, 0], s: [0.38, 0.25, 0.34] }, { g: GEO.ico0, c: lighten(D.c4, 0.2), p: [0.25, 0.14, 0.1], s: [0.2, 0.15, 0.2] }, { g: GEO.cone, c: D.c1, p: [-0.2, 0.2, 0.1], s: [0.06, 0.4, 0.06] }]),
    crystal: () => merge([{ g: GEO.cone4, c: D.c4, p: [0, 0.4, 0], s: [0.16, 0.8, 0.16] }, { g: GEO.cone4, c: lighten(D.c4, 0.3), p: [0.2, 0.25, 0.05], r: [0, 0, -0.3], s: [0.1, 0.5, 0.1] }, { g: GEO.cone4, c: D.c4, p: [-0.18, 0.2, 0], r: [0, 0, 0.35], s: [0.1, 0.4, 0.1] }]),
    ember: () => merge([{ g: GEO.ico0, c: D.c3, p: [0, 0.18, 0], s: [0.3, 0.22, 0.28] }, { g: GEO.ico0, c: D.c4, p: [0, 0.3, 0.05], s: [0.12, 0.08, 0.12] }, { g: GEO.ico0, c: "#ffb03a", p: [0.2, 0.12, 0.05], s: [0.07] }]),
  }[D.small]();
  return { tall, mid, small };
}

/* ---------- 地面贴图（512²，可无缝平铺） ---------- */
const texCache = new Map();
export function groundTexture(stageIdx, dark, P) {
  const key = stageIdx + (dark ? "d" : "l"); if (texCache.has(key)) return texCache.get(key);
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d");
  g.fillStyle = P.ground[0]; g.fillRect(0, 0, S, S);
  const wrap = (fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy); };
  for (let n = 0; n < 90; n++) {
    const cx = rnd(0, S), cy = rnd(0, S), r = rnd(22, 70); g.fillStyle = pick(P.ground); g.globalAlpha = rnd(0.55, 0.95);
    wrap((ox, oy) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, rr = r * rnd(0.7, 1.1), x = cx + ox + Math.cos(a) * rr, y = cy + oy + Math.sin(a) * rr; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); });
  }
  g.globalAlpha = 1; g.lineCap = "round";
  const id = stageIdx;
  if (id === 0) { // 草丛 + 小花
    g.strokeStyle = P.detail; g.lineWidth = 2; g.globalAlpha = 0.55;
    for (let n = 0; n < 420; n++) { const x = rnd(0, S), y = rnd(0, S), l = rnd(5, 12), a = rnd(-0.5, 0.5); wrap((ox, oy) => { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.sin(a) * l, y + oy - l); g.stroke(); }); }
    g.globalAlpha = 0.9; for (let n = 0; n < 60; n++) { const x = rnd(0, S), y = rnd(0, S); g.fillStyle = pick(dark ? ["#9fffd0", "#7fd8ff", "#ffffff"] : ["#ffffff", "#ffe27a", "#ff9ac8"]); wrap((ox, oy) => { g.beginPath(); g.arc(x + ox, y + oy, rnd(1.5, 3), 0, 6.283); g.fill(); }); }
  } else if (id === 1) { // 沙丘波纹
    g.strokeStyle = P.detail; g.lineWidth = 2; g.globalAlpha = 0.35;
    for (let n = 0; n < 60; n++) { const x = rnd(0, S), y = rnd(0, S), l = rnd(30, 80); wrap((ox, oy) => { g.beginPath(); g.moveTo(x + ox - l, y + oy); g.quadraticCurveTo(x + ox, y + oy - rnd(6, 14), x + ox + l, y + oy); g.stroke(); }); }
    g.globalAlpha = 0.6; g.fillStyle = P.detail; for (let n = 0; n < 160; n++) { const x = rnd(0, S), y = rnd(0, S); wrap((ox, oy) => g.fillRect(x + ox, y + oy, 2, 2)); }
  } else if (id === 2) { // 积雪 + 冰面闪光
    g.globalAlpha = 0.5; g.strokeStyle = P.detail; g.lineWidth = 2;
    for (let n = 0; n < 40; n++) { const x = rnd(0, S), y = rnd(0, S), l = rnd(30, 70); wrap((ox, oy) => { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + l / 2, y + oy + rnd(-10, 10), x + ox + l, y + oy + rnd(-8, 8)); g.stroke(); }); }
    g.globalAlpha = 0.9; for (let n = 0; n < 150; n++) { const x = rnd(0, S), y = rnd(0, S); g.fillStyle = P.spark; wrap((ox, oy) => { g.beginPath(); g.arc(x + ox, y + oy, rnd(1, 2.4), 0, 6.283); g.fill(); }); }
  } else { // 熔岩裂缝
    g.shadowBlur = 12; g.shadowColor = P.detail; g.strokeStyle = P.detail; g.lineWidth = 3; g.globalAlpha = dark ? 1 : 0.85;
    for (let n = 0; n < 26; n++) {
      let x = rnd(0, S), y = rnd(0, S); const pts = [[x, y]]; for (let k = 0; k < 6; k++) { x += rnd(-34, 34); y += rnd(-34, 34); pts.push([x, y]); }
      wrap((ox, oy) => { g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy))); g.stroke(); });
    }
    g.shadowBlur = 0; g.globalAlpha = 0.8; g.fillStyle = P.spark; for (let n = 0; n < 50; n++) { const x = rnd(0, S), y = rnd(0, S); wrap((ox, oy) => { g.beginPath(); g.arc(x + ox, y + oy, rnd(1, 2.4), 0, 6.283); g.fill(); }); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}

/* ---------- 道具图标 ---------- */
export function badgeTexture(emoji, c1, c2) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const grd = g.createRadialGradient(50, 44, 8, 64, 64, 60); grd.addColorStop(0, c1); grd.addColorStop(1, c2);
  g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 56, 0, 6.283); g.fill(); g.lineWidth = 7; g.strokeStyle = "rgba(255,255,255,.92)"; g.stroke();
  g.font = "62px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(emoji, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export { GEO };
