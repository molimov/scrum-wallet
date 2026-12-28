/** intro.js — 最初の動画（約7.7秒）。棒人間の8人対8人がスクラムを組み、汗が金色のボールになって、ロゴになる
 *  動画ファイルは使わず、SVG を画面の中で動かす（design/viz/17-stick.html の試作と同じ動き）。
 *  playIntro({ names }) で全画面に重ねて流し、終わるかスキップで消える。names を渡すと最後にロゴの下に出す（二人がつながったとき） */
import { store } from './store.js';

const SEEN = 'wallet.intro.seen';               // この端末で一度見た
const PAIRED = id => `wallet.intro.pair.${id}`;  // この二人のつながりで一度見た
let running = null;

export function playIntro({ names = '' } = {}) {
  if (running) return running;
  const box = document.createElement('div');
  box.className = 'intro';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'はじめの動画');
  box.innerHTML = `<svg viewBox="0 0 360 640" role="img" aria-label="スクラムが組み上がり、汗が金色のボールになり、SCRUM WALLET のロゴになる動画">
        <g id="field"></g>
        <rect id="tile" rx="34" fill="#FFFFFF" opacity="0"/>
        <g id="shadows"></g>
        <g id="bodies"></g>
        <g id="drops"></g>
        <g id="ghost" opacity="0">
          <path id="roof" fill="none" stroke="#1F2A44" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
          <circle id="gcoin" fill="none" stroke="#B88A3B" stroke-width="2.4"/>
          <circle id="gcoin2" fill="none" stroke="#B88A3B" stroke-width="1.2"/>
        </g>
                <circle id="ball" fill="#B88A3B"/>
        <circle id="ring" fill="none" stroke="#F2F4F1" stroke-width="3.8" stroke-opacity=".6" opacity="0"/>
        <g id="words" font-family="Archivo, Roboto, sans-serif" font-weight="800" font-size="27" fill="#1F2A44" style="font-stretch:112%">
          <text id="w1" text-anchor="end">SCRUM</text>
          <text id="w2" text-anchor="start">WALLET</text>
        </g>
        <text id="names" text-anchor="middle" font-family="Noto Sans JP, sans-serif" font-weight="500" font-size="16" fill="#5C6679" opacity="0"></text>
      </svg>
    <button class="intro-skip" type="button">スキップ</button>`;
  document.body.append(box);
  const prevFocus = document.activeElement;
  const skipBtn = box.querySelector('.intro-skip');
  // 縦長の画面では切れ目なく画面いっぱいに、横長（パソコン）では全体が入るように
  const fit = () => box.querySelector('svg').setAttribute('preserveAspectRatio', innerWidth / innerHeight < 9 / 16 ? 'xMidYMid slice' : 'xMidYMid meet');
  fit(); addEventListener('resize', fit);
  skipBtn.focus({ preventScroll: true });

  // ---------- 道具 ----------
  const NS = 'http://www.w3.org/2000/svg', $ = id => box.querySelector('#' + id);
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => clamp((t - a) / (b - a));                 // t を a〜b の 0〜1 に
  const inOut = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const out = x => 1 - Math.pow(1 - x, 3);
  const inQ = x => x * x * x;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(a.substr(i, 2), 16), parseInt(b.substr(i, 2), 16), k)).toString(16).padStart(2, '0')).join('');
  const C = { ink: '#1F2A44', sage: '#8DA36B', gold: '#B88A3B', fa: '#E7ECE4', fb: '#EEF1EB', sweat: '#9FB3C8' };
  const END = 7.7;

  // ---------- カメラ（ロゴの 64 の升目を、そのまま世界の単位にする） ----------
  // 世界：x 横、y 上、z 手前。地面は y=0。ロゴ座標 (lx, ly) は 世界 (lx-32, 58-ly) に当たる
  const CX = 180, CY = 300, TARGET_Y = 24, D = 260;
  function cam(t) {
    // 角度：上から 90° → 0.6〜2.4s で 10° → 4.6s で 0°（最後はロゴと寸分違わず平らに）
    const p1 = inOut(seg(t, .6, 2.4)), p2 = inOut(seg(t, 2.4, 4.6));
    const pitch = (90 - 80 * p1 - 10 * p2) * Math.PI / 180;
    const k = lerp(lerp(3.0, 2.6, p1), 2.4, p2);                    // 拡大（最後はロゴが 154px 幅）
    return { s: Math.sin(pitch), c: Math.cos(pitch), k };
  }
  function P(v, x, y, z) {
    y -= TARGET_Y;
    const u = y * v.c - z * v.s, w = y * v.s + z * v.c, sc = D / (D - w);
    return { x: CX + x * sc * v.k, y: CY - u * sc * v.k, sc: sc * v.k };
  }

  // ---------- 人：8人対8人。組み方はスクラムの決まりどおり（最後はロゴの丸 3つずつに重なる） ----------
  const R = 5.4, NECK = 2.5, BACK = 10, HY = 11.5, HEAD0 = 3.3;   // ロゴの丸の半径、首、背中の長さ、頭の高さ、棒人間の頭の半径
  const W = { back: 1.5, shoulder: 1.3, thigh: 1.3, shin: 1.3, arm: 1.2 }, EDGE = 0, HEADLINE = 1.2;   // 棒人間：線は同じ細さ、縁なし。HEADLINE は頭の輪の太さ
  const DOT = { inner: [-5.5, 35.5], mid: [-13, 24], outer: [-20, 12] };
  // 1チームの8人。h = 頭の位置 [u 前（相手の方）, v その人から見て右]。
  // arms = [左腕, 右腕]：誰の体のどこに掛けるか（掛ける相手から見た u, v と、高さ y）。高さで上下が決まる（上に重なる腕ほど y が大きい）
  //  1 左プロップ：頭は相手の右プロップの外側。左腕は相手の右プロップの右腕の内側から背中へ（その腕の下）。右腕はフッカーの腰へ（フッカーの腕の下）
  //  2 フッカー  ：頭は相手の右プロップと相手のフッカーのあいだ。両腕を両プロップの肩の上から回す（いちばん上）
  //  3 右プロップ：頭は相手のフッカーと左プロップのあいだ。左腕はフッカーの腰へ。右腕は相手の左プロップの背中へ（相手の腕の上）
  //  4・5 ロック ：頭はプロップとフッカーの腰のあいだ。内側の腕で互いの腰を抱え（4が上）、外側の腕はプロップの脚のあいだからパンツをつかむ
  //  6・7 フランカー：頭はプロップの腰の外側。内側の腕をロックの背中に掛ける（上）。外側の腕は空ける
  //  8 ナンバーエイト：頭は二人のロックの腰のあいだ。両腕でロックの腰の外側を抱える
  const T = [
    { h: [1.5, -9.5],   dot: 'inner',             arms: [{ opp: 2, at: [-6, 2.5, 13] },     { mate: 1, at: [-8, 2, 12.8] }] },
    { h: [1.5, 0],      dot: 'inner', main: true, arms: [{ mate: 0, at: [-4, -3.5, 14.5] }, { mate: 2, at: [-4, 3.5, 14.5] }] },
    { h: [1.5, 9.5],    dot: 'inner',             arms: [{ mate: 1, at: [-8, -2, 12.8] },   { opp: 0, at: [-6, -2.5, 14] }] },
    { h: [-9.5, -4.75], dot: 'mid',   main: true, arms: [{ mate: 0, at: [-15, 0, 8] },      { mate: 4, at: [-7, 2, 13.6] }] },
    { h: [-9.5, 4.75],  dot: 'mid',               arms: [{ mate: 3, at: [-7, -2, 12.6] },   { mate: 2, at: [-15, 0, 8] }] },
    { h: [-10, -14.5],  dot: 'mid',               arms: [{ self: [-2, -5.5, 7] },           { mate: 3, at: [-6, -1, 14.2] }] },
    { h: [-10, 14.5],   dot: 'mid',               arms: [{ mate: 4, at: [-6, 1, 14.2] },    { self: [-2, 5.5, 7] }] },
    { h: [-20.5, 0],    dot: 'outer', main: true, arms: [{ mate: 3, at: [-11, -2.5, 13.8] }, { mate: 4, at: [-11, 2.5, 13.8] }] },
  ];
  // 紺（f=1、前が +x、右が +z）と若草（f=-1）。頭が互い違いに入るよう、チームを横に半人分ずらす
  const players = [];
  [1, -1].forEach(f => T.forEach((q, ti) => players.push({ f, ti, mates: f > 0 ? 0 : 8, opps: f > 0 ? 8 : 0,
    x0: f * q.h[0], z0: f * (q.h[1] - 2.4), end: f > 0 ? DOT[q.dot] : [-DOT[q.dot][0], DOT[q.dot][1]],
    main: !!q.main, col: f > 0 ? C.ink : C.sage, ph: rnd() * 6.28 })));
  const BALL = { x: 0, y: 16, r: 7.6 };        // ロゴの金貨 32,42

  // 地面：しま模様（縦の帯）と真ん中の線
  const fieldG = $('field');
  const bands = [];
  for (let i = -16; i < 16; i++) bands.push(el('polygon', { fill: i % 2 ? C.fa : C.fb }, fieldG));
  const midLine = el('polyline', { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2 }, fieldG);
  const shadows = players.map(() => el('ellipse', { fill: '#1F2A44', opacity: .08 }, $('shadows')));
  // 体の部品は1本ずつ。誰の部品でも、奥（下）にあるものから描く。部品ごとに細い地の色の縁を下に敷く
  const PARTS = ['thighL', 'shinL', 'thighR', 'shinR', 'back', 'shoulder', 'armL', 'armR'];
  const people = players.map(p => ({
    L: PARTS.reduce((o, k) => (o[k] = [el('line', { stroke: '#F2F4F1', 'stroke-linecap': 'round' }, $('bodies')),
                                       el('line', { stroke: p.col, 'stroke-linecap': 'round' }, $('bodies'))], o), {}),
    head: el('circle', { fill: '#F2F4F1', stroke: p.col }, $('bodies')),
  }));

  // 汗：両チームの誰かから少しずつ滴る → 一度地面に落ちる → 地面を伝ってボールへ流れていく
  const G = 260;                               // 重力（世界の単位/秒²）
  const drops = [];
  for (let i = 0; i < 64; i++) {
    const pi = Math.floor(rnd() * players.length), t0 = 2.3 + (i / 64) * .6 + rnd() * .08;   // カメラが水平になってから
    drops.push({ pi, t0, ox: (rnd() - .5) * 3, oz: (rnd() - .5) * 3, slide: .35 + rnd() * .15, e: el('circle', { r: 1, fill: C.sweat, opacity: 0 }, $('drops')) });
  }

  const fold = t => inOut(seg(t, 2.7, 3.4));                               // 体が頭へたたまれていく
  const headR = t => lerp(HEAD0, R, inOut(seg(t, 2.6, 3.3)));                 // 棒人間の頭 → ロゴの丸
  const lift = t => inOut(seg(t, 2.65, 3.5));                               // 押し合って少し上がり、アーチに
  const rise = t => inOut(seg(t, 4.0, 4.5));                                // 汗が集まりきったら、ボールが金貨の位置へ
  // チーム全員で一体になって押す：両チームが同じ瞬間に、少しためてから勢いよく押す。これを3回（だんだん強く）
  const PUSHES = [[.45, 1], [1.15, 1.2], [1.85, 1.45]];   // [押す瞬間, 強さ]
  const shove = t => PUSHES.reduce((a, [t0, k]) => a
    - .35 * k * Math.sin(Math.PI * seg(t, t0 - .2, t0))                              // ため（少し引く）
    + k * out(seg(t, t0, t0 + .12)) * (1 - inOut(seg(t, t0 + .2, t0 + .55))), 0);   // ぐっと押して、戻る
  // 3回目のあと、最前列が浮く（押し勝った力で持ち上がる）→ そのままアーチ＝ロゴへ
  const float = t => inOut(seg(t, 2.3, 2.7));
  function headPos(p, t) {
    const l = lift(t), live = 1 - l, k = shove(t);
    const front = p.ti < 3 ? 1 : p.ti < 7 ? .35 : .1;                     // 浮くのは最前列、後ろほど少し
    return { x: lerp(p.x0, p.end[0], l) + p.f * k * 1.6 * live,           // 前へ
             y: lerp(HY, p.end[1], l) + (-k * .7 + float(t) * 4 * front) * live, z: lerp(p.z0, 0, l) };
  }
  // 汗1粒の位置（なければ null）。着いたら 'in'
  function dropAt(d, t) {
    const q = t - d.t0; if (q <= 0) return null;
    const h = headPos(players[d.pi], d.t0), sx = h.x + d.ox, sy = Math.max(1, h.y - 3), sz = h.z + d.oz;
    const tf = Math.sqrt(2 * sy / G);
    if (q < tf) return { x: sx, y: sy - G * q * q / 2, z: sz, fall: true };            // まっすぐ下へ落ちる
    const r = (q - tf - .08) / d.slide;                                                // 地面で一瞬止まって
    if (r < 0) return { x: sx, y: .5, z: sz };
    if (r >= 1) return 'in';
    const e = inOut(r);                                                                // 地面を伝ってボールへ
    return { x: lerp(sx, BALL.x, e), y: .5, z: lerp(sz, 0, e), near: r > .85 };
  }

  function render(t) {
    const v = cam(t);
    // 地面
    const fieldOp = 1 - seg(t, 4.2, 4.8);
    fieldG.setAttribute('opacity', fieldOp);
    bands.forEach((b, j) => {
      const i = j - 16, x0 = i * 15, x1 = x0 + 15, z0 = -900, z1 = 150;   // 奥まで続く芝（カメラが下りると地平線になる）
      const q = [P(v, x0, 0, z0), P(v, x1, 0, z0), P(v, x1, 0, z1), P(v, x0, 0, z1)];
      b.setAttribute('points', q.map(a => `${a.x},${a.y}`).join(' '));
    });
    const m0 = P(v, 0, 0, -900), m1 = P(v, 0, 0, 150);
    midLine.setAttribute('points', `${m0.x},${m0.y} ${m1.x},${m1.y}`);

    const f = fold(t), hr = headR(t), limbOp = 1 - seg(t, 2.95, 3.45), extraOp = 1 - seg(t, 3.35, 3.6);
    const H = players.map(p => headPos(p, t)), items = [];
    const depth = (y, z) => (y - TARGET_Y) * v.s + z * v.c;               // 大きいほど手前（上）
    players.forEach((p, i) => {
      const h = H[i], O = people[i], q = T[p.ti], pOp = p.main ? 1 : extraOp;
      // その人から見た位置 → 世界。相手の体の位置は、その相手から見た位置で決める（揺れても組みが外れない）
      const at = (k, [du, dv, y]) => { const g = H[k], fk = players[k].f; return [g.x + fk * du, y + g.y - HY, g.z + fk * dv]; };
      const own = (du, dv, y) => at(i, [du, dv, y]);
      const toHead = a => [lerp(a[0], h.x, f), lerp(a[1], h.y, f), lerp(a[2], h.z, f)];   // 押し合いのあとは頭へたたむ
      const part = (k, a, b) => {
        const A = toHead(a), B = toHead(b), PA = P(v, ...A), PB = P(v, ...B), sc = (PA.sc + PB.sc) / 2, w = W[k.replace(/[LR]$/, '')];
        O.L[k].forEach((e, j) => { e.setAttribute('x1', PA.x); e.setAttribute('y1', PA.y); e.setAttribute('x2', PB.x); e.setAttribute('y2', PB.y);
          e.setAttribute('stroke-width', (w + (j ? 0 : EDGE * 2 * (1 - f))) * sc); e.setAttribute('opacity', pOp * limbOp); });
        items.push({ els: O.L[k], w: depth((A[1] + B[1]) / 2, (A[2] + B[2]) / 2) });
      };
      const hipU = -NECK - BACK;
      part('back', own(-NECK, 0, 12), own(hipU, 0, 13));
      part('shoulder', own(-NECK, -1.2, 12), own(-NECK, 1.2, 12));
      const dx = p.f * shove(t) * 1.6 * (1 - lift(t));                       // 押しても足は地面に着いたまま（脚が伸びる）
      [-1, 1].forEach(sd => { const n = sd < 0 ? 'L' : 'R';
        const hip = own(hipU, sd * 2.8, 13), knee = own(hipU - 1.2, sd * 2.6, 5.2), foot = own(hipU - 7.5, sd * 3.2, 0);
        knee[0] -= dx * .5; foot[0] -= dx;
        part('thigh' + n, hip, knee); part('shin' + n, knee, foot);
        const a = q.arms[sd < 0 ? 0 : 1];
        const to = a.self ? own(...a.self) : at(a.mate != null ? p.mates + a.mate : p.opps + a.opp, a.at);
        part('arm' + n, own(-NECK, sd * 1.2, 12), to);
      });
      const hp = P(v, h.x, h.y, h.z);
      O.head.setAttribute('cx', hp.x); O.head.setAttribute('cy', hp.y); O.head.setAttribute('r', hr * hp.sc);
      O.head.setAttribute('stroke-width', HEADLINE * hp.sc * (1 - f)); O.head.setAttribute('fill', mix('#F2F4F1', p.col, f));   // 白抜きの頭 → たたむとロゴの丸 O.head.setAttribute('opacity', pOp);
      items.push({ els: [O.head], w: depth(h.y + 1.7, h.z) });   // 頭は背中より上、上から掛かる腕より下
      // 影（体の真ん中の下）
      const sp = P(v, h.x - p.f * 7, 0, h.z);
      shadows[i].setAttribute('cx', sp.x); shadows[i].setAttribute('cy', sp.y);
      shadows[i].setAttribute('rx', 6 * sp.sc); shadows[i].setAttribute('ry', 4 * sp.sc * Math.max(.08, v.s));
      shadows[i].setAttribute('opacity', .06 * fieldOp * pOp);
    });
    items.sort((a, b) => a.w - b.w).forEach(it => it.els.forEach(e => $('bodies').append(e)));   // 奥（下）から手前（上）へ

    // 汗 → 地面 → 金色のボール
    let landed = 0;
    drops.forEach(d => {
      const a = dropAt(d, t);
      if (a === 'in') { landed++; d.e.setAttribute('opacity', 0); return; }
      if (!a) { d.e.setAttribute('opacity', 0); return; }
      const s2 = P(v, a.x, a.y, a.z);
      d.e.setAttribute('cx', s2.x); d.e.setAttribute('cy', s2.y); d.e.setAttribute('r', (a.fall ? 1 : 1.15) * s2.sc);
      d.e.setAttribute('fill', a.near ? C.gold : C.sweat);
      d.e.setAttribute('opacity', .9);
    });
    const ballR = BALL.r * Math.sqrt(landed / drops.length);
    const by = lerp(Math.max(ballR, .5), BALL.y, rise(t));         // はじめは地面に乗っている
    const bp = P(v, BALL.x, by, 0);
    $('ball').setAttribute('cx', bp.x); $('ball').setAttribute('cy', bp.y); $('ball').setAttribute('r', ballR * bp.sc);

    // 屋根とコインを薄く投影（同じ形）
    const g = seg(t, 4.3, 4.7) * (1 - seg(t, 5.0, 5.4)), gs = lerp(1.18, 1, out(seg(t, 4.3, 5.0)));
    $('ghost').setAttribute('opacity', .28 * g);
    const r1 = P(v, -34 * gs, 4, 0), r2 = P(v, 0, 24 + 22 * gs, 0), r3 = P(v, 34 * gs, 4, 0);
    $('roof').setAttribute('d', `M${r1.x},${r1.y} L${r2.x},${r2.y} L${r3.x},${r3.y}`);
    $('roof').setAttribute('stroke-width', 3 * v.k);
    $('gcoin').setAttribute('cx', bp.x); $('gcoin').setAttribute('cy', bp.y); $('gcoin').setAttribute('r', BALL.r * 1.35 * gs * bp.sc);
    $('gcoin2').setAttribute('cx', bp.x); $('gcoin2').setAttribute('cy', bp.y); $('gcoin2').setAttribute('r', BALL.r * 1.05 * gs * bp.sc);

    // 元のロゴを強調（角丸の台と、金貨の輪）
    const e = out(seg(t, 4.9, 5.5)), tileS = lerp(.9, 1, e) * 64 * v.k;
    $('tile').setAttribute('width', tileS); $('tile').setAttribute('height', tileS);
    $('tile').setAttribute('x', CX - tileS / 2); $('tile').setAttribute('y', CY - tileS / 2);
    $('tile').setAttribute('rx', 14 * v.k * lerp(.9, 1, e));
    $('tile').setAttribute('opacity', e);
    $('ring').setAttribute('cx', bp.x); $('ring').setAttribute('cy', bp.y); $('ring').setAttribute('r', 4 * bp.sc);
    $('ring').setAttribute('opacity', seg(t, 5.2, 5.5));

    // SCRUM ←→ WALLET が走ってきて、ぶつかって、整列する
    const run = inQ(seg(t, 5.4, 6.2));                 // だんだん速く
    const hit = seg(t, 6.2, 6.7), back = Math.sin(hit * Math.PI) * (1 - hit) * 10;
    const gap = 6;                                      // 整列したときの、二語のあいだ（半分）
    const overlap = (t > 6.2 && t < 6.7) ? (1 - out(hit)) * 4 : 0;
    const wy = CY + 32 * v.k + 52;
    $('w1').setAttribute('x', t < 6.2 ? lerp(-10, CX - gap, run) : CX - gap + overlap - back);
    $('w2').setAttribute('x', t < 6.2 ? lerp(370, CX + gap, run) : CX + gap - overlap + back);
    $('w1').setAttribute('y', wy); $('w2').setAttribute('y', wy);
    const squash = t > 6.2 && t < 6.45 ? 1 - .12 * Math.sin(seg(t, 6.2, 6.45) * Math.PI) : 1;
    $('w1').setAttribute('transform', `translate(${CX - gap},${wy}) scale(${squash},1) translate(${-(CX - gap)},${-wy})`);
    $('w2').setAttribute('transform', `translate(${CX + gap},${wy}) scale(${squash},1) translate(${-(CX + gap)},${-wy})`);
    $('words').setAttribute('opacity', t < 5.4 ? 0 : 1);
    // 二人がつながったときだけ、最後に二人の名前（表示名）を出す
    $('names').setAttribute('x', CX); $('names').setAttribute('y', wy + 36);
    $('names').setAttribute('opacity', names ? out(seg(t, 6.5, 7.1)) : 0);

  }

  $('names').textContent = names;   // 表示名は textContent で入れる（HTML にしない）
  let t = 0, last = null, done = false, raf = 0;
  running = new Promise(resolve => {
    const finish = () => {
      if (done) return; done = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey, true); removeEventListener('resize', fit);
      box.classList.add('out');
      setTimeout(() => { box.remove(); running = null; prevFocus?.focus?.({ preventScroll: true }); resolve(); }, 300);
    };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); finish(); } if (e.key === 'Tab') { e.preventDefault(); skipBtn.focus(); } };
    addEventListener('keydown', onKey, true);
    skipBtn.onclick = finish;
    const frame = now => {
      if (last != null) t = Math.min(END, t + (now - last) / 1000);
      last = now; render(t);
      if (t >= END) { setTimeout(finish, 400); return; }
      raf = requestAnimationFrame(frame);
    };
    document.fonts.ready.then(() => { if (!done) raf = requestAnimationFrame(frame); });
  });
  return running;
}

/** 二人の表示名（つながっているときだけ） */
export const pairNames = () => store.partner && store.me ? `${store.me.display_name || 'あなた'} × ${store.partner.profile.display_name || '相手'}` : '';

/** 起動時：この端末で初めてなら流す。二人がつながったら、二人とも一度だけ名前入りで流す */
export function introOnBoot() {
  const check = () => {
    const ps = store.partnership, paired = ps?.status === 'accepted' && store.partner;
    if (!localStorage.getItem(SEEN)) {
      localStorage.setItem(SEEN, '1');
      if (paired) localStorage.setItem(PAIRED(ps.id), '1');
      playIntro({ names: pairNames() });
    } else if (paired && !localStorage.getItem(PAIRED(ps.id))) {
      localStorage.setItem(PAIRED(ps.id), '1');
      playIntro({ names: pairNames() });
    }
  };
  check();
  store.onChange(check);
}
