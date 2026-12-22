/*
  HALOFLUX - Copyright (c) 2026 Ryder191 (RYDER CODE / Ms MAIKEBAIs CAT). All rights reserved.

  Source code and audiovisual design are original works protected by copyright.
  Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
  Noncommercial use only. ANY COMMERCIAL USE IS STRICTLY PROHIBITED.
  Keep this notice and credit "HALOFLUX by Ryder191" when sharing or remixing.
  Republishing on the Steam Workshop or other wallpaper platforms: credit the author
  (Ryder191 / RYDER CODE / Ms MAIKEBAIs CAT) and the source repository (Ryder191/haloflux
  on GitHub) in the item description; no monetization of any kind. See LICENSE.

  源代码与视觉设计均为原创作品，受著作权保护。按 PolyForm Noncommercial 1.0.0 授权。
  仅限非商业用途，严格禁止任何商业用途。转载或二创须保留本声明并注明出处。
  转发到 Steam 创意工坊等壁纸平台：须在简介中注明作者和来源仓库（GitHub 上的 Ryder191/haloflux），
  严禁任何形式的盈利，详见 LICENSE。
*/
const TAU = Math.PI * 2, rnd = Math.random;
const rr = (a, b) => a + rnd() * (b - a);
const pick = a => a[(rnd() * a.length) | 0];
const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
let DPR = Math.min(window.devicePixelRatio || 1, 2);
const FONT = 'ui-monospace,"Cascadia Mono","SF Mono",Consolas,"Liberation Mono","Microsoft YaHei UI","Microsoft YaHei","Noto Sans CJK SC",monospace';
/* =========================================================
   MAIN STAGE
   ========================================================= */
const stage = document.getElementById('stage'); let S = stage.getContext('2d', {alpha:false}); const S_MAIN = S;
let W, H, cx, cy, R, RO, RMAX, thV, thS;
let webBase, webLayers = [], layerEnv = [0, 0, 0], trailC, glowC, laneC;
let curves = [], runners = [], comets = [], cards = [], wedges = [], pulses = [];
let webRot = 0, ringRot = 0, ringVel = 0, OSTEP = 0.0038;
const GS = 4; // glow buffer downscale
const FS = 0.4; let farC; // far-layer buffer (depth of field)
const HAS_FILTER = 'filter' in S;
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeO = t => 1 - Math.pow(1 - t, 3);

/* ---------- live configuration (driven by the console) ---------- */
// [key, label, min, max, step, group, rebuild]
const PARAMS = [
  ['tempo', '整体节拍速度', 0.4, 2.5, 0.05, '全局'],
  ['camera', '自动运镜 (0关 1开)', 0, 1, 1, '全局'],
  ['camZoom', '运镜推近幅度', 0, 2, 0.05, '全局'],
  ['glow', '柔光层强度', 0, 1.5, 0.05, '全局'],
  ['scan', '扫描线 (0关 1开)', 0, 1, 1, '全局'],

  ['ringSpeed', '圆环转动幅度/速度', 0, 3, 0.05, '圆环'],
  ['ringPause', '圆环停顿时长', 0, 3, 0.05, '圆环'],
  ['ringWidth', '环带厚度', 0.6, 1.6, 0.02, '圆环', 'resize'],
  ['rimBright', '内外缘细线亮度', 0, 2, 0.05, '圆环'],
  ['rimWidth', '内外缘细线带宽度', 0.3, 2.5, 0.05, '圆环', 'slots'],
  ['dataFlicker', '数据更新时提亮', 0, 4, 0.1, '圆环'],

  ['webBright', '底层网线亮度', 0.1, 3, 0.05, '圈内', 'web'],
  ['webPulseBase', '网线闪烁层基础亮度', 0, 1, 0.02, '圈内'],
  ['webPulseAmp', '网线闪烁层节拍亮度', 0, 1, 0.02, '圈内'],
  ['webSpin', '网线整体转速', 0, 5, 0.1, '圈内'],
  ['runnerCount', '单独亮线 数量', 0, 900, 1, '圈内'],
  ['runnerBright', '单独亮线 亮度', 0, 2, 0.05, '圈内'],
  ['runnerWidth', '单独亮线 粗细', 0.3, 3, 0.05, '圈内'],
  ['runnerSpeed', '单独亮线 速度', 0.1, 4, 0.05, '圈内'],
  ['runnerVariety', '单独亮线 速度差异', 0, 1, 0.05, '圈内'],
  ['cometPerBeat', '成组光束 每拍数量', 0, 6, 0.1, '圈内'],
  ['cometBurst', '成组光束 重拍爆发数', 0, 12, 0.5, '圈内'],
  ['cometTrickle', '成组光束 拍间零星(每秒)', 0, 6, 0.1, '圈内'],
  ['cometLines', '成组光束 每组线数', 0.3, 3, 0.05, '圈内'],
  ['cometWidth', '成组光束 宽度', 0.3, 3, 0.05, '圈内'],
  ['cometBright', '成组光束 亮度', 0.1, 2.5, 0.05, '圈内'],
  ['cometGlow', '成组光束 柔光', 0, 3, 0.05, '圈内'],
  ['cometSpeed', '成组光束 速度', 0.3, 3, 0.05, '圈内'],
  ['cometFollow', '成组光束 跟随圆环 (0/1)', 0, 1, 1, '圈内'],

  ['beamBright', '伸缩光束 亮度', 0, 2.5, 0.05, '环外'],
  ['beamLen', '伸缩光束 长度', 0.2, 1.8, 0.05, '环外'],
  ['beamWidth', '伸缩光束 线粗细', 0.3, 3, 0.05, '环外'],
  ['beamBounce', '回弹波浪层 强度', 0, 2, 0.05, '环外'],
  ['beamGlow', '伸缩光束 柔光', 0, 6, 0.1, '环外'],
  ['dashBright', '流动短线 亮度', 0, 2, 0.05, '环外'],
  ['hazeCount', '宽光带 数量', 0, 30, 1, '环外'],
  ['hazeBright', '宽光带 亮度', 0, 3, 0.05, '环外'],
  ['flyerCount', '飞出流线(单独) 数量', 0, 3, 0.05, '环外', 'flyers'],
  ['flyerBright', '飞出流线(单独) 亮度', 0, 3, 0.05, '环外'],
  ['flyerWidth', '飞出流线 粗细', 0.3, 3, 0.05, '环外'],
  ['flyerSpeed', '飞出流线 速度', 0.2, 3, 0.05, '环外'],
  ['burstRate', '飞出流线(成组) 频率', 0, 5, 0.1, '环外'],
  ['burstSize', '飞出流线(成组) 每组数量', 0.2, 3, 0.05, '环外'],
  ['burstBright', '飞出流线(成组) 亮度', 0, 2.5, 0.05, '环外'],
  ['flareRate', '根部闪光 频率', 0, 5, 0.1, '环外'],
  ['flareBright', '根部闪光 亮度', 0, 2, 0.05, '环外'],
  ['rimDensity', '内外缘细线 密度', 0.3, 3, 0.05, '圆环'],
  ['depthBlur', '远景虚化 (环外远层)', 0, 5, 0.1, '空间层次'],
  ['depthDim', '远景亮度', 0, 1.5, 0.05, '空间层次'],
  ['webBlur', '圈内底层虚化', 0, 4, 0.1, '空间层次', 'web'],
  ['parallax', '视差 (运镜时远近错位)', 0, 1.5, 0.05, '空间层次'],
  ['bokeh', '前景光斑 数量', 0, 80, 1, '空间层次'],
  ['bokehBright', '前景光斑 亮度', 0, 3, 0.05, '空间层次'],
  ['atmos', '空间雾气', 0, 3, 0.05, '空间层次'],
  ['ringShadow', '圆环遮挡阴影', 0, 2, 0.05, '空间层次'],
  ['vignette', '暗角', 0, 1.5, 0.05, '空间层次'],
];
const BASE = {
  tempo: 1, camera: 1, camZoom: 1, glow: 1, scan: 1,
  ringSpeed: 1, ringPause: 1, ringWidth: 1, rimBright: 1, rimWidth: 1, dataFlicker: 1,
  webBright: 1, webPulseBase: 0.15, webPulseAmp: 0.85, webSpin: 1,
  runnerCount: 336, runnerBright: 1, runnerWidth: 1, runnerSpeed: 1, runnerVariety: 1,
  cometPerBeat: 1.1, cometBurst: 4, cometTrickle: 0, cometLines: 1, cometWidth: 1, cometBright: 1, cometGlow: 1.1, cometSpeed: 1, cometFollow: 0,
  beamBright: 1, beamBounce: 1, beamLen: 1, beamWidth: 1, beamGlow: 1, dashBright: 1, hazeCount: 8, hazeBright: 1,
  flyerCount: 1, flyerBright: 1, flyerWidth: 1, flyerSpeed: 1, burstRate: 1, burstSize: 1, burstBright: 1, flareRate: 1, flareBright: 1,
  rimDensity: 1, depthBlur: 1.4, depthDim: 0.9, webBlur: 0.7, parallax: 0.6, bokeh: 16, bokehBright: 1, atmos: 1, ringShadow: 1, vignette: 0.7,
};
const PRESETS = {
  A: { ...BASE, webBright: 1.25, webPulseBase: 0.3, webPulseAmp: 0.4, runnerCount: 45, runnerVariety: 0,
       cometPerBeat: 2.5, cometBurst: 5, cometTrickle: 1.6, cometFollow: 1, cometGlow: 0.85 },
  B: { ...BASE },
};
// 你的默认效果：把控制台「导出」的 values 粘贴进来替换 null，发给任何电脑打开都会默认使用它
const BAKED_MINE = {tempo: 2.5, camera: 1, camZoom: 1, glow: 1.1, scan: 1, ringSpeed: 3, ringPause: 1.2, ringWidth: 1.3, rimBright: 1.8, rimWidth: 1.3, dataFlicker: 1, webBright: 0.9, webPulseBase: 0.1, webPulseAmp: 0.8, webSpin: 1, runnerCount: 788, runnerBright: 0.5, runnerWidth: 1, runnerSpeed: 0.6, runnerVariety: 0.4, cometPerBeat: 2.3, cometBurst: 9, cometTrickle: 1.5, cometLines: 1, cometWidth: 1, cometBright: 1, cometGlow: 1.1, cometSpeed: 0.8, cometFollow: 1, beamBright: 1.8, beamLen: 1.8, beamWidth: 0.7, beamBounce: 2, beamGlow: 3.5, dashBright: 1.9, hazeCount: 22, hazeBright: 1.5, flyerCount: 3, flyerBright: 3, flyerWidth: 1.4, flyerSpeed: 2.2, burstRate: 3.5, burstSize: 3, burstBright: 2.5, flareRate: 3.5, flareBright: 2, rimDensity: 1.2, depthBlur: 0, depthDim: 0.1, webBlur: 0, parallax: 0, bokeh: 0, bokehBright: 0, atmos: 0, ringShadow: 0, vignette: 0};   // 2026-10-21 定稿默认
if (BAKED_MINE) PRESETS.MINE = { ...BASE, ...BAKED_MINE };
const C = { ...(PRESETS.MINE || PRESETS.B) };
const zf = z => 1 + (z - 1) * C.camZoom;

/* The mechanical clock drives the outer ring and comet groups. */
const PATTERN = [0.5, 0.25, 0.25, 0.5, 0.5, 0.75, 0.25, 0.25, 0.25, 1.0];
let beatT = 0.4, beatI = 0, sinceBeat = 9, beatN = 0, env = 0;
const delayed=[];
function updateBeat(dt) {
  for(let i=delayed.length-1;i>=0;--i)if(delayed[i].at<=T){
    delayed[i].spawn();delayed[i]=delayed[delayed.length-1];delayed.pop();
  }
  beatT -= dt; sinceBeat += dt;
  if (beatT <= 0) { beatT += PATTERN[beatI++ % PATTERN.length] * 0.92 / C.tempo; sinceBeat = 0; beatN++; onBeat(); }
  env = Math.exp(-sinceBeat * 4.5);
}
function onBeat() {
  // ring: kick every other beat → stepped, fast rotation
  if (rot.t >= rot.dur && rot.hold <= 0) ringMove();
  // comets come in bursts
  const n = Math.round((beatN % 4 === 0 ? C.cometBurst : C.cometPerBeat) * rr(0.6, 1.4));
  for (let i = 0; i < n; i++) delayed.push({at:T+i*rr(.03,.09),spawn:spawnComet});
  // web layers shimmer
  layerEnv[(rnd() * 3) | 0] = 1;
  if (beatN % 4 === 0) layerEnv = layerEnv.map(() => rr(0.6, 1));
  // outer: travelling wave + random wedge hits
  const dir = rnd() < 0.5 ? 1 : -1, big = beatN % 8 === 0;
  pulses.push({ c: dir > 0 ? -thS - 0.15 : thS + 0.15, v: dir * rr(0.7, 1.6) * (big ? 0.7 : 1), w: big ? rr(0.25, 0.4) : rr(0.05, 0.16), amp: big ? 1 : rr(0.45, 0.9), life: rr(1.2, 2.0), L: 0 });
  pulses.forEach(p => p.L || (p.L = p.life));
  onBeatOuter();
}

