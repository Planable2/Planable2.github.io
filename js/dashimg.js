// ===== ภาพแดชบอร์ดหน้าแรก (owner 2026-12-18: บันทึกภาพส่งต่อได้ คมชัดที่สุด) =====
// วาดใหม่ด้วย canvas ตามกราฟ/ตัวเลือกที่แสดงอยู่บนหน้าแรก (ไม่ใช่แคปหน้าจอ) → ตัวอักษรและกราฟคมทุกขนาด • ข้อมูลมาจาก dashData() ใน home.js
import { esc, mil, thDate } from './util.js';
import { modal, modalHead } from './ui.js';
import { ORG, C, text, rrect, font, words, loadFonts, toPNG, OUT_BTNS, bindOut } from './report.js';

const GRAD = { plan: ['#0071E3', '#30B0C7'], proc: ['#6E3FA3', '#AF52DE'] };
const TRACK = '#ECECF0';
const grad = (ctx, x, w, [a, b]) => { const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0.1, a); g.addColorStop(0.9, b); return g; };
const wOf = (ctx, s, size, w = 400) => { font(ctx, size, w); return ctx.measureText(String(s)).width; };
const dot = (ctx, x, y, r, color) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
const faded = (ctx, on, fn, a = 0.5) => { ctx.save(); if (!on) ctx.globalAlpha = a; fn(); ctx.restore(); };
/** ข้อความหลายบรรทัด ตัดตามคำ → y ถัดไป */
function para(ctx, s, x, y, max, o, lh) {
  font(ctx, o.size, o.w || 400); let line = ''; const out = [];
  words(s).forEach((k) => { if (line && ctx.measureText(line + k).width > max) { out.push(line); line = k.trimStart(); } else line += k; });
  if (line) out.push(line);
  out.forEach((l, i) => text(ctx, l, x, y + lh / 2 + i * lh, o));
  return y + out.length * lh;
}
/** คำอธิบายสี เรียงต่อกัน ขึ้นบรรทัดใหม่เมื่อเต็ม */
function keys(ctx, items, x0, y, max, size = 14) {
  let x = x0;
  items.forEach((k) => { const w = wOf(ctx, k.l, size) + 20; if (x > x0 && x + w > x0 + max) { x = x0; y += size + 10; } faded(ctx, k.on !== false, () => { dot(ctx, x + 5, y + size / 2 + 2, 5, k.color); text(ctx, k.l, x + 16, y + size / 2 + 2, { size }); }, 0.6); x += w + 16; });
  return y + size + 10;
}

/* ---------- กราฟ ---------- */
function donut(ctx, cx, cy, D, N, center, sub) {
  const r = D * 0.36, lw = D * 0.13, list = N.segs.filter((s) => s.v > 0), gap = list.length > 1 ? 2.2 / r * (D / 200) : 0;
  ctx.lineCap = 'butt'; ctx.lineWidth = lw;
  ctx.strokeStyle = TRACK; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  let a = -Math.PI / 2;
  list.forEach((s) => { const d = (s.v / (N.tot || 1)) * Math.PI * 2; faded(ctx, s.on, () => { ctx.strokeStyle = s.color; ctx.beginPath(); ctx.arc(cx, cy, r, a, a + Math.max(0.01, d - gap)); ctx.stroke(); }, 0.28); a += d; });
  text(ctx, center, cx, cy - (sub ? D * 0.03 : 0), { size: D * (sub ? 0.16 : 0.19), w: 600, align: 'center' });
  if (sub) text(ctx, sub, cx, cy + D * 0.09, { size: D * 0.068, color: C.muted, align: 'center' });
}
function ringsC(ctx, cx, cy, D, N) {
  const n = N.cum.length, W = n <= 3 ? 15 : n <= 4 ? 13 : 10, step = W + (n <= 3 ? 5 : 4), k = D / 200;
  N.cum.forEach((c, i) => {
    const r = (90 - W / 2 - i * step) * k; ctx.lineWidth = W * k;
    faded(ctx, false, () => { ctx.strokeStyle = c.color; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }, 0.14);
    if (c.p > 0) faded(ctx, c.k === N.cur.k, () => { ctx.lineCap = c.p >= 100 ? 'butt' : 'round'; ctx.strokeStyle = c.color; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, c.p / 100) * Math.PI * 2); ctx.stroke(); });
  });
  ctx.lineCap = 'butt';
}
function track(ctx, x, y, w, h, p, color) { rrect(ctx, x, y, w, h, h / 2, TRACK); if (p > 0) rrect(ctx, x, y, Math.max(h, w * Math.min(1, p)), h, h / 2, color); }

