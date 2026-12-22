/** bank.js — 旅行などの積み立てを、ラグビーボールの貯金箱で見せる。
 *  ball()  : カードに置く貯金箱（下から あなた／相手 の色で貯まる）
 *  play()  : 積み立てたあとのミニゲーム（揺れる金貨を、タイミングを見て離す）
 *  記録は積み立てた時点で済んでいる。ゲームは入れる演出で、外れても金額には影響しない。 */
import { yen, esc, reduceMotion } from './ui.js';

const LEATHER = '#8A5A3B', SEAM = '#6B4329', EMPTY = '#EEE4D8';
// 金貨の面に入れる印（スクラムのアーチ）。金色の上なので、地は丸くくり抜いて使う
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#F2F4F1"/><g fill="#1F2A44"><circle cx="12" cy="46" r="5.4"/><circle cx="19" cy="34" r="5.4"/><circle cx="26.5" cy="22.5" r="5.4"/></g><g fill="#8DA36B"><circle cx="52" cy="46" r="5.4"/><circle cx="45" cy="34" r="5.4"/><circle cx="37.5" cy="22.5" r="5.4"/></g><circle cx="32" cy="42" r="7.6" fill="#B88A3B"/></svg>`;

/** 縫い目と投入口（ボールの上に重ねる）。viewBox 0 0 200 130、ボールは中心 (100,72) 横 92・縦 54 */
const DECOR = `
  <ellipse cx="100" cy="72" rx="92" ry="54" fill="none" stroke="${SEAM}" stroke-width="4"/>
  <path d="M14 72 Q100 46 186 72" stroke="#fff" stroke-width="2" fill="none" opacity=".35"/>
  <path d="M14 72 Q100 98 186 72" stroke="#fff" stroke-width="2" fill="none" opacity=".2"/>
  <g stroke="#F7F1E8" stroke-width="3" stroke-linecap="round"><line x1="74" y1="40" x2="126" y2="40"/>${[80, 92, 104, 116].map(x => `<line x1="${x + 4}" y1="35" x2="${x + 4}" y2="45"/>`).join('')}</g>
  <rect x="80" y="16" width="40" height="8" rx="4" fill="#3E2716"/>`;

let uid = 0;
/** 貯金箱。mine/hers は金額、target は目標。from を渡すと、その割合から伸びる */
export function ball({ mine, hers, target, from = null, label = '' }) {
  const id = 'b' + (++uid), T = Math.max(target, 1);
  const top = 18, bot = 126, h = bot - top;
  const yOf = v => bot - Math.min(1, v / T) * h;
  const yMe = yOf(mine), yAll = yOf(mine + hers);
  const pct = Math.min(100, Math.round((mine + hers) / T * 100));
  const anim = (to, fromV) => from == null || reduceMotion() ? '' : `<animate attributeName="y" from="${yOf(fromV)}" to="${to}" dur=".9s" begin=".55s" fill="freeze" calcMode="spline" keySplines=".2 .7 .2 1"/>`;
  return `<svg class="ball" viewBox="0 0 200 130" role="img" aria-label="${esc(label)}目標の ${pct}% まで貯まっています">
    <defs><clipPath id="${id}"><ellipse cx="100" cy="72" rx="92" ry="54"/></clipPath></defs>
    <g clip-path="url(#${id})">
      <rect x="0" y="0" width="200" height="130" fill="${EMPTY}"/>
      <rect x="0" y="${from == null ? yAll : yOf(from.mine + from.hers)}" width="200" height="130" fill="var(--her)">${anim(yAll, from ? from.mine + from.hers : 0)}</rect>
      <rect x="0" y="${from == null ? yMe : yOf(from.mine)}" width="200" height="130" fill="var(--me)">${anim(yMe, from ? from.mine : 0)}</rect>
      <rect x="0" y="0" width="200" height="130" fill="${LEATHER}" opacity=".12"/>
    </g>
    ${DECOR}
    ${from && !reduceMotion() ? `<g class="drop"><circle cx="100" cy="0" r="9" fill="#B88A3B" stroke="#8E6A2B" stroke-width="2"/></g>` : ''}
    <text x="100" y="80" text-anchor="middle" class="ball-pct">${pct}%</text>
  </svg>`;
}

/* ---------------- ミニゲーム ---------------- */
const W = 360, H = 480, SLOT = { x: 180, y: 300, w: 52 }, G = 1500, FLOOR = H - 16, PIVOT = { x: 180, y: 34 }, ROPE = 100;
/** 金額が大きいほど金貨が大きく（投入口に通りにくく）、速く揺れる */
const radiusOf = a => 10 + 14.5 * Math.min(1, Math.max(0, Math.log10(Math.max(a, 1000) / 1000) / Math.log10(30)));
const speedOf = a => 2.2 + Math.min(1.8, Math.log10(Math.max(a, 1000) / 1000) * 1.2);