/* ---------- camera: automatic push-in / pull-out shots ---------- */
const cam = { x: 0, y: 0, z: 1 };
let shots = [], shotI = 0, shotT = 0, camPhase = 'hold', camFrom = null;
function buildShots() {
  const P = (a, r) => ({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  const mid = (R + RO) / 2;
  shots = [
    { x: W / 2, y: H / 2, z: 1, hold: 4.5 },
    { ...P(-thS * 0.45, mid), z: 2.3, hold: 3.4 },
    { ...P(0.04, RO + (RMAX - RO) * 0.3), z: 1.6, hold: 3.2 },
    { x: W / 2, y: H / 2, z: 1, hold: 3.0 },
    { ...P(0.22, R * 0.8), z: 1.9, hold: 3.4 },
    { ...P(thS * 0.5, mid + 10), z: 2.8, hold: 3.0 },
    { ...P(-0.12, RO + 40), z: 1.35, hold: 3.2 },
  ];
  shotI = 0; shotT = 0; camPhase = 'hold';
  Object.assign(cam, shots[0]);
}
function clampCam() {
  const hw = W / (2 * cam.z), hh = H / (2 * cam.z);
  cam.x = Math.max(hw, Math.min(W - hw, cam.x));
  cam.y = Math.max(hh, Math.min(H - hh, cam.y));
}
function updateCam(dt) {
  if (!C.camera) { cam.x = W / 2; cam.y = H / 2; cam.z = 1; return; }
  shotT += dt;
  const cur = shots[shotI], nxt = shots[(shotI + 1) % shots.length];
  if (camPhase === 'hold') {
    const k = shotT / cur.hold;
    cam.x = cur.x; cam.y = cur.y + (cur.z > 1 ? Math.sin(k * Math.PI) * 6 : 0);
    cam.z = zf(cur.z) * (1 + 0.05 * k * C.camZoom);            // slow creep while holding
    if (shotT >= cur.hold) { camPhase = 'move'; shotT = 0; camFrom = { ...cam }; }
  } else {
    const dur = 2.2, e = easeIO(Math.min(1, shotT / dur));
    const lz = Math.log(camFrom.z) + (Math.log(zf(nxt.z)) - Math.log(camFrom.z)) * e;
    let z = Math.exp(lz);
    if (camFrom.z > 1.2 && zf(nxt.z) > 1.2) z *= 1 - 0.4 * Math.sin(Math.PI * e); // pull out between two close-ups
    cam.z = Math.max(1, z);
    cam.x = camFrom.x + (nxt.x - camFrom.x) * e;
    cam.y = camFrom.y + (nxt.y - camFrom.y) * e;
    if (shotT >= dur) { shotI = (shotI + 1) % shots.length; camPhase = 'hold'; shotT = 0; }
  }
  clampCam();
}
function camT(ctx, d) { ctx.setTransform(d * cam.z, 0, 0, d * cam.z, d * (W / 2 - cam.x * cam.z), d * (H / 2 - cam.y * cam.z)); }
function camTk(ctx, d, k) {
  const z = 1 + (cam.z - 1) * k, x = W / 2 + (cam.x - W / 2) * k, y = H / 2 + (cam.y - H / 2) * k;
  ctx.setTransform(d * z, 0, 0, d * z, d * (W / 2 - x * z), d * (H / 2 - y * z));
}
const toScreen = (x, y) => ({ x: (x - cam.x) * cam.z + W / 2, y: (y - cam.y) * cam.z + H / 2 });

/* ---------- setup ---------- */
function mkd(w, h, d, fixed=false) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * d)); c.height = Math.max(1, Math.ceil(h * d));
  c.x = c.getContext('2d', {willReadFrequently:fixed}); c.x.setTransform(d, 0, 0, d, 0, 0); return c;
}
function resizeStage() {
  const r = stage.getBoundingClientRect();
  W = r.width; H = r.height;
  dropCanvas();
  cx = W * 0.07; cy = H * 0.5;
  R = Math.max(H * 0.78, W * 0.30);
  RO = R + Math.max(90, Math.min(240, H * 0.3, W * 0.13)) * C.ringWidth;
  RMAX = Math.hypot(W - cx, H / 2) + 60;
  thV = Math.asin(Math.min(1, (H / 2 + 60) / R));
  thS = Math.asin(Math.min(1, (H / 2 + 40) / RO));
  for (const c of [webBase,...webLayers,trailC,farC,glowC,laneC,...ringTiles.map(tile=>tile.c)]) if(c) c.width=c.height=1;
  buildWeb(); buildLanes(); buildCards(); buildOuter();
  runners = []; for (let i = 0; i < C.runnerCount; i++) runners.push(newRunner(true));
  comets = []; pulses = []; delayed.length=0;
  buildShots();
}

function dropCanvas(){
  stage.width=stage.height=1;
  for(const c of [trailC,farC,glowC])if(c)c.width=c.height=1;
  trailC=farC=glowC=null;
}
function needCanvas(){
  if(!trailC){
    stage.width=W*DPR;stage.height=H*DPR;
    trailC=mkd(2*R+4,2*R+4,Math.min(DPR,1920/(2*R+4)));
    farC=mkd(W,H,FS);
  }
  if(C.glow>0&&!glowC)glowC=mkd(W,H,1/GS);
}
// Keep just the original random samples while the GPU owns the static images.
// Replaying them for 2D fallback preserves the exact paths without advancing
// the animation's random stream or keeping a second copy of every pixel.
const webSamples=[],laneSamples=[];
function layerRandom(samples,replay){
  if(!replay) samples.length=0;
  let i=0;
  const next=()=>{
    if(i===samples.length) samples.push(rnd());
    return samples[i++];
  };
  return {rnd:next,rr:(a,b)=>a+next()*(b-a)};
}
function ensureStaticLayers(){
  if(webBase.width===1) buildWeb(true);
  if(laneC.width===1) buildLanes(true);
}
function releaseStaticLayers(){
  for(const c of [webBase,...webLayers,laneC]) c.width=c.height=1;
}
/* ---------- inner web ---------- */
function buildWeb(replay=false) {
  const {rnd,rr}=layerRandom(webSamples,replay);
  const size = 2 * R + 4, d = Math.min(DPR, 1920/(2*R+4));
  webBase = mkd(size, size, d,true);
  webLayers = [0, 1, 2].map(() => mkd(size, size, d,true));
  const all = [webBase, ...webLayers];
  all.forEach(c => c.x.translate(R + 2, R + 2));
  const b = webBase.x;
  b.beginPath(); b.arc(0, 0, R, 0, TAU);
  const g = b.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
  g.addColorStop(0, '#111215'); g.addColorStop(1, '#0c0d0f');
  b.fillStyle = g; b.fill();
  curves = [];
  const N = Math.min(2600, Math.round(1000 + (W * H) / 800));
  for (let i = 0; i < N; i++) {
    const a1 = rnd() * TAU, a2 = a1 + rr(0.6, Math.PI * 1.4);
    const p0 = { x: Math.cos(a1) * R, y: Math.sin(a1) * R };
    const p1 = { x: Math.cos(a2) * R, y: Math.sin(a2) * R };
    const cr = Math.sqrt(rnd()) * R * 0.9, ca = rnd() * TAU;
    const c = { x: Math.cos(ca) * cr, y: Math.sin(ca) * cr };
    curves.push({ p0, c, p1 });
    const layer = rnd() < 0.7 ? -1 : (rnd() * 3) | 0;
    const x = layer < 0 ? b : webLayers[layer].x;
    const al = Math.min(1, (layer < 0 ? 0.03 + Math.pow(rnd(), 3) * 0.28 : 0.08 + Math.pow(rnd(), 2) * 0.35) * C.webBright);
    const k = rnd();
    x.strokeStyle = k < 0.05 ? `rgba(240,166,198,${al})` : k < 0.1 ? `rgba(180,170,235,${al})` : `rgba(228,231,238,${al})`;
    x.lineWidth = rr(0.4, 1.1);
    x.beginPath(); x.moveTo(p0.x, p0.y); x.quadraticCurveTo(c.x, c.y, p1.x, p1.y); x.stroke();
  }
  // node markers
  b.font = `6px ${FONT}`; b.textBaseline = 'middle';
  for (let i = 0; i < 70; i++) {
    const rr_ = Math.sqrt(rnd()) * R * 0.92, a = rnd() * TAU;
    const px = Math.cos(a) * rr_, py = Math.sin(a) * rr_, s = rr(2, 4.5);
    b.strokeStyle = `rgba(235,238,244,${rr(0.35, 0.8)})`; b.lineWidth = 0.8;
    b.beginPath(); b.arc(px, py, s, 0, TAU); b.stroke();
    if (rnd() < 0.4) { b.beginPath(); b.arc(px + s * 2.2, py, s * 0.8, 0, TAU); b.stroke(); }
  }
  // dotted chains of small rings (as in the original)
  for (let k = 0; k < 3; k++) {
    const rad = R * rr(0.45, 0.85), a0 = rr(0, TAU), cnt = 22 + (rnd() * 14 | 0);
    b.strokeStyle = 'rgba(235,238,244,.55)'; b.lineWidth = 0.8;
    for (let i = 0; i < cnt; i++) { const a = a0 + i * 0.022; b.beginPath(); b.arc(Math.cos(a) * rad, Math.sin(a) * rad, 2.2, 0, TAU); b.stroke(); }
  }
  // The control points are inside the disk. Mask each completed layer once,
  // instead of applying an antialiased circular clip to every curve.
  for(const {x} of all){
    x.save(); x.globalCompositeOperation='destination-in'; x.fillStyle='#fff';
    x.beginPath(); x.arc(0,0,R,0,TAU); x.fill(); x.restore();
  }
  if (HAS_FILTER && W<2500 && C.webBlur > 0) {
    all.forEach((c, i) => {
      const orig = document.createElement('canvas'); orig.width = c.width; orig.height = c.height; orig.getContext('2d').drawImage(c, 0, 0);
      const x = c.x; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
      x.filter = `blur(${(i ? 0.5 : 1) * C.webBlur * d}px)`; x.drawImage(orig, 0, 0); x.filter = 'none';
      x.globalAlpha = Math.max(0.15, 1 - C.webBlur * 0.3); x.drawImage(orig, 0, 0); x.restore();
    });
  }
}
const motionPoint={x:0,y:0};
const qpt = (cv, t, out={}) => {
  const u = 1 - t;
  out.x=u*u*cv.p0.x+2*u*t*cv.c.x+t*t*cv.p1.x;
  out.y=u*u*cv.p0.y+2*u*t*cv.c.y+t*t*cv.p1.y;
  return out;
};
function newRunner(init) {
  const cv = pick(curves), t = init ? rnd() : 0, p = qpt(cv, t);
  // mixed speed personalities so lone lines never move in lockstep
  const k = rnd(); let mode, sp;
  if (rnd() > C.runnerVariety) { mode = 1; sp = rr(0.12, 0.38); }   // uniform (version A style)
  else if (k < 0.3) { mode = 0; sp = rr(0.15, 0.28); }        // steady, ignores the beat
  else if (k < 0.65) { mode = 1; sp = rr(0.1, 0.3); }    // surges on the beat
  else if (k < 0.8) { mode = 0; sp = rr(0.04, 0.08); }   // slow drift
  else if (k < 0.92) { mode = 0; sp = rr(0.5, 0.85); }   // fast streak
  else { mode = 2; sp = rr(0.06, 0.12); }                 // accelerates along its path
  return { cv, t, sp, mode, px: p.x, py: p.y, b: rnd() < 0.1 };
}