/** การ์ดกราฟ 1 ชุด ตามแบบที่แสดงบนหน้าแรก (โดนัท/แท่ง/วงแหวน • กราฟรวม/รายแขวง) */
function setCard(ctx, s, x, y, w) {
  const N = s.N, u = N.unitTxt;
  text(ctx, s.title, x, y + 12, { size: 22, w: 600 });
  text(ctx, s.sub, x, y + 38, { size: 14, color: C.muted, max: w }); y += 60;
  const big = N.cur.p + '%', bw = wOf(ctx, big, 62, 600);
  text(ctx, big, x, y + 34, { size: 62, w: 600, color: grad(ctx, x, bw, GRAD[s.kind]) });
  text(ctx, (s.kind === 'proc' ? 'ผ่านขั้น ' : '') + N.cur.l, x + bw + 16, y + 22, { size: 19, w: 500, max: w - bw - 16 });
  text(ctx, `${N.fmtV(N.cur.v)} จาก ${N.fmtV(N.tot)} ${u}`, x + bw + 16, y + 48, { size: 15, color: C.muted, max: w - bw - 16 }); y += 84;
  if (!s.n) { text(ctx, 'ยังไม่มีแผนในชุดนี้', x + w / 2, y + 60, { size: 16, color: C.faint, align: 'center' }); return y + 120; }
  if (s.units) return small(ctx, s, x, y, w);
  if (s.t === 'bar') {
    N.cum.forEach((c) => faded(ctx, c.k === N.cur.k, () => {
      dot(ctx, x + 6, y + 17, 6, c.color); text(ctx, c.l, x + 20, y + 17, { size: 16, max: 150 });
      track(ctx, x + 180, y + 9, w - 180 - 120, 16, N.tot ? c.v / N.tot : 0, c.color);
      const t = ` · ${c.p}%`, tw = wOf(ctx, t, 14); text(ctx, t, x + w, y + 17, { size: 14, align: 'right', color: C.muted }); text(ctx, N.fmtV(c.v), x + w - tw, y + 17, { size: 18, w: 600, align: 'right' }); y += 42;
    }, 0.65));
    return para(ctx, 'แถบ = แผนที่ผ่านถึงขั้นนั้นแล้ว (นับรวมที่ไปขั้นถัดไป)', x, y + 6, w, { size: 13, color: C.faint }, 20);
  }
  const D = Math.min(250, w * 0.42), ring = s.t === 'ring', list = ring ? N.cum : N.segs, rh = Math.min(40, Math.max(30, D / list.length)), H = Math.max(D, list.length * rh);
  if (ring) ringsC(ctx, x + D / 2, y + H / 2, D, N); else donut(ctx, x + D / 2, y + H / 2, D * 1.1, N, N.fmtV(N.tot), u);
  const lx = x + D + 28; let ly = y + (H - list.length * rh) / 2 + rh / 2;
  list.forEach((c) => { faded(ctx, ring ? c.k === N.cur.k : c.on, () => {
    dot(ctx, lx + 6, ly, 6, c.color); text(ctx, ring ? c.l : c.name, lx + 20, ly, { size: 16, max: x + w - lx - 150 });
    text(ctx, ring ? c.p + '%' : N.fmtV(c.v), x + w - 56, ly, { size: 19, w: 600, align: 'right' }); text(ctx, ring ? N.fmtV(c.v) : c.p + '%', x + w, ly, { size: 14, align: 'right', color: C.muted });
  }, 0.65); ly += rh; });
  return para(ctx, ring ? 'วงแหวน = แผนที่ผ่านถึงขั้นนั้นแล้ว (สะสม)' : `โดนัท = สถานะล่าสุดของแต่ละแผน • สีเข้ม = นับรวมใน "${N.cur.l}"`, x, y + H + 14, w, { size: 13, color: C.faint }, 20);
}
/** กราฟเล็กรายแขวง */
function small(ctx, s, x0, y, w) {
  const N = s.N;
  y = keys(ctx, s.t === 'donut' ? N.segs.map((g) => ({ l: g.name, color: g.color, on: g.on })) : N.cum.map((c) => ({ l: c.l, color: c.color, on: c.k === N.cur.k })), x0, y, w) + 6;
  const per = Math.max(2, Math.floor((w + 10) / 138)), tw = (w - 10 * (per - 1)) / per, gh = s.t === 'bar' ? Math.max(92, N.cum.length * 20) : 108, th = 40 + gh + (s.t === 'donut' ? 34 : 56);
  s.units.forEach((o, i) => {
    const x = x0 + (i % per) * (tw + 10), yy = y + Math.floor(i / per) * (th + 10), cx = x + tw / 2, M = o.N, gy = yy + 36;
    rrect(ctx, x, yy, tw, th, 14, C.soft);
    text(ctx, o.label, cx, yy + 20, { size: 15, w: 600, align: 'center', max: tw - 16 });
    if (!o.n) { text(ctx, 'ยังไม่มีแผน', cx, gy + gh / 2 - 2, { size: 13, color: C.faint, align: 'center' }); text(ctx, 'ที่กรมเห็นชอบ', cx, gy + gh / 2 + 18, { size: 13, color: C.faint, align: 'center' }); return; }
    if (s.t === 'donut') donut(ctx, cx, gy + gh / 2, gh * 1.12, M, M.cur.p + '%', '');
    else if (s.t === 'ring') ringsC(ctx, cx, gy + gh / 2, gh, M);
    else { const rh = gh / M.cum.length; M.cum.forEach((c, k) => faded(ctx, c.k === M.cur.k, () => { const ry = gy + rh * k + rh / 2; track(ctx, x + 10, ry - 5, tw - 62, 10, M.tot ? c.v / M.tot : 0, c.color); text(ctx, c.p + '%', x + tw - 8, ry, { size: 12.5, align: 'right' }); }, 0.6)); }
    let fy = gy + gh + 15;
    if (s.t !== 'donut') { text(ctx, M.cur.p + '%', cx, fy, { size: 20, w: 600, align: 'center' }); fy += 22; }
    text(ctx, `${M.fmtV(M.cur.v)} จาก ${M.fmtV(M.tot)} ${M.unitTxt}`, cx, fy, { size: 12.5, color: C.muted, align: 'center', max: tw - 10 });
  });
  y += Math.ceil(s.units.length / per) * (th + 10) + 2;
  return para(ctx, `% ของแต่ละแขวง = ${N.cur.l} เทียบกับแผนของแขวงนั้น`, x0, y, w, { size: 13, color: C.faint }, 20);
}

