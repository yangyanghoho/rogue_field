// 合成音效 + 程序化背景音乐，不依赖任何音频文件。
// iOS PWA 要点：
//  1) 第一次触摸时 resume 解锁；
//  2) 切到后台后 AudioContext 会进入 interrupted / suspended，resume() 经常恢复不了，
//     所以回到前台后的第一次触摸直接关掉旧的、新建一个 AudioContext；
//  3) navigator.audioSession.type = "playback"（iOS 17+）让声音不受静音拨片影响。
export function createAudio(getSet) {
  let ac = null, sfxBus = null, musBus = null, noiseBuf = null;
  let unlocked = false, stale = false;
  let musT = 0, musStep = 0, musTimer = 0, musOn = false, intensity = 0, dark = false, stageI = 0;
  const last = {};

  function fresh() {
    try { ac?.close(); } catch {}
    if (navigator.audioSession) { try { navigator.audioSession.type = "auto"; } catch {} }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    ac.onstatechange = () => { if (ac.state === "interrupted" || ac.state === "suspended") stale = document.hidden || ac.state === "interrupted"; };
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(comp);
    musBus = ac.createGain(); musBus.gain.value = 0.5; musBus.connect(comp);
    noiseBuf = null; unlocked = false; musT = 0;
  }
  function ensure() {
    const s = getSet(); if (!s.sound && !s.music) return;
    try {
      if (!ac || stale || ac.state === "closed" || ac.state === "interrupted") { stale = false; fresh(); }
      if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback";
      if (ac.state !== "running") ac.resume().catch(() => {});
      if (!unlocked) { const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start(0); unlocked = true; }
    } catch {}
  }
  ["pointerdown", "touchend", "keydown"].forEach((t) => addEventListener(t, ensure, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) { stale = true; try { ac?.suspend(); } catch {} } });
  addEventListener("pageshow", (e) => { if (e.persisted) stale = true; });
  const ready = () => ac && ac.state === "running";

  function tone(f, len = 0.15, vol = 0.12, type = "triangle", when = 0, f2 = 0, bus = sfxBus, lp = 0) {
    if (!ready()) return;
    const t = ac.currentTime + Math.max(0, when), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    let node = o; if (lp) { const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.03);
  }
  function noise(len = 0.3, vol = 0.25, type = "lowpass", f0 = 1800, f1 = 200, when = 0, bus = sfxBus) {
    if (!ready()) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ac.currentTime + Math.max(0, when), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.03);
  }
  const on = () => getSet().sound;
  const gate = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return false; last[k] = n; return true; };

  /* ---------- 音效（高频事件做了节流，避免刷屏） ---------- */
  const sfx = {
    shoot() { if (on() && gate("shoot", 110)) tone(760, 0.07, 0.035, "triangle", 0, 1100); },
    hit() { if (on() && gate("hit", 55)) tone(260, 0.05, 0.04, "square", 0, 150); },
    kill() { if (on() && gate("kill", 45)) { tone(420, 0.1, 0.06, "triangle", 0, 140); noise(0.07, 0.05, "lowpass", 1800, 300); } },
    gem(chain = 0) { if (on() && gate("gem", 35)) tone(660 * 2 ** (Math.min(chain, 14) / 12), 0.09, 0.05, "sine"); },
    coin() { if (on() && gate("coin", 60)) { tone(1320, 0.07, 0.05, "square", 0, 0, sfxBus, 4000); tone(1760, 0.12, 0.04, "square", 0.05, 0, sfxBus, 4000); } },
    hurt() { if (on() && gate("hurt", 120)) { tone(180, 0.28, 0.2, "sawtooth", 0, 60, sfxBus, 900); noise(0.2, 0.18, "lowpass", 1200, 100); } },
    dash() { if (on()) noise(0.22, 0.14, "bandpass", 1400, 3200); },
    nova() { if (on() && gate("nova", 200)) { noise(0.35, 0.2, "lowpass", 900, 80); tone(120, 0.3, 0.14, "sine", 0, 50); } },
    thunder() { if (on() && gate("thunder", 100)) { noise(0.18, 0.12, "highpass", 2500, 7000); tone(900, 0.12, 0.06, "sawtooth", 0, 200, sfxBus, 3000); } },
    meteor() { if (on() && gate("meteor", 80)) { noise(0.45, 0.28, "lowpass", 1100, 60); tone(90, 0.4, 0.2, "sine", 0, 35); } },
    pick() { if (on()) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, 0.09, "triangle", i * 0.05)); },
    level() { if (on()) [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 0.11, "triangle", i * 0.07)); },
    pickCard() { if (on()) { tone(880, 0.12, 0.08, "sine"); tone(1320, 0.2, 0.07, "sine", 0.06); } },
    boss() { if (on()) for (let i = 0; i < 4; i++) { tone(110, 0.3, 0.16, "sawtooth", i * 0.55, 80, sfxBus, 700); tone(165, 0.3, 0.1, "sawtooth", i * 0.55 + 0.27, 120, sfxBus, 700); } },
    bossHit() { if (on() && gate("bossHit", 90)) tone(140, 0.08, 0.06, "square", 0, 90, sfxBus, 800); },
    win() { if (on()) [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.5, 0.12, "sine", i * 0.11)); },
    lose() { if (on()) { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 0.14, "triangle", i * 0.22, f * 0.9)); noise(0.8, 0.2, "lowpass", 900, 60); } },
    start() { if (on()) [523, 784].forEach((f, i) => tone(f, 0.2, 0.1, "square", i * 0.1, 0, sfxBus, 2500)); },
    buy() { if (on()) { tone(988, 0.1, 0.08, "square", 0, 0, sfxBus, 3500); tone(1319, 0.18, 0.08, "square", 0.08, 0, sfxBus, 3500); } },
    click() { if (on()) tone(880, 0.06, 0.06, "sine"); },
  };

  /* ---------- 背景音乐：每个场景一套根音 / 音阶；白天木琴风，夜晚合成器风；强度越高节奏越快、层次越多 ---------- */
  const ROOTS = [[65.41, 55, 43.65, 49], [73.42, 58.27, 65.41, 55], [82.41, 65.41, 73.42, 61.74], [55, 51.91, 58.27, 49]];
  const SCALES = [[0, 2, 4, 7, 9, 12, 14, 16], [0, 1, 4, 5, 7, 8, 12, 13], [0, 2, 4, 7, 11, 12, 14, 16], [0, 3, 5, 7, 10, 12, 15, 17]];
  const LEAD = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 6, 7, 6, 4, 2, 3, 4, 5, 4, 2, 0, 1, 2, 4, 5, 6, 5, 4, 2, 1, 0];
  function musicStep(s, t) {
    const bar = Math.floor(s / 8) % 4, st = s % 8, root = ROOTS[stageI][bar], sc = SCALES[stageI], w = t - ac.currentTime;
    if (st % 4 === 0 || (intensity > 0.5 && st % 4 === 2)) tone(dark ? 150 : 200, 0.15, 0.4, "sine", w, 45, musBus);
    if (st % 2 === 1 && intensity > 0.15) noise(0.04, 0.07, "highpass", 6500, 6500, w, musBus);
    if (st % 4 === 2 && intensity > 0.3) noise(0.1, 0.1, "bandpass", 2200, 1800, w, musBus);
    if (st % (intensity > 0.6 ? 1 : 2) === 0) tone(st % 4 === 2 ? root * 2 : root, 0.18, 0.2, dark ? "sawtooth" : "triangle", w, 0, musBus, dark ? 420 : 600);
    if (st === 0 && dark) tone(root * 4, 1.6, 0.05, "sine", w, 0, musBus);
    const n = sc[LEAD[(s * (intensity > 0.5 ? 1 : 1)) % 32] % sc.length], f = root * 8 * 2 ** (n / 12);
    if ([0, 3, 6].includes(st) || (intensity > 0.4 && st % 2 === 0)) tone(f, dark ? 0.16 : 0.2, dark ? 0.05 : 0.09, dark ? "square" : "triangle", w, 0, musBus, dark ? 2200 : 3400);
  }
  function musicTick() {
    if (!musOn || !getSet().music || !ready()) { musT = 0; return; }
    const now = ac.currentTime, dur = 0.235 - intensity * 0.075;
    if (musT < now - 0.2) musT = now + 0.05;
    while (musT < now + 0.35) { musicStep(musStep, musT); musT += dur; musStep = (musStep + 1) % 32; }
  }
  return {
    ensure, sfx,
    musicStart() { musOn = true; if (!musTimer) musTimer = setInterval(musicTick, 90); },
    musicStop() { musOn = false; musT = 0; },
    setIntensity(v) { intensity = Math.max(0, Math.min(1, v)); },
    setDark(v) { dark = v; },
    setStage(i) { stageI = i % 4; },
  };
}