/* ---------- comets: short bright bundles sweeping with ease-in-out ---------- */
function spawnComet() {
  const lines = [], n = Math.max(2, Math.round((8 + (rnd() * 12 | 0)) * C.cometLines));
  if (rnd() < 0.6) {
    // concentric arc bundle hugging the ring
    const rad = R * rr(0.55, 0.9), a0 = rr(-thV, thV) * 0.85, span = rr(0.35, 0.9) * (rnd() < 0.5 ? -1 : 1), gap = rr(2.6, 4.4) * C.cometWidth;
    for (let k = 0; k < n; k++) lines.push({ arc: true, r: rad - k * gap + gauss() * 0.6, a0: a0 + gauss() * 0.01, span });
  } else {
    // converging bundle: inner point → ring edge
    const ang = rr(-thV, thV) * 0.8, oa = ang + rr(-1.3, 1.3), orad = R * rr(0.25, 0.75);
    const o = { x: Math.cos(oa) * orad, y: Math.sin(oa) * orad };
    const spread = rr(0.08, 0.25) * C.cometWidth, bend = rr(0.2, 0.5) * (rnd() < 0.5 ? -1 : 1);
    for (let i = 0; i < n; i++) {
      const ta = ang + (i / n - 0.5) * spread;
      const p1 = { x: Math.cos(ta) * (R - 2), y: Math.sin(ta) * (R - 2) };
      const p0 = { x: o.x + gauss() * 10, y: o.y + gauss() * 10 };
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2, dx = p1.x - p0.x, dy = p1.y - p0.y;
      lines.push({ p0, c: { x: mx - dy * bend + gauss() * 8, y: my + dx * bend + gauss() * 8 }, p1 });
    }
  }
  comets.push({ lines, life: 0, hit: false, rot0: ringRot, dur: rr(0.4, 0.85) / C.cometSpeed, win: rr(0.22, 0.4), glow: rnd() < 0.4, tint: rnd() < 0.15 });
}
const cpt = (l,t,out={}) => {
  if(!l.arc)return qpt(l,t,out);
  const r=l.r+(R-2-l.r)*t*t,a=l.a0+l.span*t;
  out.x=Math.cos(a)*r;out.y=Math.sin(a)*r;
  return out;
};
function strokeComet(ctx, c, t0, t1, steps) {
  ctx.beginPath();
  for (const l of c.lines) for (let s = 0; s <= steps; s++) {
    const p = cpt(l, t0 + (t1 - t0) * (s / steps),motionPoint);
    s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.stroke();
}

/* ---------- outer: stacked, constantly changing layers ----------
   L0 haze bands (translucent wide wedges, additive, short lifecycles)
   L1 far strands (thin, dim, slower rotation → parallax)
   L2 main strands (dense, ring-attached, staircase tips + flowing dashes)
   L3 root flares (bright white blocks at the ring edge, glow)          */
let GR = {}, strandLayers = [], hazes = [], flares = [];
const HAZE_COL = ['196,180,252', '242,242,252', '190,222,222'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const normA = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
function makeProfile(n) {
  const prof = []; let v = rr(0.45, 1), run = 0;
  for (let k = 0; k < n; k++) {
    if (run-- <= 0) { v = clamp(v + gauss() * 0.4, 0.22, 1); run = 2 + (rnd() * 5 | 0); }
    prof.push(clamp(v + gauss() * 0.07, 0.18, 1));
  }
  return prof;
}
function makeStrandLayer(stepDeg, rotK, lumK, lw, lenK, solidK, cover, nMin, nMax, brightP, dyn = 'soft') {
  const step = stepDeg * Math.PI / 180, nb = Math.floor(TAU / step), ws = [];
  const count = Math.round(nb * cover / ((nMin + nMax) / 2));
  for (let j = 0; j < count; j++) {
    const n = nMin + (rnd() * (nMax - nMin) | 0), bright = rnd() < brightP;
    ws.push({
      i0: (rnd() * nb) | 0, n, base: rr(0.35, 1), len: rr(0.1, 0.5), kick: 0,
      ph: rnd() * TAU, ph2: rnd() * TAU, f1: rr(0.22, 0.6), f2: rr(0.8, 1.7),
      lum: bright ? rr(0.75, 1) : rr(0.16, 0.55), tint: rnd() < 0.5 ? 1 : 0,
      lwK: rnd() < 0.2 ? rr(1.35, 2.1) : rr(0.6, 1.15), lenS: rr(0.6, 1.25),
      prof: makeProfile(n), pf: Array.from({ length: n }, () => rr(1, 4)), pp: Array.from({ length: n }, () => rnd() * TAU),
      ds: Array.from({ length: n }, () => rnd()), dsp: rr(0.7, 1.8), flow: 0
    });
  }

  const dirs=new Float64Array(nMax*2);
  for(let k=0;k<nMax;k++){
    dirs[k*2]=Math.cos((k+.5)*step);dirs[k*2+1]=Math.sin((k+.5)*step);
  }
  for(const w of ws){
    w.shape=new Float32Array(w.n); w.edge=new Uint8Array(w.n);
    for(let k=0;k<w.n;k++){
      const v=Math.sin(Math.PI*(k+.5)/w.n);
      w.shape[k]=w.prof[k]*(.5+.5*Math.sqrt(v));
      w.edge[k]=v<.38?0:v<.72?1:2;
    }
  }
  return { step, rotK, lumK, lw, lenK, solidK, wedges: ws, off: rnd() * TAU, dyn, dirs };
}
function buildOuter() {
  strandLayers = [
    //               step  rotK  lumK  lw    lenK  solidK cover nMin nMax brightP
    makeStrandLayer(0.22, 0.45, 0.30, 0.55, 1.15, 0.9,  1.1,  20,  90, 0.2),   // far: faint, thin, slow
    makeStrandLayer(0.16, 0.75, 0.58, 0.8,  1.05, 0.7,  0.9,  14,  70, 0.28),  // mid
    makeStrandLayer(0.12, 1.0,  1.0,  1.0,  1.0,  0.5,  0.75, 12,  60, 0.32),  // main (dashes + tips)
    makeStrandLayer(0.45, 1.0,  0.5,  1.8,  0.8,  0.6,  0.35, 4,   16, 0.3),   // near: few thick strokes
    makeStrandLayer(0.12, 1.0,  0.85, 1.0,  1.0,  0.5,  0.55, 14,  70, 0.32, 'bounce'),  // v4 wave / rebound layer
  ];
  wedges = strandLayers[2].wedges.concat(strandLayers[4].wedges);
  hazes = []; flares = [];
  GR = {};
  const mkG = (stops, r1) => { const g = S.createRadialGradient(cx, cy, RO, cx, cy, r1); stops.forEach(s => g.addColorStop(s[0], s[1])); return g; };
  GR.s0 = mkG([[0, 'rgba(248,248,255,1)'], [0.35, 'rgba(228,226,242,.8)'], [1, 'rgba(190,190,214,.3)']], RMAX * 0.95);
  GR.s2 = mkG([[0, 'rgba(225,245,242,1)'], [0.3, 'rgba(176,214,210,.8)'], [1, 'rgba(140,180,186,.3)']], RMAX * 0.95);
  GR.s1 = mkG([[0, 'rgba(240,236,255,1)'], [0.3, 'rgba(196,182,244,.82)'], [1, 'rgba(160,140,228,.3)']], RMAX * 0.95);
  // haze tints: lavender / pale white / grey-teal
  GR.h0 = mkG([[0, 'rgba(205,190,255,.95)'], [0.25, 'rgba(180,165,240,.7)'], [0.7, 'rgba(150,135,215,.25)'], [1, 'rgba(120,110,190,0)']], RMAX);
  GR.h1 = mkG([[0, 'rgba(250,250,255,1)'], [0.2, 'rgba(225,225,240,.65)'], [0.65, 'rgba(200,200,225,.2)'], [1, 'rgba(180,180,210,0)']], RMAX);
  GR.h2 = mkG([[0, 'rgba(200,230,228,.9)'], [0.25, 'rgba(170,205,210,.6)'], [0.7, 'rgba(140,170,185,.2)'], [1, 'rgba(120,150,170,0)']], RMAX);
  for (let i = 0; i < 14; i++) spawnHaze(true);
  initFlyers();
}
function spawnHaze(init) {
  const k = rnd();
  hazes.push({
    a: rr(-thS, thS) - ringRot, w: rnd() < 0.7 ? rr(0.015, 0.07) : rr(0.08, 0.18),
    len: rr(0.35, 1), cur: init ? rr(0.2, 0.8) : 0, age: init ? rr(0, 0.5) : 0,
    life: rr(0.35, 1.6), alpha: rr(0.12, 0.42), tint: k < 0.55 ? 0 : k < 0.85 ? 1 : 2, drift: rr(-0.04, 0.04)
  });
}
function spawnFlare(a) {
  flares.push({ a: a == null ? rr(-thS, thS) * 0.95 - ringRot : a, w: rr(0.006, 0.04), len: rr(18, 110), age: 0, life: rr(0.2, 0.55), alpha: rr(0.6, 1) });
}
function buildLanes(replay=false) {
  const {rr}=layerRandom(laneSamples,replay);
  laneC = mkd(W, H, DPR,true);
  const x = laneC.x;
  for (let i = 0; i < 700; i++) {
    const a = rr(-thS, thS);
    x.strokeStyle = `rgba(210,205,235,${rr(0.01, 0.035)})`; x.lineWidth = rr(0.5, 1);
    const r0 = RO + 4, r1 = rr(RO + 60, RMAX * 0.8);
    x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke();
  }
}
// Match the former 50 Hz timing for random events, even at 144 Hz.
function frameAlpha(a,dt){
  return 1-Math.pow(1-Math.min(1,a),50*dt);
}
function updateOuter(dt) {
  const fade=1-frameAlpha(.02,dt);
  for (let i = pulses.length - 1; i >= 0; i--) { const p = pulses[i]; p.c += p.v * dt; p.life -= dt; if (p.life <= 0) pulses.splice(i, 1); }
  for (const Lr of strandLayers) {
    const rot = ringRot * Lr.rotK + Lr.off;
    for (const w of Lr.wedges) {
      const am = normA((w.i0 + w.n / 2) * Lr.step + rot);
      w.vis = Math.abs(am) < thS + 0.2;
      w.flow += dt * w.dsp * (0.45 + 2.2 * env);
      if (!w.vis) { w.len *= fade; continue; }
      let p = 0;
      for (const pl of pulses) { const f = Math.min(1, pl.life / 0.5) * Math.min(1, (pl.L - pl.life) / 0.15 + 0.3); p += pl.amp * f * Math.exp(-(((am - pl.c) / pl.w) ** 2)); }
      if (Lr.dyn === 'bounce') {
        const idle = w.base * (0.36 + 0.14 * Math.sin(T * 0.9 + w.ph));
        const tgt = Math.min(1, idle + p * 0.75 + w.kick * 0.6);
        w.kick *= Math.exp(-dt * 2.4);
        w.len += (tgt - w.len) * Math.min(1, (tgt > w.len ? 15 : 2.2) * dt);   // snap out on the wave, ease back
      } else {
        const n1 = 0.5 + 0.5 * Math.sin(T * w.f1 + w.ph), n2 = 0.5 + 0.5 * Math.sin(T * w.f2 + w.ph2);
        const idle = w.base * (0.4 + 0.34 * n1 + 0.14 * n2);
        const tgt = Math.min(1.05, (idle + p * 0.7 + w.kick * 0.55) * w.lenS);
        w.kick *= Math.exp(-dt * 1.8);
        w.len += (tgt - w.len) * Math.min(1, (tgt > w.len ? 5 : 1.3) * dt);
      }
    }
  }
  // haze lifecycle
  for (let i = hazes.length - 1; i >= 0; i--) {
    const h = hazes[i]; h.age += dt;
    h.cur += (h.len - h.cur) * Math.min(1, 9 * dt);
    if (h.age > h.life + 0.6) hazes.splice(i, 1);
  }
  if (hazes.length < C.hazeCount && rnd() < frameAlpha(.25,dt)) spawnHaze(false);
  for (let i = flares.length - 1; i >= 0; i--) { flares[i].age += dt; if (flares[i].age > flares[i].life) flares.splice(i, 1); }
  if (rnd() < frameAlpha(.06 * C.flareRate,dt)) spawnFlare();
  updateFlyers(dt);
}
function onBeatOuter() {
  onBeatFlyers();
  for (let i = 0; i < 2 + (rnd() * 5 | 0); i++) { const w = pick(wedges); w.kick = rr(0.4, 1); if (rnd() < 0.5) w.prof = makeProfile(w.n); }
  for (let i = 0; i < 2; i++) { const w = pick(wedges); w.lum = rnd() < 0.4 ? rr(0.8, 1) : rr(0.25, 0.6); }
  const nh = beatN % 4 === 0 ? 5 + (rnd() * 4 | 0) : 1 + (rnd() * 3 | 0);
  for (let i = 0; i < Math.round(nh * C.hazeCount / 8); i++) spawnHaze(false);
  const nf = Math.round((1 + (rnd() * 4 | 0)) * C.flareRate);
  for (let i = 0; i < nf; i++) spawnFlare(hazes.length && rnd() < 0.6 ? pick(hazes).a : null);
}
function hazeEnv(h) {
  const a = Math.min(1, h.age / 0.12);                       // fast in
  const o = h.age > h.life ? Math.max(0, 1 - (h.age - h.life) / 0.6) : 1; // slower out
  return a * o * (0.85 + 0.15 * Math.sin(h.age * 30));      // slight flicker
}
const EDGE_A = [0.28, 0.62, 1];
function drawStrands(Lr, collect) {
  const span = RMAX - RO - 20, r0 = RO + 3, rot = ringRot * Lr.rotK + Lr.off;
  S.lineCap = 'butt';
  for (const w of Lr.wedges) {
    if (!w.vis) continue;
    const L = w.len * span * Lr.lenK * C.beamLen * soundFX.length;
    if (L < 3) continue;
    const a0 = normA(w.i0 * Lr.step + rot), a1 = a0 + w.n * Lr.step;
    if (a1 < -thS - 0.03 || a0 > thS + 0.03) continue;
    const alpha = Math.min(1, w.lum * Lr.lumK * (0.3 + 0.7 * Math.min(1, w.len * 1.8)) * C.beamBright * soundFX.beam * (Lr.dyn === 'bounce' ? C.beamBounce : 1));
    if (alpha < 0.005) continue;
    const lwW = Lr.lw * w.lwK * C.beamWidth;
    const paths = S.line ? null : [new Path2D(), new Path2D(), new Path2D()];
    const cc=Math.cos(a0),ss=Math.sin(a0),dirs=Lr.dirs;
    for(let k=0;k<w.n;k++){
      const u=dirs[2*k],v=dirs[2*k+1],ca=cc*u-ss*v,sa=ss*u+cc*v;
      const b=w.edge[k], pr=w.prof[k];
      const l=L*w.shape[k]*(.92+.08*Math.sin(T*w.pf[k]+w.pp[k]));
      const solid = l * (Lr.solidK + 0.3 * pr * (1 - Lr.solidK));
      const x0=cx+ca*r0, y0=cy+sa*r0, x1=cx+ca*(r0+solid), y1=cy+sa*(r0+solid);
      if (paths) { paths[b].moveTo(x0,y0); paths[b].lineTo(x1,y1); }
      else {
        S.line(x0,y0,x1,y1,lwW,alpha*EDGE_A[b],w.tint);
        if (b===2 && w.lum>.85 && C.beamGlow>0) S.line(x0,y0,x1,y1,lwW*2.5,Math.min(1,alpha*.06*C.beamGlow),w.tint);
      }
      if (!collect) continue;
      const tail = l - solid, da = alpha * EDGE_A[b];
      if (tail > 6) for (let d = 0; d < 2; d++) {
        const ph = (w.flow + w.ds[k] + d * 0.5) % 1;
        const s0 = solid + tail * ph, s1 = Math.min(l, s0 + 3 + tail * 0.22 * (1 - ph * 0.5));
        if (s1 > s0) collect.addDash(ca, sa, s0, s1, da);
      }
      if ((k + (T * 12 | 0)) % 4 === 0) collect.addTip(ca, sa, l, da);
    }
    if (!paths) continue;
    S.strokeStyle = GR['s' + w.tint]; S.lineWidth = lwW;
    for (let b = 0; b < 3; b++) { S.globalAlpha = alpha * EDGE_A[b]; S.stroke(paths[b]); }
    if (w.lum > 0.85 && C.beamGlow > 0) { S.globalAlpha = Math.min(1, alpha * 0.06 * C.beamGlow); S.lineWidth = lwW * 2.5; S.stroke(paths[2]); }
  }
}
const hash = x => { const s = Math.sin(x * 12.9898) * 43758.5453; return s - Math.floor(s); };
function radialLines(a0, a1, st, r0, L, seed, lo) {
  S.beginPath();
  const center=normA((a0+a1)*.5);
  if(Math.abs(center)>(a1-a0)*.5+thS+.03)return;
  let k = 0;
  for (let a = a0; a < a1; a += st, k++) {
    const l = L * (lo + (1 - lo) * hash(k + seed)), ca = Math.cos(a), sa = Math.sin(a);
    S.moveTo(cx + ca * r0, cy + sa * r0); S.lineTo(cx + ca * (r0 + l), cy + sa * (r0 + l));
  }
}
/* ---- fly-out streaks: shoot outward and never retract, interleaved with the beams ----
   singles: sparse, dimmer, respawn forever
   bursts : packets of parallel streaks launched together on the beat, brighter, die at the edge */
let flyers = [], flyBands = [];
function newFlyBand() { return { a: rr(-thS, thS), w: rr(0.01, 0.05), life: rr(2, 6) }; }
function newFlyer(init) {
  let a;
  if (rnd() < 0.5) { const b = pick(flyBands); a = b.a + gauss() * b.w; } else a = rr(-thS, thS);
  return {
    a: a - ringRot, len: 20 + Math.pow(rnd(), 2) * 320, r: init ? rr(RO, RMAX) : RO + rr(0, 25),
    sp: rr(260, 900), lw: rnd() < 0.08 ? rr(1.2, 1.7) : rr(0.5, 1), lv: rnd() < 0.12 ? 1 : 0, tint: rnd() < 0.22 ? 1 : 0, burst: false
  };
}
function spawnFlyBurst() {
  const a = rr(-thS, thS) * 0.95, n = Math.max(1, Math.round((14 + (rnd() * 30 | 0)) * C.burstSize)), spread = rr(0.01, 0.045);
  const sp = rr(450, 1150), len = rr(70, 320), r0 = RO + rr(0, 8), tint = rnd() < 0.3 ? 1 : 0, lv = rnd() < 0.45 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    flyers.push({
      a: a + (i / n - 0.5) * spread + gauss() * 0.0015 - ringRot, len: len * rr(0.7, 1.15), r: r0 - rr(0, len * 0.35),
      sp: sp * rr(0.92, 1.08), lw: rnd() < 0.2 ? 1.3 : rr(0.6, 1), lv, tint, burst: true
    });
  }
}
function initFlyers() {
  flyBands = Array.from({ length: 7 }, newFlyBand);
  flyers = Array.from({ length: Math.round(Math.min(750, 320 + W * 0.25) * C.flyerCount) }, () => newFlyer(true));
}
function updateFlyers(dt) {
  for (const b of flyBands) { b.life -= dt; if (b.life <= 0) Object.assign(b, newFlyBand()); }
  const k = (0.7 + 0.9 * env) * C.flyerSpeed;
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.r += f.sp * dt * k;
    if(f.r-f.len>RMAX){
      if(f.burst){flyers[i]=flyers[flyers.length-1];flyers.pop()}
      else flyers[i]=newFlyer(false);
    }
  }
}
function onBeatFlyers() {
  const n = Math.round((beatN % 4 === 0 ? 3 + (rnd() * 2 | 0) : 1 + (rnd() * 2 | 0)) * C.burstRate);
  for (let i = 0; i < n; i++) delayed.push({at:T+i*rr(.02,.12),spawn:spawnFlyBurst});
}
const FLY_A = [0.16, 0.36, 0.7];
// Reuse particle indices instead of creating thousands of temporary
// [flyer, angle] entries every frame. Keep the previous numeric key order.
const flyGroups=Array.from({length:12},()=>({ids:[],n:0}));
function drawFlyers(bursts) {
  for(const bucket of flyGroups)bucket.n=0;
  for (let index=0;index<flyers.length;index++) {
    const f=flyers[index];
    if (f.burst !== bursts) continue;
    const a = normA(f.a + ringRot);
    if (a < -thS - 0.05 || a > thS + 0.05) continue;
    const bucket=flyGroups[f.tint*3+f.lv+(f.lw>1.15?6:0)];
    bucket.ids[bucket.n++]=index;
  }
  for (const {ids,n} of flyGroups) {
    if(!n)continue;
    const f0=flyers[ids[0]];
    S.strokeStyle = f0.tint ? GR.s1 : GR.s0; S.globalAlpha = Math.min(1, FLY_A[f0.lv] * (f0.burst ? C.burstBright : C.flyerBright)); S.lineWidth = (f0.lw>1.15 ? 1.5 : 0.8) * C.flyerWidth;
    S.beginPath();
    for (let i = 0; i < n; i++) {
      const f = flyers[ids[i]], a = normA(f.a+ringRot), r0 = Math.max(RO + 3, f.r - f.len), r1 = f.r;
      if (r1 <= r0) continue;
      const ca = Math.cos(a), sa = Math.sin(a);
      S.moveTo(cx + ca * r0, cy + sa * r0); S.lineTo(cx + ca * r1, cy + sa * r1);
    }
    S.stroke();
  }
  S.globalAlpha = 1;
}
function drawOuterFar() {
  const span = RMAX - RO - 20, r0 = RO + 3;
  // Haze bundles merge into soft bands.
  for (const h of hazes) {
    const e = hazeEnv(h); if (e <= 0.01) continue;
    if (h.seed === undefined) h.seed = rnd() * 1000;
    const L = h.cur * span;
    radialLines(h.a + ringRot - h.w / 2, h.a + ringRot + h.w / 2, OSTEP * 0.55, r0, L, h.seed, 0.45);
    S.strokeStyle = GR['s' + (h.tint === 1 ? 0 : h.tint === 2 ? 2 : 1)];
    S.globalAlpha = Math.min(1, h.alpha * e * 0.05 * C.hazeBright); S.lineWidth = 2.2; S.stroke();
    S.globalAlpha = Math.min(1, h.alpha * e * 0.6 * C.hazeBright); S.lineWidth = 0.55; S.stroke();
  }
  drawStrands(strandLayers[0], null);   // far strands
  drawStrands(strandLayers[1], null);   // mid strands
  drawFlyers(false);                    // single fly-outs live in the background
  S.globalAlpha = 1;
}
// Direct submission avoids three scans over the same dashes in the GL path.
const gpuDashes={
  addDash(c,s,a,b,v){
    const r=RO+3;
    const emit=lv=>S.line(cx+c*(r+a),cy+s*(r+a),cx+c*(r+b),cy+s*(r+b),1.05,Math.min(1,lv*C.dashBright),3);
    if(v>0&&v<=.35)emit(.35);
    if(v>.65-.35&&v<=.65)emit(.65);
    if(v>.65&&v<=1)emit(1);
  },
  addTip(c,s,l,v){
    const r=RO+3+l,x=cx+c*r,y=cy+s*r;
    S.line(x-.8,y,x+.8,y,1.6,Math.min(1,v*1.2),3);
  }
};
const strandBuffer={
  dash:[],tip:[],d:0,t:0,
  addDash(x,y,start,end,a){
    const p=this.dash,i=this.d;
    p[i]=x;p[i+1]=y;p[i+2]=start;p[i+3]=end;p[i+4]=a;
    this.d+=5;
  },
  addTip(x,y,len,a){
    const p=this.tip,i=this.t;
    p[i]=x;p[i+1]=y;p[i+2]=len;p[i+3]=a;
    this.t+=4;
  }
};
function drawOuterNear() {
  const r0 = RO + 3;
  const col=S.line?gpuDashes:strandBuffer;
  col.d=col.t=0;
  drawStrands(strandLayers[2], col);
  drawStrands(strandLayers[4], col);   // wave / rebound layer
  drawStrands(strandLayers[3], null);   // near thick strokes
  S.strokeStyle = '#fff'; S.lineWidth = 1.05;
  if(!S.line) for (const lv of [0.35, 0.65, 1]) {
    S.globalAlpha = Math.min(1, lv * C.dashBright); S.beginPath();
    const dp = col.dash;
    for (let i = 0; i < col.d; i += 5) {
      const a = dp[i + 4]; if (a > lv || a <= lv - 0.35) continue;
      S.moveTo(cx + dp[i] * (r0 + dp[i + 2]), cy + dp[i + 1] * (r0 + dp[i + 2])); S.lineTo(cx + dp[i] * (r0 + dp[i + 3]), cy + dp[i + 1] * (r0 + dp[i + 3]));
    }
    S.stroke();
  }
  S.fillStyle = '#fff';
  for (let i = 0; i < col.t; i += 4) {
    S.globalAlpha = Math.min(1, col.tip[i + 3] * 1.2);
    const r = r0 + col.tip[i + 2];
    S.fillRect(cx + col.tip[i] * r - 0.8, cy + col.tip[i + 1] * r - 0.8, 1.6, 1.6);
  }
  drawFlyers(true);                     // burst packets are in the foreground
  S.strokeStyle = GR.s0;
  for (const f of flares) {
    if (f.seed === undefined) f.seed = rnd() * 1000;
    const t = f.age / f.life, e = (t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 2)) * f.alpha;
    const L = f.len * (0.6 + 0.4 * easeO(Math.min(1, t * 3)));
    radialLines(f.a + ringRot - f.w / 2, f.a + ringRot + f.w / 2, OSTEP * 0.45, r0, L, f.seed, 0.4);
    S.globalAlpha = Math.min(1, e * 0.06 * C.flareBright); S.lineWidth = 2.6; S.stroke();
    S.globalAlpha = Math.min(1, e * C.flareBright); S.lineWidth = 0.8; S.stroke();
  }
  S.globalAlpha = 1;
}