function unitCard(ctx, d, x0, y, w) {
  text(ctx, 'ความก้าวหน้ารายหน่วยงาน', x0, y + 12, { size: 20, w: 600 });
  text(ctx, 'ตัวเลขใหญ่ = % ส่งกรมแล้ว', x0 + w, y + 12, { size: 14, color: C.muted, align: 'right' }); y += 38;
  const per = Math.min(Math.max(1, d.units.length), Math.floor((w + 10) / 150)), tw = (w - 10 * (per - 1)) / per, pr = d.units.some((u) => u.proc), tg = d.units.some((u) => u.late || u.fix), th = 116 + (pr ? 22 : 0) + (tg ? 22 : 0);
  d.units.forEach((u, i) => {
    const x = x0 + (i % per) * (tw + 10), yy = y + Math.floor(i / per) * (th + 10), m = tw - 24;
    rrect(ctx, x, yy, tw, th, 14, C.soft);
    text(ctx, u.label, x + 12, yy + 20, { size: 14, color: C.muted, max: m });
    const pw = wOf(ctx, u.p, 34, 600); text(ctx, u.p, x + 12, yy + 50, { size: 34, w: 600 }); text(ctx, '%', x + 14 + pw, yy + 54, { size: 18, color: C.muted });
    ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 12, yy + 74, m, 9, 4.5) : ctx.rect(x + 12, yy + 74, m, 9); ctx.clip(); let bx = x + 12; u.band.forEach((b) => { const bw = (b.v / u.n) * m; ctx.fillStyle = b.color; ctx.fillRect(bx, yy + 74, bw, 9); bx += bw; }); ctx.restore();
    text(ctx, `${u.n} แผน · ${mil(u.budget)} ลบ.`, x + 12, yy + 100, { size: 13, color: C.muted, max: m });
    let ly = yy + 122;
    if (pr) { if (u.proc) { dot(ctx, x + 16, ly, 4, u.proc.color); text(ctx, `${u.proc.l} ${u.proc.v}/${u.proc.of}`, x + 26, ly, { size: 13, color: C.muted, max: m - 14 }); } ly += 22; }
    if (tg && (u.late || u.fix)) text(ctx, [u.late ? `เลยกำหนด ${u.late}` : '', u.fix ? `แก้ไข ${u.fix}` : ''].filter(Boolean).join(' • '), x + 12, ly, { size: 13, w: 600, color: u.late ? '#C9291E' : '#B25E00', max: m });
  });
  y += Math.ceil(d.units.length / per) * (th + 10) + 4;
  return keys(ctx, d.groups.map((g) => ({ l: g.l, color: g.color })), x0, y, w, 13) - 6;
}
function officeCard(ctx, d, x, y, w) {
  text(ctx, 'งบประมาณแยกสำนัก', x, y + 12, { size: 20, w: 600 }); text(ctx, 'ล้านบาท', x + w, y + 12, { size: 14, color: C.muted, align: 'right' }); y += 34;
  const mx = Math.max(1, ...d.offs.map((o) => o.b));
  d.offs.forEach((o) => { text(ctx, o.o, x, y + 16, { size: 15, max: 140 }); rrect(ctx, x + 150, y + 9, Math.max(4, (w - 150 - 80) * (o.b / mx)), 14, 4, C.bar); text(ctx, mil(o.b), x + w, y + 16, { size: 15, w: 600, align: 'right' }); y += 34; });
  return y;
}
function watchCard(ctx, d, x, y, w) {
  text(ctx, 'ต้องติดตาม', x, y + 12, { size: 20, w: 600 }); y += 36;
  const tw = (w - 10) / 2; d.watch.forEach((k, i) => { const xx = x + (i % 2) * (tw + 10), yy = y + Math.floor(i / 2) * 90; rrect(ctx, xx, yy, tw, 80, 14, C.soft); text(ctx, k.v, xx + 14, yy + 30, { size: 32, w: 600, color: k.color || C.ink }); text(ctx, k.l, xx + 14, yy + 62, { size: 14, color: C.muted, max: tw - 22 }); });
  return y + Math.ceil(d.watch.length / 2) * 90 - 10;
}

