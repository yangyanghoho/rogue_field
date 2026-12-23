// 游戏数据：关卡（场景）、敌人、武器、被动、天赋。改数值只需要动这个文件。

/* ---------- 关卡：每个场景有 白天 / 夜晚 两套配色 ---------- */
export const STAGES = [
  { id: "plain", name: "翠绿平原", boss: "史莱姆王", desc: "新手村郊外：史莱姆和蝙蝠成群出没", bossT: 240,
    light: { sky: ["#86c8ff", "#eaf5d6"], fog: "#dcecd2", hemi: [1.9, "#fffbe8", "#7a9a60"], sun: [2.5, "#fff3d0"], ground: ["#5fae4a", "#6bba55", "#559e41", "#76c25e"], detail: "#3f8a3a", spark: "#ffffff" },
    dark: { sky: ["#040818", "#17364c"], fog: "#0c2234", hemi: [1.0, "#7f9bff", "#10241a"], sun: [0.9, "#9fb4ff"], ground: ["#10281c", "#143022", "#0e2418", "#183828"], detail: "#2fe39a", spark: "#9fffd0" },
    mob: { slime: "#5ddb62", slime2: "#3fae4a", bat: "#7a4dbb", grunt: "#6aa84f", archer: "#c9a24b", boar: "#a0663a", brute: "#4e8f3a", accent: "#ffe27a", boss: "#35c24a" },
    decor: { tall: "tree", mid: "rock", small: "flower", c1: "#3f9a4a", c2: "#7a5230", c3: "#9aa09a", c4: "#ff8ac0" } },
  { id: "desert", name: "金色沙漠", boss: "沙漠蝎王", desc: "烈日荒漠：骷髅与野猪横冲直撞", bossT: 240,
    light: { sky: ["#ffb877", "#ffeccb"], fog: "#f6dcae", hemi: [1.9, "#fff0d0", "#b08a50"], sun: [2.6, "#ffe2b0"], ground: ["#e0bd72", "#e8c981", "#d6b062", "#f0d594"], detail: "#b98d3e", spark: "#fff3c0" },
    dark: { sky: ["#10061f", "#4a2a56"], fog: "#2a1838", hemi: [1.0, "#b89aff", "#2a1a30"], sun: [0.9, "#c9b0ff"], ground: ["#2a2030", "#322638", "#261c2c", "#3a2c40"], detail: "#ff9a4a", spark: "#ffd9a0" },
    mob: { slime: "#f0b43a", slime2: "#c98a1e", bat: "#8b4a3a", grunt: "#e3d9bd", archer: "#c58a3a", boar: "#b5651d", brute: "#a8742a", accent: "#ff6a3d", boss: "#d96b2b" },
    decor: { tall: "cactus", mid: "rock", small: "bush", c1: "#4f9a4f", c2: "#b5793c", c3: "#c9a064", c4: "#8a6a3a" } },
  { id: "snow", name: "极寒雪山", boss: "冰霜巨人", desc: "冰封山谷：冰系怪物放慢你的脚步", bossT: 240,
    light: { sky: ["#9fc6ff", "#f2f7ff"], fog: "#e6f0ff", hemi: [1.9, "#eef4ff", "#8aa0c8"], sun: [2.3, "#ffffff"], ground: ["#e8f0f8", "#dbe7f3", "#f4f8fc", "#cfdcec"], detail: "#9db8d8", spark: "#ffffff" },
    dark: { sky: ["#050a22", "#24407a"], fog: "#14264a", hemi: [1.0, "#8fb4ff", "#1a2a4a"], sun: [0.95, "#b4ccff"], ground: ["#1a2a48", "#203256", "#16243f", "#26396a"], detail: "#7fe8ff", spark: "#bff4ff" },
    mob: { slime: "#7fdcff", slime2: "#4aa8e0", bat: "#a8d0ff", grunt: "#cfe6ff", archer: "#6aa0d8", boar: "#8aa6c8", brute: "#5b86b8", accent: "#7ff0ff", boss: "#69c8ff" },
    decor: { tall: "pine", mid: "rock", small: "crystal", c1: "#4f9a94", c2: "#6b5a4a", c3: "#b9c3d2", c4: "#8fe8ff" } },
  { id: "lava", name: "熔岩火山", boss: "熔岩魔像", desc: "地狱火山口：火焰与陨石从天而降", bossT: 240,
    light: { sky: ["#ff8a5a", "#ffd9b0"], fog: "#f0b890", hemi: [1.7, "#ffd9b8", "#6a3a30"], sun: [2.2, "#ffc9a0"], ground: ["#5a4440", "#664e48", "#4e3a36", "#705650"], detail: "#ff6a2a", spark: "#ffd080" },
    dark: { sky: ["#12040a", "#6a1a1a"], fog: "#3a0e10", hemi: [1.0, "#ff9a7a", "#2a0e10"], sun: [0.9, "#ff9a70"], ground: ["#1e1214", "#26181a", "#1a0f10", "#2e1c1e"], detail: "#ff5a1a", spark: "#ffb060" },
    mob: { slime: "#ff7a2a", slime2: "#d9301a", bat: "#ff4d4d", grunt: "#8a3a2a", archer: "#ff9a3a", boar: "#7a2a1a", brute: "#c9401a", accent: "#ffd23f", boss: "#ff5a1a" },
    decor: { tall: "spire", mid: "rock", small: "ember", c1: "#3a2a28", c2: "#5a3a30", c3: "#2a2024", c4: "#ff6a2a" } },
];