/* ---------- foreground bokeh: out-of-focus specks closest to the viewer ---------- */
let bokehs = [], bokehSpr = null;
function mkBokehSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(235,232,255,.5)'); g.addColorStop(0.82, 'rgba(220,215,255,.22)');
  g.addColorStop(0.93, 'rgba(225,220,255,.32)'); g.addColorStop(1, 'rgba(220,215,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
}
function newBokeh() {
  const big = rnd() < 0.3;
  return { x: rr(-0.1, 1.1) * W, y: rr(-0.1, 1.1) * H, r: big ? rr(24, 64) : rr(5, 22), a: big ? rr(0.025, 0.07) : rr(0.05, 0.16),
    vx: rr(-10, 10), vy: rr(-6, 6), st: rnd() < 0.3 ? rr(2, 5) : 1, ph: rnd() * TAU };
}
function drawBokeh(dt,emit=null) {
  const n = Math.round(C.bokeh);
  while (bokehs.length < n) bokehs.push(newBokeh());
  if (bokehs.length > n) bokehs.length = n;
  if (!n) return;
  if (!bokehSpr) bokehSpr = mkBokehSprite();
  const k = 1 + 0.6 * C.parallax, z = 1 + (cam.z - 1) * k, ox = (cam.x - W / 2) * k, oy = (cam.y - H / 2) * k;
  if(!emit){S.setTransform(DPR, 0, 0, DPR, 0, 0); S.globalCompositeOperation = 'lighter';}
  for (const b of bokehs) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < -0.15 * W) b.x += 1.3 * W; if (b.x > 1.15 * W) b.x -= 1.3 * W;
    if (b.y < -0.15 * H) b.y += 1.3 * H; if (b.y > 1.15 * H) b.y -= 1.3 * H;
    const sx = (b.x - W / 2 - ox) * z + W / 2, sy = (b.y - H / 2 - oy) * z + H / 2, r = b.r * z;
    const opacity = Math.min(1, b.a * C.bokehBright * (0.75 + 0.25 * Math.sin(T * 0.8 + b.ph)) * (1 + env * 0.3));
    if(emit)emit(sx,sy,r*b.st,r,opacity);
    else {
      S.globalAlpha=opacity;
      S.drawImage(bokehSpr, sx - r * b.st, sy - r, 2 * r * b.st, 2 * r);
    }
  }
  if(!emit){S.globalAlpha = 1; S.globalCompositeOperation = 'source-over';}
}
/* ---------- ring: pre-rendered dot-matrix data blocks on a black band ---------- */
const RING_SC = 1.5;
let slots = [];
const easeOX = t => t*t*(3-2*t);
const rot = { from: 0, to: 0, t: 1, dur: 1, hold: 0, ease: easeIO };
function ringMove() {
  const r = rnd(); let d, dur, ease;
  if (r < 0.22) { d = rr(1.1, 2.1); dur = rr(0.92, 1.31); ease = easeOX; }        // fast spin
  else if (r < 0.64) { d = rr(0.14, 0.48); dur = rr(0.40, 0.67); ease = easeOX; } // snap & stop
  else { d = rr(0.05, 0.18); dur = rr(0.3, 0.6); ease = easeIO; }               // small nudge
  if (rnd() < 0.08) d = -d * 0.5;  d *= C.ringSpeed;
  Object.assign(rot, { from: ringRot, to: ringRot + d, t: 0, dur, ease, hold: rr(0.04, 0.4) * C.ringPause });
}
function flashSlotAt(ang) {
  let best = null, bd = 9;
  for (const s of slots) { const d = Math.abs(normA(s.a + ringRot - ang)); if (d < bd) { bd = d; best = s; } }
  if(best&&bd<.08)best.flash=Math.max(best.flash,Math.min(.42,C.dataFlicker*.23));
}
function updateRing(dt) {
  if (rot.t < rot.dur) { rot.t += dt; ringRot = rot.from + (rot.to - rot.from) * rot.ease(Math.min(1, rot.t / rot.dur)); }
  else { rot.hold -= dt; ringRot += 0.02 * dt; }
}
function rimW() { return Math.max(3, (RO - R) * 0.065 * C.rimWidth); }
// One quarter-turn reused in four quadrants. Short legends and measurements
// share the instrument atlas. Never draw terminal content on the ring.
const ringFeed=(()=>{
  const cells=[1.2,.86,1.12,1,.92,1.26,.86,1.15,.86,1.28,.74,1.1,.9,1.05]
    .map((weight,id)=>({id,weight,version:0}));
  let sample=null,prior=null,interval=1000;
  function update(f,sec,stamps,buf,output,coresHistory){
    if(!f){sample=prior=null;return}
    const c=f.codex,cores=f.cpu.cores,ok=!c.readErrors;
    const cpu=new Float32Array(60),gpu=new Float32Array(60),tokens=new Float64Array(60);
    const lanes=Array.from({length:Math.min(5,cores.length)},()=>new Float32Array(60));
    let recent=0,points=0;
    for(let j=0;j<60;j++){
      const t=sec-59+j,b=t%60,valid=stamps[b]===t;
      cpu[j]=valid?buf[3*b]:NaN;
      gpu[j]=valid?buf[3*b+2]:NaN;
      tokens[j]=ok&&valid?output[b]:NaN;
      for(let k=0;k<lanes.length;k++)lanes[k][j]=valid?coresHistory[b*cores.length+k]:NaN;
      if(tokens[j]>recent)recent=tokens[j];
      if(valid)points++;
    }
    const pct=v=>Number.isFinite(v)?clamp(v*.01,0,1):NaN;
    const network=v=>Number.isFinite(v)?clamp(Math.log2(1+v/1024)/17,0,1):NaN;
    const load=Float32Array.from(cores,pct);
    const sorted=load.slice().sort().reverse();
    const gpuNow=f.gpu.ok?pct(f.gpu.util):NaN;
    const memory=pct(f.mem.pct),cpuNow=pct(f.cpu.total);
    // Use a live processor profile while collecting the first few seconds.
    // A stopped agent or unavailable GPU never produces a synthetic trace.
    const hasOutput=ok&&c.output60>0;
    const cache=ok&&c.input>0?c.cached/c.input:NaN;
    const active=ok?c.active:NaN;
    const activity=hasOutput?Math.min(1,Math.log1p(c.output60/250)/4):NaN;
    const meters=[cpuNow,memory,gpuNow,network(f.net.down),network(f.net.up)];
    const signals=[...cores,f.cpu.total,f.mem.pct,f.gpu.ok?f.gpu.util:NaN,
      f.proc.count,f.net.down,f.net.up,sec];
    if(hasOutput)signals.push(c.output60,c.active,c.cached,c.output);
    const words=signals.map(v=>Number.isFinite(v)?Math.round(v*100):0);
    prior=sample&&sample.load.length===load.length&&f.ts>sample.ts&&f.ts-sample.ts<1600?sample:null;
    if(prior)interval=clamp(.8*interval+.2*(f.ts-prior.ts),600,1200);
    sample={cpu,gpu,tokens,points,recent,lanes,load,sorted,meters,words,hasOutput,
      sec,ts:f.ts,arrival:performance.now(),interval,
      active,output:ok?c.output60:NaN,cache,activity,down:f.net.down};
    for(const d of cells)d.version++;
  }
  return {cells,update,online:()=>sample!==null,get data(){return sample},get prior(){return prior}};
})();
// Keep typography and instrument faces in the atlas. Changing geometry goes
// straight into the existing stroke batch, with no per-frame canvas uploads.
const dialColors=['#dce2e8','#bcb3ec','#9bded6','#edabc5'];
function drawReadings(tile,cos,sin,emit){
  if(!tile.motion?.length||!showUI||!ringFeed.online())return;
  const dx=tile.dx,dy=tile.dy,origin=R+tile.pad,top=-tile.hpx*.5;
  function segment(a,b,c,d,w,color,alpha){
    if(alpha<=0)return;
    const x=origin+dx*a,y=top+dy*b,u=origin+dx*c,v=top+dy*d;
    if(emit){
      emit(x*cos-y*sin,x*sin+y*cos,u*cos-v*sin,u*sin+v*cos,w,alpha,color);
    }else{
      S.strokeStyle=dialColors[color-11];S.globalAlpha=alpha;S.lineWidth=w;
      S.beginPath();S.moveTo(x,y);S.lineTo(u,v);S.stroke();
    }
  }
  for(const render of tile.motion)render(tile.mix,tile.slide,segment);
  if(!emit)S.globalAlpha=1;
}
let ringTiles=[];
function buildCards(){
  slots=[];
  const cells=ringFeed.cells,step=TAU/4/cells.reduce((sum,d)=>sum+d.weight,0);
  ringTiles=cells.map(metric=>({metric,hpx:Math.max(8,R*step*metric.weight*.96),c:null,version:-1}));
  let a=-cells[0].weight*step/2;
  for(let q=0;q<4;q++)for(const tile of ringTiles){
    const da=step*tile.metric.weight,ang=a+da/2;
    slots.push({a:ang,cos:Math.cos(ang),sin:Math.sin(ang),tile,hpx:tile.hpx,flash:0});
    a+=da;
  }
  Object.assign(rot,{from:0,to:0,t:1,dur:1,hold:0});
}
function cardPaint(s,c){
  const x=c.getContext('2d',{willReadFrequently:true}),d=s.metric,i=d.id;
  s.motion=[];s.slide=s.mix=1;
  x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,c.width,c.height);
  const band=RO-R,pad=rimW()+Math.min(8,band*.04),w=band-2*pad,h=s.hpx;
  if(w<=3||h<6||!showUI)return;
  const H=112*d.weight,dx=w/260,dy=h/H;
  s.dx=dx;s.dy=dy;s.pad=pad;
  x.setTransform(dx*RING_SC,0,0,dy*RING_SC,pad*RING_SC,RING_SC);
  const ink='#dce2e8',cool='#bcb3ec',mint='#9bded6',pink='#edabc5',dim='#808995';
  const t=ringFeed.data;
  function box(a,b,r,l,col=ink,alpha=1){
    x.globalAlpha=alpha;x.fillStyle=col;x.fillRect(a,b,r,l);
  }
  function stroke(col,alpha,lw=1){
    x.globalAlpha=alpha;x.strokeStyle=col;x.lineWidth=lw;x.stroke();
  }
  function arc(a,b,r,start,len,col,alpha,lw){
    x.beginPath();x.arc(a,b,r,start,start+len);stroke(col,alpha,lw);
  }
  function scale(a,b,w,n=48){
    for(let j=0;j<n;j++)box(a+j*w/n,b,j%6?1:1.4,j%6?1.5:3,ink,j%6?.34:.62);
  }
  // Dotted edge registration marks and a narrow bit column, like a punch tape.
  // The dim alignment marks remain visible even when the monitor is offline.
  for(let j=0;j<Math.floor(H/10);j++){
    const y=j*10+4;
    box(255,y,j%4?2:5,1.2,ink,.62);
    const word=t?t.words[(i*3+j)%t.words.length]:0;
    for(let k=0;k<6;k++)if(word&(1<<k))box(228+3.6*k,y,1.8,1.8,ink,.76);
  }
  if(i%3!==1)scale(0,H-4,217,60);
  if(!t){
    for(let j=0;j<3;j++){
      const a=34+75*j,r=Math.min(27,H*.33);
      arc(a,H*.46,r,-2.4,4.8,dim,.37,.9);
      arc(a,H*.46,r*.73,-2.4,4.8,dim,.23,2);
      box(a-4,H*.46,9,1,ink,.5);box(a,H*.46-4,1,9,ink,.5);
    }
    x.globalAlpha=1;return;
  }
  const {load,sorted,meters,words}=t;
  const [cpu,mem,gpu,rx,tx]=meters;
  const hasGpu=Number.isFinite(gpu),graphics=hasGpu?gpu:cpu;
  const ready=t.points>=12;
  const live=t.hasOutput;
  const traffic=live?t.activity:graphics;
  // Reserve a few data-tape rows for type. Keep the glyphs proportional on
  // wide rings. Very narrow strips keep just the texture.
  function legend(a,b,w,h,label,value,col,offset){
    if(dx/dy<.55||h*dy<11){
      field(a,b,w,h,offset,col);return;
    }
    const text=label+'  '+value;
    const size=Math.min(h*.82,w*dx/dy/(text.length*.59));
    x.save();x.translate(a,b+h*.51);x.scale(dy/dx,1);
    x.font='700 '+size+'px '+FONT;
    x.textBaseline='middle';
    const space=w*dx/dy;
    x.fillStyle=col;x.globalAlpha=.9;
    x.fillText(label,0,0,space*label.length/(text.length-1));
    x.font='800 '+size+'px '+FONT;
    x.textAlign='right';x.fillStyle=ink;x.globalAlpha=.96;
    x.fillText(value,space,0,space*value.length/(text.length-1));
    x.restore();
  }
  const percent=v=>Number.isFinite(v)?Math.round(v*100)+'%':'—';
  // Binary texture derived from measurements, never a random text generator.
  function field(a,b,w,h,offset,col=ink,pitch=3.45){
    const cols=Math.max(1,Math.floor(w/pitch)),rows=Math.max(1,Math.floor(h/pitch));
    const sx=w/cols,sy=h/rows;
    x.fillStyle=col;
    for(let k=0;k<cols;k++){
      const word=words[(offset+k)%words.length];
      for(let j=0;j<rows;j++){
        const bit=(j+k%4+Math.floor(k/words.length)*5)%14;
        if(!(word&(1<<bit)))continue;
        x.globalAlpha=.43+.36*((word>>((bit+3)%12))&1);
        x.fillRect(a+sx*k,b+sy*j,sx*.54,sy*.68);
      }
    }
  }
  const old=ringFeed.prior||t,oldMeters=old.meters;
  const oldGraphics=Number.isFinite(oldMeters[2])?oldMeters[2]:oldMeters[0];
  const oldTraffic=old.hasOutput===live&&(live||hasGpu===Number.isFinite(oldMeters[2]))?(live?old.activity:oldGraphics):traffic;
  const oldUsage=live&&Number.isFinite(t.cache)?(old.hasOutput?old.cache:t.cache):oldMeters[1];
  const blend=(u,v,p)=>Number.isFinite(u)?u+(v-u)*p:v;
  const tint=col=>11+dialColors.indexOf(col);
  // Keep the captions smaller than the five primary numeric readings.
  function caption(a,b,w,str,col=ink,size=11.6){
    x.save();x.translate(a,b);x.scale(dy/dx,1);
    x.textBaseline='top';x.fillStyle=col;x.globalAlpha=.80;
    x.font='500 '+size+'px '+FONT;
    x.fillText(str,0,0,w*dx/dy);x.restore();
  }
  function bars(a,b,w,h,values,col,mirror=false){
    const prev=values===load?old.load:old.sorted;
    const step=w/values.length,id=tint(col);
    const base=b+h*(mirror?.5:1),span=h*(mirror?.46:.94);
    const th=Math.max(.9,step*.49);
    box(a,base,w,.8,dim,.47);
    for(let k=0;k<values.length;k++)box(a+step*k,b,th,1,dim,.74);
    s.motion.push((p,q,line)=>{
      for(let k=0;k<values.length;k++){
        const v=blend(prev[k],values[k],p);if(!Number.isFinite(v))continue;
        const len=span*Math.sqrt(v),px=a+step*k+th/2;
        line(px,base-len,px,base,th*dx,v>.8?14:id,.34+.49*v);
        if(mirror)line(px,base+1,px,base+len+1,th*dx,id,.28);
        line(px-th/2,base-len,px+th/2,base-len,1.4*dy,id,.94);
      }
    });
  }
  const keys=['CPU','MEM',hasGpu?'GPU':'MAX','RX','TX',live?'OUT':hasGpu?'GPU':'CPU'];
  const nowSet=[cpu,mem,hasGpu?gpu:sorted[0],rx,tx,traffic];
  const prevSet=[oldMeters[0],oldMeters[1],hasGpu?oldMeters[2]:old.sorted[0],oldMeters[3],oldMeters[4],oldTraffic];
  function stack(a,b,w,h,indices,col){
    const step=h/indices.length,id=tint(col);
    for(let j=0;j<indices.length;j++){
      const y=b+j*step;
      caption(a,y-1,20,keys[indices[j]],ink,Math.min(10,step*.86));
      box(a+23,y+step*.36,w-23,.7,dim,.46);
    }
    s.motion.push((p,q,line)=>{
      for(let j=0;j<indices.length;j++){
        const k=indices[j],v=blend(prevSet[k],nowSet[k],p);
        if(!Number.isFinite(v))continue;
        const y=b+(j+.36)*step,end=a+23+(w-23)*v;
        line(a+23,y,end,y,Math.min(step*.49,3.5)*dy,id,.7);
        line(end,y-step*.28,end,y+step*.28,1.35*dx,11,.93);
      }
    });
  }
  // Slide a real one-second step across the grid. Clip both ends and break
  // at missing samples instead of drawing a bridge through a gap.
  function trace(a,b,w,h,values,top,col,alpha=1){
    const step=(w-3)/(values.length-1||1),id=tint(col);
    const prior=values===t.cpu?old.cpu:values===t.gpu?old.gpu:values===t.tokens?old.tokens:
      values===load?old.load:old.lanes[t.lanes.indexOf(values)];
    const rolling=values!==load&&prior&&t.sec===old.sec+1&&old.points>=12;
    s.motion.push((p,q,line)=>{
      const offset=rolling?1-q:0,end=a+w-2;
      let u=0,y=0,join=false;
      for(let j=rolling?-1:0;j<values.length;j++){
        const v=j<0?prior[0]:values===load?blend(prior[j],values[j],p):values[j];
        if(!Number.isFinite(v)){join=false;continue}
        const nx=a+1+(j+offset)*step,ny=b+h*(1-clamp(v/top,0,1));
        if(join){
          const m=(ny-y)/step,lo=Math.max(a+1,u),hi=Math.min(end,nx);
          if(hi>lo)line(lo,y+(lo-u)*m,hi,ny-(nx-hi)*m,1.15*dy,id,alpha);
        }
        if(!join&&nx<=end&&nx>=a+1)line(nx-1.35,ny,nx+1.35,ny,2.7*dy,id,alpha);
        if(j===values.length-1&&join){
          const vEnd=ny-(nx-end)*(ny-y)/step;
          line(end-1.35,vEnd,end+1.35,vEnd,2.7*dy,id,alpha);
        }
        join=true;u=nx;y=ny;
      }
    });
  }
  function scope(a,b,w,h,values,top,col,second){
    for(let j=0;j<=4;j++)box(a,b+h*j/4,w,.65,dim,.35);
    for(let j=0;j<=10;j++)box(a+w*j/10,b,.6,h,dim,.27);
    if(second)trace(a,b,w,h,second,100,col===cool?mint:cool,.65);
    trace(a,b,w,h,values,top,col,.93);
  }
  function dial(a,b,r,v,col,prev,polar=false){
    const sx=Math.min(1,dy/dx),sy=Math.min(1,dx/dy),id=tint(col);
    x.save();x.translate(a,b);x.scale(sx,sy);
    arc(0,0,r*.82,0,TAU,ink,.19,1);
    arc(0,0,r*.46,0,TAU,ink,.36,.86);
    x.beginPath();
    for(let j=0;j<48;j++){
      const u=j*TAU/48,ca=Math.cos(u),sa=Math.sin(u),p=j%6?.95:.86;
      x.moveTo(ca*r*p,sa*r*p);x.lineTo(ca*r,sa*r);
    }
    stroke(ink,.77,1.1);
    box(-r*.25,-.5,r*.5,1,ink,.6);box(-.5,-r*.25,1,r*.5,ink,.6);
    x.restore();
    const count=polar?load.length:64,cs=[],sn=[];
    for(let j=0;j<=count;j++){
      const theta=j*TAU/count-Math.PI*.5;
      cs.push(Math.cos(theta)*sx*r);sn.push(Math.sin(theta)*sy*r);
    }
    s.motion.push((p,q,line)=>{
      const fill=blend(prev,v,p)*count;
      const n=polar?count:Math.ceil(fill);
      let u=0,y=0;
      for(let j=0;j<=n;j++){
        const k=j%count,len=polar?.24+.55*Math.sqrt(blend(old.load[k],load[k],p)):.71;
        const nx=a+cs[j]*len,ny=b+sn[j]*len;
        if(j)line(u,y,nx,ny,polar?1.25*dy:r*.108*sy*dy,id,polar?.96:.91*Math.min(1,fill-j+1));
        if(polar&&j)line(a,b,nx,ny,1.6*dy,id,.16);
        u=nx;y=ny;
      }
      if(!polar&&Number.isFinite(fill)){
        const theta=fill*TAU/count;
        const x0=a+Math.sin(theta)*sx*r*.82,y0=b-Math.cos(theta)*sy*r*.82;
        line(x0-1.45,y0,x0+1.45,y0,3*dy,11,1);
      }
    });
  }
  function strips(a,b,w,h,v,col,n,prev){
    const step=w/n,id=tint(col);
    for(let j=0;j<n;j++){
      const y=j%5?h*.68:h;
      box(a+j*step,b+(h-y)*.5,step*.61,y,dim,.25);
    }
    s.motion.push((p,q,line)=>{
      const fill=blend(prev,v,p)*n;
      for(let j=0;j<fill;j++){
        const y=j%5?h*.68:h,px=a+(j+.305)*step;
        line(px,b+(h-y)*.5,px,b+(h+y)*.5,step*.61*dx,id,.78*Math.min(1,fill-j));
      }
    });
  }
  function rack(a,b,w,h,offset,col){
    const n=Math.min(load.length,12),dh=h/n,id=tint(col);
    for(let j=0;j<n;j++){
      box(a,b+j*dh,4,1.45,ink,.65);
      box(a+w,b+j*dh,1.5,1.5,ink,.45);
    }
    s.motion.push((p,q,line)=>{
      for(let j=0;j<n;j++){
        const k=(offset+j)%load.length,y=b+j*dh;
        const end=a+9+Math.sqrt(blend(old.load[k],load[k],p))*(w-12);
        line(a+9,y,end,y,1.3*dy,id,.85);
        line(end,y-1.5,end,y+1.5,1.7*dx,id,.93);
      }
    });
  }
  // Compose asymmetric strips in the style of the old dial. Never reserve an
  // empty panel for Codex. With no output, these slots show system activity.
  const usage=live&&Number.isFinite(t.cache)?t.cache:mem;
  const hist=ready?(hasGpu?'CPU + GPU  /  60s':'CPU  /  60s'):'THREAD LOAD';
  const usageKey=live&&Number.isFinite(t.cache)?'CACHE':'RAM';
  switch(i){
    case 0:
      dial(45,43,41,cpu,mint,oldMeters[0],true);
      legend(100,5,112,25,'CPU',percent(cpu),mint,3);
      stack(100,36,112,50,[0,1,2,live?5:3],mint);
      caption(0,86,160,'CORE PROFILE',mint,10);
      bars(0,98,215,26,load,ink,true);
      break;
    case 1:
      caption(0,0,102,'CPU  /  BANK A');
      caption(114,0,98,'CPU  /  BANK B',cool);
      rack(0,19,103,H-23,0,ink);rack(114,19,97,H-23,12,cool);
      break;
    case 2:
      legend(0,1,132,24,'THREADS',String(load.length),mint,11);
      field(145,3,68,34,11);
      caption(1,29,135,hist);
      scope(0,48,161,61,ready?t.cpu:load,ready?100:1,mint,ready&&hasGpu?t.gpu:null);
      field(173,48,40,62,15,cool,4.5);
      break;
    case 3:
      caption(0,0,180,'PER-THREAD LOAD');
      bars(0,16,215,44,load,ink);
      field(1,69,64,31,8);
      caption(72,69,27,'MEM',cool);caption(72,88,27,'CPU');
      strips(103,70,108,11,mem,cool,25,oldMeters[1]);strips(103,89,108,10,cpu,ink,25,oldMeters[0]);
      break;
    case 4:
      dial(32,38,32,mem,mint,oldMeters[1]);
      dial(106,38,32,nowSet[2],ink,prevSet[2]);dial(181,38,32,cpu,cool,oldMeters[0]);
      caption(22,78,40,'RAM',mint);caption(96,78,40,keys[2]);caption(171,78,40,'CPU',cool);
      break;
    case 5:
      legend(0,3,92,24,keys[2],percent(nowSet[2]),cool,8);
      field(0,32,92,22,8,cool);
      caption(104,2,107,'LOAD RANK');bars(104,18,108,36,sorted,ink,true);
      caption(1,58,190,ready&&hasGpu?'GPU + CPU  /  60s':'THREAD LOAD',cool,10.5);
      if(ready&&hasGpu)scope(1,74,211,51,t.gpu,100,cool,t.cpu);
      else scope(1,74,211,51,load,1,cool);
      break;
    case 6:
      stack(0,3,123,66,live?[0,1,2,3,4,5]:[0,1,2,3,4],cool);
      field(134,5,80,64,6,ink,3.7);
      caption(1,74,32,usageKey);strips(36,75,176,9,usage,ink,55,oldUsage);
      break;
    case 7:
      caption(0,1,156,'THREAD ACTIVITY',mint);
      bars(0,16,213,38,load,mint,true);
      caption(0,59,125,'CPU  /  DETAIL');rack(0,77,132,48,6,ink);
      dial(178,88,30,traffic,pink,oldTraffic);caption(165,117,50,keys[5],pink,10);
      break;
    case 8:
      field(0,3,212,23,2,ink,3.1);
      caption(0,32,88,'CPU AVG',mint);caption(99,32,112,'THREADS');
      strips(0,51,84,18,cpu,mint,23,oldMeters[0]);
      bars(99,49,114,33,load,ink);
      scale(0,78,84,24);
      break;
    case 9:
      caption(0,0,202,live&&ready?'OUTPUT + CPU  /  60s':hist,live&&ready?pink:ink);
      if(live&&ready)scope(1,16,210,40,t.tokens,Math.max(1,t.recent)*1.16,pink,t.cpu);
      else if(ready)scope(1,16,210,40,t.cpu,100,ink,hasGpu?t.gpu:null);
      else scope(1,16,210,40,load,1,ink);
      dial(36,97,33,usage,mint,oldUsage);
      legend(81,67,131,24,usageKey,percent(usage),mint,17);
      stack(81,100,131,32,[1,2,0],ink);
      break;
    case 10:
      caption(0,0,128,'LOAD RANK',cool);bars(0,16,126,54,sorted,cool);
      field(138,4,76,66,2,ink,4);
      break;
    case 11:
      caption(0,0,109,'CPU  /  DETAIL');
      rack(0,18,106,51,12,ink);field(117,4,95,62,12,cool);
      caption(0,70,170,'ALL THREADS',cool,10.5);bars(0,83,215,31,load,cool,true);
      break;
    case 12:
      if(live)legend(0,1,212,24,'OUT / 60s',String(t.output),pink,9);
      else if(Number.isFinite(t.down)){
        const n=Math.max(0,t.down),k=n>=1048576?2:n>=1024?1:0;
        legend(0,1,212,24,'RX',(n/1024**k).toFixed(k?1:0)+[' B/s',' KiB/s',' MiB/s'][k],mint,9);
      }else field(0,1,212,24,9);
      stack(0,36,115,56,[live?5:3,1,2,0],ink);
      caption(128,33,80,usageKey,mint,10.5);
      strips(128,48,84,9,usage,mint,23,oldUsage);
      field(128,63,84,25,18,ink,3.2);
      break;
    case 13:
      caption(0,0,210,ready?'CPU  /  FIRST '+t.lanes.length+' THREADS  /  60s':'THREAD LOAD');
      if(ready){
        for(let j=0;j<t.lanes.length;j++){
          box(0,47+j*11,212,.6,dim,.45);
          trace(0,16+j*11,212,31,t.lanes[j],100,j===2?cool:ink,.46+j*.11);
        }
      }else{
        bars(1,17,212,30,load,cool,true);
        field(1,55,212,27,4);
      }
      caption(0,98,26,'MEM',ink,10);strips(28,98,185,10,mem,ink,56,oldMeters[1]);
      break;
  }
  x.globalAlpha=1;
}
function renderSlot(s,gpu){
  const width=Math.ceil((RO-R)*RING_SC),pixels=Math.ceil((s.hpx+2)*RING_SC);
  const height=gpu?Math.ceil(pixels/8)*8:pixels;
  if(!s.c){
    const c=s.c=gpu?.takeCard(width,height)||document.createElement('canvas');
    if(c.width!==width)c.width=width;
    if(c.height!==height)c.height=height;
  }
  cardPaint(s,s.c);s.upload=true;s.dirty=false;
}
function visitCards(dt,paint,gpu=null){
  const band=RO-R,co=Math.cos(ringRot),si=Math.sin(ringRot),mid=R+band*.5;
  const x0=(cx-cam.x)*cam.z+W*.5,y0=(cy-cam.y)*cam.z+H*.5;
  const live=showUI&&ringFeed.online();
  const data=ringFeed.data;
  const phase=live&&ringFeed.prior?clamp((performance.now()-data.arrival)/data.interval,0,1):1;
  const progress=Math.min(1,phase*1.23);
  // Spread regular refreshes over a few frames. Cold starts, a lost feed
  // and visibility changes must still redraw every visible strip immediately.
  let budget=2;
  for(const s of slots){
    const ca=s.cos*co-s.sin*si,sa=s.sin*co+s.cos*si;
    if(s.flash>0)s.flash=Math.max(0,s.flash-dt*1.6);
    const x=x0+ca*mid*cam.z,y=y0+sa*mid*cam.z;
    const margin=(band+s.hpx+4)*cam.z*.5;
    if(x< -margin||x>W+margin||y< -margin||y>H+margin)continue;
    const tile=s.tile,version=live?tile.metric.version:showUI?-2:-3;
    const force=tile.dirty||(!tile.c&&(!gpu||tile.upload))||tile.version<0||!live;
    if((tile.version!==version&&(force||budget>0))||tile.dirty||(!tile.c&&(!gpu||tile.upload))){
      if(live&&tile.version>=0){
        budget--;
        const signal=ringFeed.data.meters[tile.metric.id%5];
        if(Math.abs(signal-tile.signal)>.08)s.flash=Math.max(s.flash,Math.min(.09,C.dataFlicker*.035));
      }
      tile.signal=live?ringFeed.data.meters[tile.metric.id%5]:null;
      tile.version=version;
      renderSlot(tile,gpu);
    }
    if(live&&tile.version===version){
      tile.slide=phase;
      tile.mix=progress*progress*(3-2*progress);
    }else tile.slide=tile.mix=1;
    paint(s,s.a+ringRot,ca,sa);
  }
}