/* ---------- จัดหน้า ---------- */
const LAY = { wide: ['แบบจอคอม', 1280], tall: ['แบบมือถือ', 720] };
const PARTS = [['plan', 'สถานะแผน'], ['proc', 'จัดซื้อจัดจ้าง'], ['units', 'รายหน่วยงาน'], ['offs', 'งบแยกสำนัก'], ['watch', 'ต้องติดตาม']];
const probe = document.createElement('canvas').getContext('2d');
function draw(ctx, d, st) {
  const tall = st.lay === 'tall', W = LAY[st.lay][1], P = tall ? 24 : 36, iw = W - P * 2, G = 16, IN = 24; let y = P;
  const on = (k) => st.parts[k] !== false;
  // หัวภาพ
  text(ctx, `${ORG()} · ปีงบประมาณ ${d.year}`, P, y + 10, { size: 17, w: 600, color: C.muted, max: iw - 170 });
  text(ctx, 'ณ วันที่ ' + thDate(new Date()), W - P, y + 10, { size: 15, color: C.muted, align: 'right' }); y += 34;
  let x = P; const ts = tall ? 34 : 40, ns = tall ? 58 : 70;
  text(ctx, 'ภาพรวมแผนงาน', x, y + 38, { size: ts, w: 600 }); x += wOf(ctx, 'ภาพรวมแผนงาน', ts, 600) + 14;
  const nw = wOf(ctx, d.n, ns, 600); text(ctx, d.n, x, y + 34, { size: ns, w: 600, color: grad(ctx, x, nw, GRAD.plan) }); text(ctx, 'แผน', x + nw + 12, y + 42, { size: 22, color: C.muted }); y += 78;
  y = para(ctx, d.lead, P, y, iw, { size: 17, color: C.muted }, 26) + 14;
  // แถวของการ์ด: การ์ดในแถวเดียวกันสูงเท่ากัน
  const row = (cards, ratio) => {
    if (!cards.length) return;
    if (tall || cards.length === 1) { cards.forEach((f) => { const h = f(probe, P + IN, y + IN, iw - IN * 2) - y + IN; box(P, iw, h); f(ctx, P + IN, y + IN, iw - IN * 2); y += h + G; }); return; }
    const ws = ratio.map((r) => (iw - G) * r), xs = [P, P + ws[0] + G], h = Math.max(...cards.map((f, i) => f(probe, xs[i] + IN, y + IN, ws[i] - IN * 2) - y + IN));
    cards.forEach((f, i) => { box(xs[i], ws[i], h); f(ctx, xs[i] + IN, y + IN, ws[i] - IN * 2); }); y += h + G;
  };
  const box = (bx, w, h) => { rrect(ctx, bx, y, w, h, 20, C.line); rrect(ctx, bx + 1, y + 1, w - 2, h - 2, 19, '#FFFFFF'); };
  row(d.sets.filter((s) => on(s.kind)).map((s) => (c, a, b, w) => setCard(c, s, a, b, w)), [0.5, 0.5]);
  if (on('units') && d.units.length) row([(c, a, b, w) => unitCard(c, d, a, b, w)]);
  row([on('offs') && d.offs.length && ((c, a, b, w) => officeCard(c, d, a, b, w)), on('watch') && ((c, a, b, w) => watchCard(c, d, a, b, w))].filter(Boolean), [0.6, 0.4]);
  text(ctx, 'ข้อมูลจากทะเบียนแผน Planable2 • ' + new Date().toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }), W / 2, y + 8, { size: 13, color: C.faint, align: 'center' });
  return y + 18 + P / 2;
}
export async function renderDash(d, st) {
  await loadFonts();
  const W = LAY[st.lay][1];
  return toPNG(W, Math.ceil(draw(probe, d, st)), (ctx) => draw(ctx, d, st));
}