/* ---------- 敌人 ---------- */
// hp / spd(单位/秒) / r(碰撞半径) / dmg(接触或子弹伤害) / xp / gold(掉金币概率)
export const ETYPES = {
  slime: { name: "史莱姆", hp: 14, spd: 1.9, r: 0.5, dmg: 8, xp: 1, gold: 0.05 },
  bat: { name: "蝙蝠", hp: 8, spd: 3.5, r: 0.38, dmg: 6, xp: 1, gold: 0.04 },
  grunt: { name: "战士", hp: 32, spd: 2.4, r: 0.55, dmg: 11, xp: 2, gold: 0.08 },
  archer: { name: "射手", hp: 22, spd: 2.1, r: 0.5, dmg: 9, xp: 3, gold: 0.1 },
  boar: { name: "冲锋兽", hp: 60, spd: 2.5, r: 0.72, dmg: 16, xp: 4, gold: 0.12 },
  brute: { name: "精英巨人", hp: 420, spd: 1.7, r: 1.2, dmg: 22, xp: 30, gold: 1, elite: true },
  boss: { name: "Boss", hp: 3200, spd: 1.5, r: 2.2, dmg: 28, xp: 0, gold: 1, boss: true },
};

/* ---------- 武器（最高 5 级）：lv 是每一级的参数 ---------- */
export const WEAPONS = {
  bolt: { name: "魔法飞弹", icon: "✨", color: "#7fd8ff", max: 5,
    info: ["向最近的敌人发射 1 枚飞弹", "飞弹 +1，伤害提高", "飞弹可穿透 1 个敌人", "飞弹 +1，射速提高", "飞弹 +1，穿透 +1，伤害大增"],
    lv: [{ n: 1, dmg: 10, cd: 0.85, pierce: 0 }, { n: 2, dmg: 11, cd: 0.8, pierce: 0 }, { n: 2, dmg: 13, cd: 0.75, pierce: 1 }, { n: 3, dmg: 14, cd: 0.68, pierce: 1 }, { n: 4, dmg: 19, cd: 0.62, pierce: 2 }] },
  blade: { name: "旋转飞刃", icon: "🌀", color: "#ffd166", max: 5,
    info: ["2 把飞刃环绕你旋转", "飞刃更大、更快", "飞刃 +1", "飞刃 +1，伤害提高", "飞刃 +1，范围与伤害大增"],
    lv: [{ n: 2, dmg: 8, r: 2.1, spd: 3.2 }, { n: 2, dmg: 10, r: 2.3, spd: 3.7 }, { n: 3, dmg: 11, r: 2.5, spd: 3.9 }, { n: 4, dmg: 14, r: 2.7, spd: 4.2 }, { n: 5, dmg: 18, r: 3.1, spd: 4.6 }] },
  chain: { name: "闪电链", icon: "⚡", color: "#b9a6ff", max: 5,
    info: ["闪电击中敌人并弹跳 2 次", "伤害提高，弹跳 +1", "冷却更短", "弹跳 +2", "伤害大增，弹跳 +2"],
    lv: [{ dmg: 16, cd: 2.2, jumps: 2, range: 9 }, { dmg: 19, cd: 2.1, jumps: 3, range: 9.5 }, { dmg: 22, cd: 1.7, jumps: 3, range: 10 }, { dmg: 25, cd: 1.6, jumps: 5, range: 10.5 }, { dmg: 34, cd: 1.4, jumps: 7, range: 11 }] },
  nova: { name: "冲击波", icon: "💥", color: "#ff9a5a", max: 5,
    info: ["周期性震开周围敌人", "范围扩大", "冷却更短", "伤害提高", "范围与伤害大增"],
    lv: [{ dmg: 14, cd: 3.8, r: 3.0, kb: 5 }, { dmg: 16, cd: 3.6, r: 3.5, kb: 5.5 }, { dmg: 18, cd: 3.0, r: 3.7, kb: 6 }, { dmg: 24, cd: 2.8, r: 4.0, kb: 6.5 }, { dmg: 34, cd: 2.4, r: 4.8, kb: 7.5 }] },
  meteor: { name: "陨石术", icon: "☄️", color: "#ff6a3d", max: 5,
    info: ["随机召唤陨石砸向附近敌人", "陨石 +1", "伤害提高，范围扩大", "陨石 +1", "陨石 +2，伤害大增"],
    lv: [{ n: 1, dmg: 30, cd: 3.4, r: 1.7 }, { n: 2, dmg: 32, cd: 3.2, r: 1.8 }, { n: 2, dmg: 42, cd: 3.0, r: 2.2 }, { n: 3, dmg: 46, cd: 2.8, r: 2.3 }, { n: 5, dmg: 60, cd: 2.5, r: 2.5 }] },
};