function drawRing(dt) {
  const band = RO - R;
  S.globalCompositeOperation = 'source-over';
  S.save(); S.translate(cx, cy);
  S.beginPath(); S.arc(0, 0, RO, 0, TAU); S.arc(0, 0, R, 0, TAU, true);
  S.fillStyle = '#040506'; S.fill('evenodd');
  visitCards(dt,(s,A)=>{
    S.save(); S.rotate(A);
    const hh = s.hpx + 2;
    S.drawImage(s.tile.c, R, -hh / 2, band, hh);
    drawReadings(s.tile,1,0,null);
    if (s.flash > 0.02) { S.globalCompositeOperation = 'lighter'; S.globalAlpha = s.flash; S.drawImage(s.tile.c, R, -hh / 2, band, hh); S.globalAlpha = 1; S.globalCompositeOperation = 'source-over'; }
    S.restore();
  });
  // rulers & rim bands (all rotate with the ring)
  const tick = (step, fn) => {
    const n0 = Math.floor((-thV - 0.05 - ringRot) / step), n1 = Math.ceil((thV + 0.05 - ringRot) / step);
    for (let n = n0; n <= n1; n++) { const a = n * step + ringRot; fn(Math.cos(a), Math.sin(a), n); }
  };
  const RB = rimW(), rimGain=C.rimBright*soundFX.rim;
  // inner + outer rim bands: dense white hairlines that give the edge its thickness
  S.beginPath();
  tick(0.14 / C.rimDensity * Math.PI / 180, (ca, sa, n) => {
    const m = ((n % 6) + 6) % 6;
    const li = m === 0 ? RB : RB * (0.5 + 0.35 * hash(n));
    const lo = m === 0 ? RB : RB * (0.5 + 0.35 * hash(n + 77));
    S.moveTo(ca * (R + 1.5), sa * (R + 1.5)); S.lineTo(ca * (R + 1.5 + li), sa * (R + 1.5 + li));
    S.moveTo(ca * (RO - 1.5), sa * (RO - 1.5)); S.lineTo(ca * (RO - 1.5 - lo), sa * (RO - 1.5 - lo));
  });
  S.globalCompositeOperation = 'lighter';
  S.strokeStyle = `rgba(232,235,242,${Math.min(1, 0.035 * rimGain * rimGain)})`; S.lineWidth = 1.2 + 2.4 * rimGain; S.stroke();   // glow grows with brightness
  S.strokeStyle = `rgba(232,235,242,${Math.min(1, 0.08 * rimGain)})`; S.lineWidth = 1.4; S.stroke();
  S.globalCompositeOperation = 'source-over'; S.strokeStyle = `rgba(240,242,248,${Math.min(1, 0.88 * rimGain)})`; S.lineWidth = 0.55; S.stroke();
  // rims
  const arc = (r, lw, a) => { S.strokeStyle = `rgba(232,235,242,${a})`; S.lineWidth = lw; S.beginPath(); S.arc(0, 0, r, -thV, thV); S.stroke(); };
  arc(R, 1.5, 1); arc(R + RB + 3, 0.6, 0.6); arc(RO - RB - 3, 0.6, 0.55);
  S.globalCompositeOperation = 'lighter'; arc(RO, 3.5, 0.1); S.globalCompositeOperation = 'source-over';
  arc(RO, 1.3, 0.95);
  S.beginPath();
  tick(1 * Math.PI / 180, (ca, sa) => { S.moveTo(ca * (R - 2), sa * (R - 2)); S.lineTo(ca * (R - 5), sa * (R - 5)); });
  tick(0.25 * Math.PI / 180, (ca, sa, n) => {
    const m = ((n % 20) + 20) % 20, L = m === 0 ? 9 : m % 5 === 0 ? 5 : 2.5;
    S.moveTo(ca * (RO + 2), sa * (RO + 2)); S.lineTo(ca * (RO + 2 + L), sa * (RO + 2 + L));
  });
  S.strokeStyle = 'rgba(230,233,240,.5)'; S.lineWidth = 0.6; S.stroke();
  if(audioPeak>.001){S.strokeStyle='#66e4cb';audioRulers(canvasRuler);}
  S.restore();
}