/** 積み立てたあとに開く。閉じると解決する */
export function play(amount, potName) {
  return new Promise(done => {
    const dlg = document.createElement('dialog');
    dlg.className = 'game';
    dlg.innerHTML = `<div class="game-top"><div><b>${esc(potName)}</b><span class="label">${yen(amount)} を入れる</span></div><button class="btn text" id="gClose">閉じる</button></div>
      <canvas width="${W}" height="${H}" aria-label="揺れている金貨を、画面を押して投入口に落とすゲーム"></canvas>
      <p class="game-msg" aria-live="polite">揺れている金貨を、画面を押して離します。</p>
      <p class="muted game-note">積み立ては記録済みです。外れても金額は変わりません。</p>`;
    document.body.append(dlg); dlg.showModal();
    const cv = dlg.querySelector('canvas'), ctx = cv.getContext('2d'), msg = dlg.querySelector('.game-msg');
    const ballImg = new Image(); ballImg.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 130"><ellipse cx="100" cy="72" rx="92" ry="54" fill="${LEATHER}"/>${DECOR}</svg>`);
    const markImg = new Image(); markImg.src = 'data:image/svg+xml,' + encodeURIComponent(MARK);
    const r = radiusOf(amount), speed = speedOf(amount), t0 = performance.now();
    let coin, tries = 0, won = false, flash = 0, raf, last = performance.now();
    // ボールの絵は 200x130 を 1.4 倍。投入口（絵の y=20）が SLOT.y に来る
    const S = 1.4, B = { x: SLOT.x - 100 * S, y: SLOT.y - 20 * S, w: 200 * S, h: 130 * S };
    const reset = () => { coin = { held: true, x: PIVOT.x, y: PIVOT.y + ROPE, vx: 0, vy: 0, a: 0 }; };
    const swing = () => {
      const t = (performance.now() - t0) / 1000, A = 0.95, th = A * Math.sin(t * speed), w = A * speed * Math.cos(t * speed);
      return { x: PIVOT.x + ROPE * Math.sin(th), y: PIVOT.y + ROPE * Math.cos(th), vx: ROPE * w * Math.cos(th), vy: -ROPE * w * Math.sin(th) };
    };
    reset();
    const release = () => { if (!coin.held || won) return; Object.assign(coin, swing(), { held: false }); tries++; msg.textContent = ''; };
    cv.addEventListener('pointerdown', release);
    dlg.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest('button')) return; e.preventDefault(); release(); } });

    function step(dt) {
      if (coin.held) { Object.assign(coin, swing()); return; }
      coin.vy += G * dt; coin.x += coin.vx * dt; coin.y += coin.vy * dt; coin.a += coin.vx * dt / r;
      if (coin.x < r) { coin.x = r; coin.vx *= -0.6; } if (coin.x > W - r) { coin.x = W - r; coin.vx *= -0.6; }
      const L = SLOT.x - SLOT.w / 2, R = SLOT.x + SLOT.w / 2;
      if (!coin.inside) {
        for (const ex of [L, R]) {   // 投入口のふち
          const dx = coin.x - ex, dy = coin.y - SLOT.y, d = Math.hypot(dx, dy);
          if (d < r && d > 0) { const nx = dx / d, ny = dy / d, vn = coin.vx * nx + coin.vy * ny; if (vn < 0) { coin.vx -= 1.55 * vn * nx; coin.vy -= 1.55 * vn * ny; } coin.x = ex + nx * r; coin.y = SLOT.y + ny * r; }
        }
        // ボールの上面（楕円の上をなぞる）
        const rx = 92 * S, ry = 54 * S, cy = B.y + 72 * S, u = (coin.x - SLOT.x) / rx;
        if (Math.abs(u) < 1 && (coin.x < L || coin.x > R)) {
          const surf = cy - ry * Math.sqrt(1 - u * u);
          if (coin.y + r > surf && coin.vy > 0 && coin.y < surf + 20) { coin.y = surf - r; coin.vy *= -0.4; coin.vx = coin.vx * 0.9 + u * 120; }
        }
        if (coin.y - r * 0.2 > SLOT.y && coin.x > L && coin.x < R) { coin.inside = true; coin.vx = 0; }
      }
      if (coin.inside && coin.y > SLOT.y + 60) return win();
      if (coin.y > FLOOR - r) { coin.y = FLOOR - r; coin.vy *= -0.35; coin.vx *= 0.8; coin.missAt ??= performance.now(); }
      if (coin.missAt && performance.now() - coin.missAt > 600) { reset(); msg.textContent = 'もう一回。'; }
      if (Math.hypot(coin.vx, coin.vy) < 25 && !coin.inside) { coin.still = (coin.still || 0) + dt; if (coin.still > 1.2) { reset(); msg.textContent = 'もう一回。'; } } else coin.still = 0;
    }
    function win() {
      won = true; flash = 1; navigator.vibrate?.(30);
      coin = { held: false, x: -99, y: -99, vx: 0, vy: 0, a: 0 };
      msg.innerHTML = `<b>入りました！</b> ${tries === 1 ? '一回で入りました。' : `${tries}回目で入りました。`}`;
      dlg.querySelector('#gClose').textContent = 'もどる';
      dlg.querySelector('#gClose').classList.replace('text', 'tonal');
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      if (flash > 0) { ctx.fillStyle = `rgba(184,138,59,${flash * .3})`; ctx.beginPath(); ctx.arc(SLOT.x, SLOT.y + 60, 170 * (1.2 - flash * .2), 0, 7); ctx.fill(); flash = Math.max(0, flash - 0.02); }
      ctx.fillStyle = '#DCE1E2'; ctx.fillRect(0, FLOOR, W, H - FLOOR);
      if (ballImg.complete) ctx.drawImage(ballImg, B.x, B.y, B.w, B.h);
      if (coin.held) { ctx.strokeStyle = '#8C95A6'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(PIVOT.x, PIVOT.y); ctx.lineTo(coin.x, coin.y); ctx.stroke(); ctx.fillStyle = '#5C6679'; ctx.beginPath(); ctx.arc(PIVOT.x, PIVOT.y, 3, 0, 7); ctx.fill(); }
      ctx.save();
      if (coin.inside) { ctx.beginPath(); ctx.rect(0, 0, W, SLOT.y); ctx.clip(); }
      ctx.translate(coin.x, coin.y); ctx.rotate(coin.a);
      ctx.fillStyle = '#B88A3B'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.strokeStyle = '#8E6A2B'; ctx.lineWidth = 2; ctx.stroke();
      if (markImg.complete) { const s = r * 1.5; ctx.drawImage(markImg, -s / 2, -s / 2, s, s); }
      ctx.restore();
    }
    function loop(now) { const dt = Math.min(0.033, (now - last) / 1000); last = now; for (let i = 0; i < 3; i++) if (!won) step(dt / 3); draw(); raf = requestAnimationFrame(loop); }
    raf = requestAnimationFrame(loop);
    const close = () => { cancelAnimationFrame(raf); dlg.close(); dlg.remove(); done(won); };
    dlg.querySelector('#gClose').onclick = close;
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  });
}