/* ---------- หน้าต่างบันทึกภาพ ---------- */
const KEY = 'dash-img';
export function dashDialog(d) {
  const st = { lay: window.innerWidth <= 860 ? 'tall' : 'wide', parts: {} };
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v) { if (LAY[v.lay]) st.lay = v.lay; st.parts = v.parts || {}; } } catch (e) {}
  const parts = PARTS.filter(([k]) => k !== 'proc' || d.sets.some((s) => s.kind === 'proc'));
  if (!parts.some(([k]) => st.parts[k] !== false)) st.parts = {};
  let png = null, gen = 0, url = '';
  modal(`${modalHead('บันทึกภาพแดชบอร์ด', 'ภาพใช้กราฟและตัวเลขแบบเดียวกับที่เลือกไว้บนหน้าแรก')}
    <div class="row wrap small" style="gap:8px 14px"><div class="seg-ctl" id="di-lay">${Object.entries(LAY).map(([k, v]) => `<button data-v="${k}">${v[0]}</button>`).join('')}</div>
      <div class="row wrap" style="gap:6px" id="di-parts">${parts.map(([k, l]) => `<button class="chip" data-v="${k}">${esc(l)}</button>`).join('')}</div></div>
    <div class="rep-prev" id="di-prev"></div>
    <span class="faint small" id="di-info"></span>
    <div class="dlg-foot">${OUT_BTNS}</div>`, { wide: true, onMount: (dlg) => {
    const $q = (s) => dlg.querySelector(s);
    const go = async () => {
      const my = ++gen; png = null;
      dlg.querySelectorAll('#di-lay button').forEach((b) => b.classList.toggle('on', b.dataset.v === st.lay));
      dlg.querySelectorAll('#di-parts button').forEach((b) => { const o = st.parts[b.dataset.v] !== false; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
      $q('#di-prev').innerHTML = '<span class="faint">กำลังสร้างภาพ…</span>'; $q('#di-info').textContent = '';
      try {
        const r = await renderDash(d, st); if (my !== gen || !dlg.isConnected) return;
        png = r; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(r.blob);
        const img = new Image(); img.src = url; img.alt = 'ตัวอย่างภาพแดชบอร์ด'; $q('#di-prev').replaceChildren(img);
        $q('#di-info').textContent = `ขนาดภาพ ${r.w.toLocaleString()} × ${r.h.toLocaleString()} พิกเซล (${(r.blob.size / 1048576).toFixed(1)} MB) • ส่งใน LINE ให้เลือก ORIGINAL หรือส่งเป็นไฟล์ ภาพจะไม่ถูกย่อ`;
      } catch (e) { if (my === gen && dlg.isConnected) $q('#di-prev').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} go(); };
    dlg.querySelectorAll('#di-lay button').forEach((b) => (b.onclick = () => { st.lay = b.dataset.v; save(); }));
    dlg.querySelectorAll('#di-parts button').forEach((b) => (b.onclick = () => { const k = b.dataset.v, next = { ...st.parts, [k]: st.parts[k] === false }; if (!parts.some(([p]) => next[p] !== false)) return; st.parts = next; save(); }));
    bindOut(dlg, () => png && png.blob, () => `แดชบอร์ดแผนงาน_ปีงบ${d.year}_${LAY[st.lay][0]}.png`, 'ภาพรวมแผนงาน ปีงบ ' + d.year);
    go();
  } });
}