/* ---------- frame ---------- */
function runTrails(dt,line) {
  const {follow,hit}=soundFX;
  const surge=.5+2.5*env*(1-follow)+follow*.24+hit*3.15;
  const drift=1+hit*.65;
  const brightness=C.runnerBright*(1+hit*.82);
  const weight=C.runnerWidth*(1+hit*.12);
  while (runners.length < C.runnerCount) runners.push(newRunner(true));
  if (runners.length > C.runnerCount) runners.length = Math.max(0, Math.round(C.runnerCount));
  for (let i = 0; i < runners.length; i++) {
    const r = runners[i];
    const speed=r.mode===1?r.sp*surge:drift*(r.mode===2?r.sp+1.3*r.t*r.t:r.sp);
    r.t+=dt*C.runnerSpeed*speed;
    if (r.t >= 1) { runners[i] = newRunner(false); continue; }
    const p = qpt(r.cv, r.t, motionPoint);
    const width=(r.b ? 1.3 : .9)*weight;
    const len=Math.sqrt((p.x-r.px)**2+(p.y-r.py)**2);
    // Consecutive short round caps overlap at high refresh rates.
    const coverage=(len+width*.7854*dt*50)/(len+width*.7854);
    line(r.px,r.py,p.x,p.y,width,Math.min(1,coverage*(r.b ? .9 : .75)*brightness),r.b?7:8,1);
    r.px = p.x; r.py = p.y;
  }
}
function visitComets(dt,line,G) {
  for (let i = comets.length - 1; i >= 0; i--) {
    const c = comets[i];
    c.life += dt;
    const p = easeIO(Math.min(1, c.life / c.dur));
    const head = Math.min(1, p * (1 + c.win)), tail = Math.max(0, p * (1 + c.win) - c.win);
    const fade = c.life > c.dur ? Math.max(0, 1 - (c.life - c.dur) / 0.25) : 1;
    if (fade <= 0) { comets.splice(i, 1); continue; }
    const cr = C.cometFollow ? ringRot - c.rot0 : 0;
    if (head >= 1 && !c.hit) { c.hit = true; const pe = cpt(c.lines[c.lines.length >> 1], 1); flashSlotAt(Math.atan2(pe.y, pe.x) + cr); }
    const hs = head - (head - tail) * 0.35;
    if (line) {
      line(c,tail,head,18,cr,1,Math.min(1,0.5*fade*C.cometBright));
      if(G && c.glow && C.cometGlow>0)G(c,hs,head,6,cr,2.8,Math.min(1,.5*fade*C.cometGlow));
      line(c,hs,head,8,cr,1.7,Math.min(1,fade*C.cometBright));
      continue;
    }
    S.save(); S.rotate(cr); if(G){G.save(); G.rotate(cr);}
    const col = c.tint ? '200,190,250' : '255,255,255';
    S.strokeStyle = `rgba(${col},${Math.min(1, 0.5 * fade * C.cometBright)})`; S.lineWidth = 1;
    strokeComet(S, c, tail, head, 18);
    S.strokeStyle = `rgba(${col},${Math.min(1, fade * C.cometBright)})`; S.lineWidth = 1.7;
    strokeComet(S, c, hs, head, 8);
    if (G && c.glow && C.cometGlow > 0) { G.strokeStyle = `rgba(${col},${Math.min(1, 0.5 * fade * C.cometGlow)})`; G.lineWidth = 2.8; strokeComet(G, c, hs, head, 6); }
    if(G) G.restore(); S.restore();
  }
}
// Only select the fast path when it can reproduce the active effects.
let triedGL=false;
function gpuFrame(dt) {
  const enabled=!(W<2500 && (C.glow>0 || C.depthBlur>0));
  if(!enabled){if(window.hfGpu)hfGpu.show(false);return false;}
  try{
    if(!triedGL && typeof createHaloGPU==='function'){
      triedGL=true;
      window.hfGpu=createHaloGPU();
    }
    if(!window.hfGpu)return false;
    hfGpu.render(dt);
    hfGpu.show(true);
    if(trailC)dropCanvas();
    return true;
  }catch(error){
    console.warn('HALOFLUX: Canvas fallback',error);
    if(window.hfGpu){ hfGpu.show(false); hfGpu.remove(); }
    window.hfGpu=null;
    return false;
  }
}
// Render-time envelopes never enter visual presets or telemetry.
const soundFX={beam:1,length:1,web:1,rim:1,follow:0,hit:0};
function runnerDecay(){
  return .05+.05*(env*(1-soundFX.follow)+soundFX.hit);
}
// Audio uses the existing 0.25° graduations with a fixed frequency axis.
// Their roots rotate with the dial, but bass stays near its horizontal centre.
const spectrum=new Float32Array(33);
let audioPeak=0;
function audioRulers(draw){
  if(audioPeak<.001 || !thS)return;
  const step=Math.PI/720;
  const min=Math.ceil((-thS-ringRot)/step),max=Math.floor((thS-ringRot)/step);
  const amplitude=Math.min(168,Math.max(50,RO*.096));
  for(let n=min;n<=max;n++){
    const a=n*step+ringRot,u=Math.abs(a)/thS;
    const bin=Math.min(31.999,u*32),i=bin|0,v=bin-i;
    const power=(spectrum[i]*(1-v)+spectrum[i+1]*v)*Math.min(1,(1-u)*12);
    if(power<.002)continue;
    const ca=Math.cos(a),sa=Math.sin(a);
    const base=RO+2+(n%20===0?9:n%5===0?5:2.5);
    const r=base+amplitude*power*(n%5===0?1:.77);
    draw(ca,sa,base,r,power,n);
  }
}
function canvasRuler(ca,sa,base,r,power,n){
  S.globalAlpha=Math.min(.88,power*2.7);
  S.lineWidth=n%5===0?2:1.4;
  S.beginPath();S.moveTo(ca*base,sa*base);S.lineTo(ca*r,sa*r);S.stroke();
  if(r-base>3){
    S.globalAlpha=Math.min(1,power*4);
    S.lineWidth=2.2;S.beginPath();S.moveTo(ca*(r-3),sa*(r-3));S.lineTo(ca*r,sa*r);S.stroke();
  }
}
const pulseWeight=k=>Math.min(1,(C.webPulseBase+C.webPulseAmp*layerEnv[k])*soundFX.web);
function drawStage(dt) {
  updateBeat(dt); updateCam(dt); updateOuter(dt);
  if (rnd() < dt * C.cometTrickle) spawnComet();
  webRot += dt * (0.03 + env * 0.12) * C.webSpin;
  updateRing(dt);
  for (let k = 0; k < 3; k++) layerEnv[k] *= Math.exp(-dt * 2.2);

  if(gpuFrame(dt))return;
  needCanvas();
  ensureStaticLayers();
  // background
  S.setTransform(DPR, 0, 0, DPR, 0, 0);
  S.globalCompositeOperation = 'source-over'; S.globalAlpha = 1;
  S.fillStyle = '#08090b'; S.fillRect(0, 0, W, H);

  // glow buffer (low-res, blurred later)
  const G = C.glow>0 ? glowC.x : null;
  if(G){
  G.setTransform(1, 0, 0, 1, 0, 0); G.clearRect(0, 0, glowC.width, glowC.height);
  camT(G, 1 / GS); G.globalCompositeOperation = 'lighter';
  }

  camTk(S, DPR, 1 - 0.1 * C.parallax);   // the web sits a little further back

  // inner web + pulsing layers
  S.save(); S.translate(cx, cy); S.rotate(webRot);
  const ws = 2 * R + 4;
  S.drawImage(webBase, -R - 2, -R - 2, ws, ws);
  S.globalCompositeOperation = 'lighter';
  webLayers.forEach((c, k) => { S.globalAlpha = pulseWeight(k); S.drawImage(c, -R - 2, -R - 2, ws, ws); });
  S.globalAlpha = 1;

  // runners: speed surges on the beat
  const tx=trailC.x;
  tx.globalCompositeOperation = 'destination-out';
  tx.fillStyle = `rgba(0,0,0,${frameAlpha(runnerDecay(),dt)})`; tx.fillRect(0, 0, ws, ws);
  tx.globalCompositeOperation = 'source-over';
  tx.save(); tx.translate(R + 2, R + 2); tx.lineCap = 'round';
  runTrails(dt,(x,y,u,v,width,a,id)=>{
    tx.strokeStyle=id===7?'#f0a6c6':'#fafbff'; tx.globalAlpha=a; tx.lineWidth=width;
    tx.beginPath(); tx.moveTo(x,y); tx.lineTo(u,v); tx.stroke();
  });
  tx.restore();
  S.drawImage(trailC, -R - 2, -R - 2, ws, ws);
  S.restore();
  camT(S, DPR);
  // ring occlusion: the web darkens toward the ring, separating the two planes
  if (C.ringShadow > 0) {
    const sg = S.createRadialGradient(cx, cy, R - 110, cx, cy, R);
    sg.addColorStop(0, 'rgba(4,5,6,0)'); sg.addColorStop(1, `rgba(4,5,6,${Math.min(1, 0.8 * C.ringShadow)})`);
    S.globalCompositeOperation = 'source-over'; S.globalAlpha = 1; S.fillStyle = sg;
    S.beginPath(); S.arc(cx, cy, R, 0, TAU); S.arc(cx, cy, R - 110, 0, TAU, true); S.fill('evenodd');
  }

  // comets
  S.save(); S.translate(cx, cy); S.globalCompositeOperation = 'lighter'; S.lineCap = 'round';
  if(G){G.save(); G.translate(cx, cy);}
  visitComets(dt,null,G);
  if(G) G.restore();
  S.restore();

  // outer wedges
  S.globalCompositeOperation = 'lighter';
  S.drawImage(laneC, 0, 0, W, H);
  // Far layers are composited from their own buffer.
  const F = farC.x;
  F.setTransform(1, 0, 0, 1, 0, 0); F.globalAlpha = 1; F.globalCompositeOperation = 'source-over'; F.clearRect(0, 0, farC.width, farC.height);
  camT(F, FS); F.globalCompositeOperation = 'lighter';
  S = F; drawOuterFar(); S = S_MAIN;
  S.save(); S.setTransform(DPR, 0, 0, DPR, 0, 0); S.globalCompositeOperation = 'lighter';
  if (HAS_FILTER && W<2500 && C.depthBlur > 0) S.filter = `blur(${C.depthBlur}px)`;
  S.globalAlpha = Math.min(1, C.depthDim); S.drawImage(farC, 0, 0, W, H);
  S.restore();
  // atmosphere: faint scattered light just beyond the ring
  if (C.atmos > 0) {
    const ag = S.createRadialGradient(cx, cy, RO, cx, cy, RO + (RMAX - RO) * 0.7);
    ag.addColorStop(0, `rgba(190,180,240,${Math.min(1, 0.07 * C.atmos)})`); ag.addColorStop(0.4, `rgba(150,145,210,${Math.min(1, 0.028 * C.atmos)})`); ag.addColorStop(1, 'rgba(0,0,0,0)');
    S.globalAlpha = 1; S.fillStyle = ag; S.beginPath(); S.arc(cx, cy, RMAX, 0, TAU); S.arc(cx, cy, RO, 0, TAU, true); S.fill('evenodd');
  }
  drawOuterNear();

  drawRing(dt);

  // composite soft glow
  S.setTransform(DPR, 0, 0, DPR, 0, 0);
  S.globalCompositeOperation = 'lighter';
  if(G){
  if (HAS_FILTER && W<2500) S.filter = 'blur(6px)';
  S.globalAlpha = Math.min(1, 0.9 * C.glow);
  S.drawImage(glowC, 0, 0, glowC.width * GS, glowC.height * GS);
  if (HAS_FILTER) S.filter = 'none';
  }
  S.globalAlpha = 1; S.globalCompositeOperation = 'source-over';

  drawBokeh(dt);
  if (C.vignette > 0) {
    S.setTransform(DPR, 0, 0, DPR, 0, 0);
    const vg = S.createRadialGradient(W * 0.45, H * 0.5, Math.min(W, H) * 0.35, W * 0.45, H * 0.5, Math.hypot(W, H) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${Math.min(1, 0.75 * C.vignette)})`);
    S.fillStyle = vg; S.fillRect(0, 0, W, H);
  }

  drawCallout();
}