/* ---------- 被动（最高 5 级） ---------- */
export const PASSIVES = {
  power: { name: "力量", icon: "💪", max: 5, info: "所有伤害 +12%" },
  haste: { name: "迅捷", icon: "⏱️", max: 5, info: "攻击速度 +10%" },
  speed: { name: "疾风", icon: "👟", max: 5, info: "移动速度 +8%" },
  vital: { name: "活力", icon: "❤️", max: 5, info: "最大生命 +20，并回复 20" },
  magnet: { name: "磁力", icon: "🧲", max: 5, info: "拾取范围 +30%" },
  regen: { name: "再生", icon: "🌿", max: 5, info: "每秒回复 +0.6 生命" },
  armor: { name: "硬皮", icon: "🛡️", max: 5, info: "受到的伤害 -7%" },
};

/* ---------- 永久天赋（用金币购买，跨局生效） ---------- */
export const TALENTS = {
  hp: { name: "体魄", icon: "❤️", max: 5, cost: (l) => 80 + l * 90, info: (l) => `最大生命 +${(l + 1) * 12}（当前 +${l * 12}）` },
  dmg: { name: "力量", icon: "💪", max: 5, cost: (l) => 100 + l * 110, info: (l) => `伤害 +${(l + 1) * 5}%（当前 +${l * 5}%）` },
  spd: { name: "轻盈", icon: "👟", max: 5, cost: (l) => 90 + l * 90, info: (l) => `移动速度 +${(l + 1) * 3}%（当前 +${l * 3}%）` },
  xp: { name: "悟性", icon: "📘", max: 5, cost: (l) => 120 + l * 120, info: (l) => `经验获取 +${(l + 1) * 8}%（当前 +${l * 8}%）` },
  gold: { name: "财运", icon: "💰", max: 5, cost: (l) => 100 + l * 100, info: (l) => `金币收益 +${(l + 1) * 10}%（当前 +${l * 10}%）` },
  revive: { name: "涅槃", icon: "🔥", max: 1, cost: () => 900, info: () => "每局死亡后可复活一次（回复 50% 生命）" },
};

// hp 敌人血量 / spd 敌人速度 / spawn 刷怪量 / hpP 玩家生命倍率 / dmg 玩家受到的伤害 / pdmg 玩家造成的伤害 / boss Boss 血量
// xp 经验倍率（升级更快）/ regen 每秒额外回血 / gold 金币倍率
export const DIFFS = [
  { id: "story", name: "入门", hp: 0.5, spd: 0.82, spawn: 0.6, hpP: 1.8, dmg: 0.45, pdmg: 1.3, boss: 0.35, xp: 1.4, regen: 1.5, gold: 1, desc: "给新手的难度：敌人很弱很少，生命很厚还会自己回血，升级更快" },
  { id: "easy", name: "轻松", hp: 0.68, spd: 0.9, spawn: 0.75, hpP: 1.4, dmg: 0.65, pdmg: 1.12, boss: 0.48, xp: 1.2, regen: 0.6, gold: 1, desc: "敌人更弱更少，生命更多，会慢慢回血" },
  { id: "normal", name: "标准", hp: 0.9, spd: 1, spawn: 0.9, hpP: 1.1, dmg: 0.85, boss: 0.85, xp: 1.05, regen: 0, gold: 1, desc: "标准难度" },
  { id: "hard", name: "困难", hp: 1.3, spd: 1.08, spawn: 1.25, hpP: 0.9, dmg: 1.1, boss: 1.1, xp: 1, regen: 0, gold: 1.4, desc: "敌人更硬更多更快，金币 +40%" },
];