/* ---------------- 旅行の絵（積み立てが進むと、ピースが埋まって絵が現れる） ---------------- */
/** 旅の一番の目的（ひとつだけ選ぶ）。画像は img/trip/<key>-<季節>.webp */
export const SCENES = [
  ['sea', '海・島'], ['mountain', '山・高原'], ['lake', '湖・川・滝'], ['field', '花畑・田園'],
  ['city', '都会'], ['oldtown', '日本の古い町並み'], ['abroad', '海外の街'], ['onsen', '温泉宿'], ['fun', '遊園地・お祭り'],
];
export const sceneName = k => SCENES.find(s => s[0] === k)?.[1] || '';
/** 季節：期日の月（なければ今月）で決める */
export function seasonOf(date) {
  const m = date ? +date.slice(5, 7) : new Date().getMonth() + 1;
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}
/** 決まった9種類だけを使う（相手の積み立てから写した値も、ここで確かめる） */
export const sceneSrc = (scene, date) => SCENES.some(x => x[0] === scene) ? `img/trip/${scene}-${seasonOf(date)}.webp` : 'img/icon/icon-192.png';

const COLS = 6, ROWS = 4, N = COLS * ROWS;
/** pot ごとに決まった順でピースを外す（毎回同じ順） */
function order(seed) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const a = [...Array(N).keys()];
  for (let i = N - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** 絵。ratio は 0〜1、fromRatio を渡すとその間のピースが順に外れる */
export function picture({ pot, ratio, fromRatio = null }) {
  const shown = Math.floor(Math.min(1, ratio) * N + 1e-9), before = fromRatio == null ? shown : Math.floor(Math.min(1, fromRatio) * N + 1e-9);
  const ord = order(pot.pair_ref || pot.id), rank = new Map(ord.map((cell, i) => [cell, i]));
  const tiles = Array.from({ length: N }, (_, cell) => {
    const r = rank.get(cell);
    if (r < before) return '<i class="off"></i>';
    if (r < shown) return `<i class="go" style="--d:${(r - before) * 90 + 500}ms"></i>`;
    return '<i></i>';
  }).join('');
  return `<div class="trip-pic ${ratio >= 1 ? 'done' : ''}"><img src="${sceneSrc(pot.scene, pot.due_date)}" alt="${esc(sceneName(pot.scene))}の絵" loading="lazy" decoding="async">
    <div class="tiles" aria-hidden="true">${tiles}</div>
    <span class="pic-count">${shown} / ${N} ピース</span></div>`;
}
