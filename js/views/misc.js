// ===== เมนูเพิ่มเติม (มือถือ) + ราคาน้ำมัน =====
import { S, isAdmin, isKh, pendingUsers, setting, myOpenOrders, syncAt, rgPick } from '../store.js';
import { DEMO, call, bindRgPick } from '../api.js';
import { CONFIG } from '../config.js';
import { esc, $, on, thDate, uniq, iso, today, toDate, by } from '../util.js';
import { avatar, icon, empty, stamp } from '../ui.js';

export function more(main, arg, app) {
  const u = S.user, mo = myOpenOrders().length, pu = isAdmin() ? pendingUsers().length : 0;
  const head = `<a class="card row" href="#/profile" style="background:var(--panel);color:#FFFFFF">${avatar(u, 58)}<span class="col grow" style="gap:2px"><b style="font-family:var(--head);font-size:18px;font-weight:500">${esc(u.full_name)}</b><span class="small" style="color:rgba(255,255,255,.72)">${esc(u.position)} • ${isKh() ? 'สมาชิก' + esc(u.unit) : esc(u.role)}${u.is_admin === true ? ' • แอดมิน' : ''}</span></span><span class="small" style="color:var(--gold)">โปรไฟล์ ›</span></a>`;
  if (isKh()) {   // สมาชิกแขวง: เมนูหลักอยู่ที่แถบล่างครบแล้ว
    main.innerHTML = `${head}
    <section class="card flush morelist">
      <a href="#/dash"><span class="ic">${icon('chart')}</span><span class="grow"><b>ตารางสรุปสถานะ</b><br><span class="faint">นับแผนแยกหน่วยงาน/สำนัก • ส่งออกเป็นภาพ</span></span>${icon('chev', 16)}</a>
      <a href="#/prices/fuel"><span class="ic">${icon('fuel')}</span><span class="grow"><b>ราคาน้ำมัน</b><br><span class="faint">ราคารายจังหวัด • กราฟแนวโน้ม</span></span>${icon('chev', 16)}</a>
      <a href="#/profile"><span class="ic">${icon('users')}</span><span class="grow"><b>โปรไฟล์ของฉัน</b><br><span class="faint">ข้อมูลติดต่อ • เปลี่ยนรหัสผ่าน • เชื่อม LINE</span></span>${icon('chev', 16)}</a>
    </section>
    <div class="note grey small">บัญชีสมาชิกแขวง (${esc(u.unit)}) ใช้ได้ 4 เมนู: หน้าแรก • ทะเบียนแผน • ตรวจแผน • ราคาวัสดุ (อ่านอย่างเดียว)</div>
    <button class="btn danger block" id="mo-out">${icon('out', 16)}ออกจากระบบ</button>`;
    $('#mo-out').onclick = () => app.logout();
    return;
  }
  const rp = rgPick('mo-rg');
  main.innerHTML = `${head}
  ${rp ? `<label class="card row" style="gap:10px"><b class="grow">เขตที่กำลังดู</b>${rp}</label>` : ''}
  <section class="card flush morelist">
    <a href="#/dash"><span class="ic">${icon('chart')}</span><span class="grow"><b>ตารางสรุปสถานะ</b><br><span class="faint">นับแผนแยกหน่วยงาน/สำนัก • ส่งออกเป็นภาพหรือ Excel</span></span>${icon('chev', 16)}</a>
    <a href="#/plans"><span class="ic">${icon('list')}</span><span class="grow"><b>ทะเบียนแผน</b><br><span class="faint">แผนที่ได้รับงบ • สถานะแขวง/เขต • นำเข้าไฟล์ พ.ร.บ.</span></span>${icon('chev', 16)}</a>
    <a href="#/check"><span class="ic">${icon('calc')}</span><span class="grow"><b>ตรวจแผน</b><br><span class="faint">คำนวณ Factor F • ค่าดำเนินการและค่าเสื่อมราคา • ค่าขนส่ง • เทียบแหล่งวัสดุ</span></span>${icon('chev', 16)}</a>
    <a href="#/orders"><span class="ic">${icon('task')}</span><span class="grow"><b>งานสั่งการ</b><br><span class="faint">งานที่ได้รับมอบหมาย${mo ? ' • ค้าง ' + mo + ' งาน' : ''}</span></span>${mo ? `<span class="badge">${mo}</span>` : ''}${icon('chev', 16)}</a>
    <a href="#/people"><span class="ic">${icon('users')}</span><span class="grow"><b>บุคลากร</b><br><span class="faint">โครงสร้างส่วน${pu ? ' • รอยืนยันตัวตน ' + pu : ''}</span></span>${pu ? `<span class="badge">${pu}</span>` : ''}${icon('chev', 16)}</a>
    ${isAdmin() ? `<a href="#/settings"><span class="ic">${icon('gear')}</span><span class="grow"><b>ตั้งค่าระบบ</b><br><span class="faint">เฉพาะผู้ดูแลระบบ • แนะนำใช้บนคอมพิวเตอร์</span></span>${icon('chev', 16)}</a>` : ''}
  </section>
  <button class="btn danger block" id="mo-out">${icon('out', 16)}ออกจากระบบ</button>
  <p class="faint center">${esc(CONFIG.APP_NAME)}${DEMO ? ' • โหมดสาธิต' : ''} • ติดตั้งเป็นแอปได้จากเมนูเบราว์เซอร์ "เพิ่มลงหน้าจอหลัก"</p>`;
  $('#mo-out').onclick = () => app.logout();
  bindRgPick($('#mo-rg'));
}


/* ---------- ราคาน้ำมัน (หน้าเต็ม) ----------
 * ตารางราคาล่าสุดทุกจังหวัด + กราฟแนวโน้ม (ค่าเริ่มต้น 3 เดือนล่าสุด)
 * PTT OR บันทึกเฉพาะวันที่ราคาเปลี่ยน → เส้นแบบขั้นบันได (ราคาคงที่จนถึงวันเปลี่ยน) ชี้/แตะดูราคาทุกชนิด ณ วันนั้น */
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];   // ลำดับคงที่ตามชนิดน้ำมัน (สีไม่เปลี่ยนเมื่อเปิด/ปิดชนิดอื่น)
const PRESETS = [['1m', '1 เดือน'], ['3m', '3 เดือน'], ['6m', '6 เดือน'], ['1y', '1 ปี'], ['all', 'ทั้งหมด']];
const TH_MS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const fuelUi = { prov: '', preset: '3m', from: '', to: '', types: null };

export function fuel(main, head = '') {
  const rows = S.db.Fuel || [];
  if (!rows.length) { main.innerHTML = `${head}<h1>ราคาน้ำมัน</h1>${empty('ยังไม่มีข้อมูล — ระบบดึงราคาจาก PTT OR ให้อัตโนมัติทุกเช้า')}`; return; }
  const dates = uniq(rows.map((r) => r.date)).sort(), last = dates[dates.length - 1];
  const provs = uniq(rows.map((r) => r.province)), fuels = uniq(rows.map((r) => r.fuel));
  const prefP = setting('fuel_provinces', '').split(',').map((x) => x.trim()).filter((x) => provs.includes(x));
  const PV = prefP.length ? prefP.concat(provs.filter((p) => !prefP.includes(p))) : provs;
  const ui = fuelUi;
  if (!PV.includes(ui.prov)) ui.prov = PV[0];
  // ชนิดน้ำมันที่แสดง: ค่าเริ่มต้นตาม ตั้งค่า › fuel_types • เลือกเปิด/ปิดได้
  const pref = setting('fuel_types', '').split(',').map((x) => x.trim()).filter((x) => fuels.includes(x));
  if (!ui.types || !ui.types.some((t) => fuels.includes(t))) ui.types = pref.length ? pref : fuels.slice(0, 2);
  const shown = fuels.filter((f) => ui.types.includes(f));
  const colorOf = (f) => SERIES[fuels.indexOf(f) % SERIES.length];

  // ราคาล่าสุด / ครั้งก่อน ต่อ จังหวัด×ชนิด (เรียงตามวันที่)
  const seq = {};
  rows.forEach((r) => (seq[r.province + '|' + r.fuel] = seq[r.province + '|' + r.fuel] || []).push(r));
  Object.values(seq).forEach((l) => l.sort(by('date')));
  const latest = (p, f) => { const l = seq[p + '|' + f] || []; return l.length ? l[l.length - 1] : null; };
  const before = (p, f) => { const l = seq[p + '|' + f] || []; return l.length > 1 ? l[l.length - 2] : null; };
  const chip = (v) => (v === null || isNaN(v) ? '' : v === 0 ? '<span class="tag">คงที่</span>' : `<span class="tag ${v > 0 ? 'red' : 'green'}">${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(2)}</span>`);

  // ช่วงเวลา: ปุ่มลัด (ค่าเริ่มต้น 3 เดือนล่าสุด) หรือกำหนดเอง
  const end = iso(today()) > last ? iso(today()) : last;
  const range = (k) => {
    if (k === 'all') return { from: dates[0], to: end };
    const s = toDate(end); s.setMonth(s.getMonth() - ({ '1m': 1, '3m': 3, '6m': 6, '1y': 12 }[k] || 3)); return { from: iso(s), to: end };
  };
  if (ui.preset !== 'custom') Object.assign(ui, range(ui.preset));
  const from = ui.from <= ui.to ? ui.from : ui.to, to = ui.from <= ui.to ? ui.to : ui.from;
  // ตอนเปิดเว็บโหลดมาแค่ ~13 เดือน • เลือกช่วงเก่ากว่านั้น → ขอประวัติทั้งหมดครั้งเดียวแล้ววาดใหม่
  if (S.meta.fuel_from && (ui.preset === 'all' || from < S.meta.fuel_from) && !fuelUi.loading) {
    fuelUi.loading = true;
    call('fuelHistory').then((r) => { S.db.Fuel = r.rows; S.meta.fuel_from = ''; }).catch(() => {}).finally(() => { fuelUi.loading = false; if (main.isConnected) fuel(main, head); });
  }

  // ชุดข้อมูลกราฟ: ราคาเริ่มต้นของช่วง = ราคาล่าสุดก่อนวันเริ่ม แล้วขั้นบันไดตามวันที่ราคาเปลี่ยน
  const series = shown.map((f) => {
    const pts = seq[ui.prov + '|' + f] || [];
    const b = pts.filter((r) => r.date <= from).pop();
    const steps = (b ? [{ date: from, v: Number(b.price) }] : []).concat(pts.filter((r) => r.date > from && r.date <= to).map((r) => ({ date: r.date, v: Number(r.price) })));
    return { f, color: colorOf(f), steps, pts };
  }).filter((s) => s.steps.length);
  const at = (s, d) => { let v = null; for (const p of s.pts) { if (p.date <= d) v = Number(p.price); else break; } return v; };
  const has = series.length > 0;

  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ราคาน้ำมันรายจังหวัด</h1>
      <span class="muted small">บาท/ลิตร • ราคา ณ ${thDate(last)} • แหล่ง ${esc(rows[rows.length - 1].source || 'PTT OR')} • เทียบกับราคาครั้งก่อน</span>
      ${stamp(syncAt('fuel'), { kind: 'sync' })}</div>
    <a class="btn" href="https://www.pttor.com/th/oil_price" target="_blank" rel="noopener">${icon('ext', 16)}เว็บ PTT OR</a></div>
  ${fuels.length > 1 ? `<div class="row wrap" style="gap:6px"><span class="muted small">ชนิดน้ำมัน:</span>${fuels.map((f) => `<button class="chip ${shown.includes(f) ? 'on' : ''}" data-ft="${esc(f)}"><i class="fk" style="background:${colorOf(f)}"></i>${esc(f)}</button>`).join('')}</div>` : ''}
  <section class="card flush scroll-x"><table class="tbl fuel-tbl"><thead><tr><th style="padding-left:18px">จังหวัด</th>${shown.map((f) => `<th class="r">${esc(f)}</th>`).join('')}</tr></thead>
    <tbody>${PV.map((p) => `<tr class="${p === ui.prov ? 'sel' : ''}" data-prov="${esc(p)}"><td style="padding-left:18px"><b>${esc(p)}</b></td>${shown.map((f) => { const r = latest(p, f), o = before(p, f); return `<td class="r">${r ? `<b class="fp">${Number(r.price).toFixed(2)}</b><br>${chip(o ? +(Number(r.price) - Number(o.price)).toFixed(2) : null)}<div class="faint fd">เปลี่ยน ${esc(thDate(r.date))}</div>` : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></section>
  <section class="card col fchart-card" style="gap:12px">
    <div class="row wrap" style="gap:10px"><div class="grow"><h2 style="margin:0">แนวโน้มราคาที่${esc(ui.prov)}</h2><span class="faint small">${esc(thDate(from))} – ${esc(thDate(to))} • ชี้หรือแตะที่กราฟเพื่อดูราคาแต่ละวัน</span></div>
      <select class="inp" id="fu-prov" style="width:auto;height:38px" aria-label="จังหวัด">${PV.map((p) => `<option ${p === ui.prov ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
    <div class="row wrap" style="gap:8px;align-items:center">
      <div class="seg-ctl" role="group" aria-label="ช่วงเวลา">${PRESETS.map(([k, l]) => `<button data-r="${k}" class="${ui.preset === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <details class="fu-custom" ${ui.preset === 'custom' ? 'open' : ''}><summary class="chip ${ui.preset === 'custom' ? 'on' : ''}">กำหนดเอง</summary>
        <div class="row wrap" style="gap:8px;margin-top:8px"><label class="f" style="flex:0 1 160px">ตั้งแต่<input class="inp" type="date" id="fu-from" value="${esc(from)}"></label><label class="f" style="flex:0 1 160px">ถึง<input class="inp" type="date" id="fu-to" value="${esc(to)}"></label></div></details>
    </div>
    ${has ? `<div class="fc-legend">${series.map((s) => { const a = s.steps[0].v, z = s.steps[s.steps.length - 1].v, d = +(z - a).toFixed(2); return `<span><i style="background:${s.color}"></i>${esc(s.f)} <b>${z.toFixed(2)}</b> <span class="faint">${d === 0 ? 'คงที่ทั้งช่วง' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2) + ' ในช่วงนี้'}</span></span>`; }).join('')}</div>
      <div class="fc" id="fc"></div>` : empty('ไม่มีข้อมูลราคาในช่วงวันที่นี้')}
    <span class="faint small">${fuelUi.loading ? 'กำลังโหลดราคาย้อนหลัง…' : `ในระบบมีข้อมูล ${thDate(dates[0])} – ${thDate(last)}`} • เส้นขั้นบันได = ราคาคงที่จนถึงวันที่ราคาเปลี่ยน</span>
    ${from < dates[0] && !fuelUi.loading && !S.meta.fuel_from ? `<div class="note grey small">ช่วงที่เลือกเริ่มก่อนข้อมูลที่มี (เก่าสุด ${thDate(dates[0])}) — ระบบดึงย้อนหลัง 12 เดือนให้อัตโนมัติในรอบแรก ถ้าต้องการย้อนหลังมากกว่านั้น แจ้งผู้ดูแลระบบ</div>` : ''}
  </section>`;
  const redraw = () => fuel(main, head);
  on(main, '[data-ft]', 'click', (e, b) => { const f = b.dataset.ft; ui.types = shown.includes(f) ? shown.filter((x) => x !== f) : shown.concat([f]); if (!ui.types.length) ui.types = [f]; redraw(); });
  on(main, '[data-prov]', 'click', (e, tr) => { ui.prov = tr.dataset.prov; redraw(); });
  $('#fu-prov').onchange = (e) => { ui.prov = e.target.value; redraw(); };
  $('#fu-from').onchange = (e) => { if (e.target.value) { ui.preset = 'custom'; ui.from = e.target.value; redraw(); } };
  $('#fu-to').onchange = (e) => { if (e.target.value) { ui.preset = 'custom'; ui.to = e.target.value; redraw(); } };
  on(main, '[data-r]', 'click', (e, b) => { ui.preset = b.dataset.r; redraw(); });
  if (has) drawChart($('#fc'), series, from, to, at);
}

/** กราฟเส้นขั้นบันได: แกน y เป็นบาท (เส้นกริดบาง), แกน x เป็นวันที่ • เส้นแนวตั้งตามเมาส์ + ป้ายราคาทุกชนิด ณ วันนั้น */
function drawChart(box, series, from, to, at) {
  const day = 864e5, x0 = toDate(from).getTime(), span = Math.max(day, toDate(to).getTime() - x0);
  const fx = (d) => (toDate(d).getTime() - x0) / span;   // 0..1
  const vals = series.flatMap((s) => s.steps.map((p) => p.v));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max(0.25, (hi - lo) * 0.12); lo -= pad; hi += pad;
  const stepV = [0.25, 0.5, 1, 2, 5].find((s) => (hi - lo) / s <= 6) || 5;
  lo = Math.floor(lo / stepV) * stepV; hi = Math.ceil(hi / stepV) * stepV;
  const fy = (v) => (v - lo) / (hi - lo);   // 0 = ล่าง
  const ticks = []; for (let v = lo; v <= hi + 1e-9; v += stepV) ticks.push(+v.toFixed(2));
  // แกนวันที่: ≤ 45 วัน = รายสัปดาห์ • ≤ 400 วัน = ต้นเดือน • มากกว่านั้น = ทุก 3 เดือน
  const xt = [], dd = span / day;
  if (dd <= 45) { for (let t = x0; t <= x0 + span; t += 7 * day) { const d = new Date(t); xt.push({ f: (t - x0) / span, l: d.getDate() + ' ' + TH_MS[d.getMonth()] }); } }
  else {
    const every = dd <= 400 ? 1 : 3, s = toDate(from); s.setDate(1); s.setMonth(s.getMonth() + 1);
    while (every === 3 && s.getMonth() % 3) s.setMonth(s.getMonth() + 1);
    for (; s.getTime() <= x0 + span; s.setMonth(s.getMonth() + every)) xt.push({ f: (s.getTime() - x0) / span, l: TH_MS[s.getMonth()] + ' ' + String(s.getFullYear() + 543).slice(-2) });
  }
  const P = (f, v) => `${(f * 1000).toFixed(1)},${((1 - fy(v)) * 1000).toFixed(1)}`;
  const path = (s) => { let d = 'M' + P(fx(s.steps[0].date), s.steps[0].v); for (let i = 1; i < s.steps.length; i++) { const p = s.steps[i]; d += 'H' + (fx(p.date) * 1000).toFixed(1) + 'V' + ((1 - fy(p.v)) * 1000).toFixed(1); } return d + 'H1000'; };
  const one = series.length === 1;
  const lastV = series.map((s) => ({ s, v: s.steps[s.steps.length - 1].v }));
  // ป้ายท้ายเส้น: แสดงเมื่อไม่ชนกัน (ห่างกัน ≥ 7% ของความสูง) — ชนกันใช้คำอธิบายสัญลักษณ์ด้านบนแทน
  const ys = lastV.map((x) => fy(x.v)).sort((a, b) => a - b), endOk = ys.every((y, i) => !i || y - ys[i - 1] >= 0.07);
  box.innerHTML = `
    <div class="fc-y">${ticks.map((t) => `<span style="bottom:${(fy(t) * 100).toFixed(2)}%">${t.toFixed(stepV < 1 ? 2 : 0)}</span>`).join('')}</div>
    <div class="fc-plot">
      ${ticks.map((t) => `<i class="fc-g" style="bottom:${(fy(t) * 100).toFixed(2)}%"></i>`).join('')}
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
        ${one ? `<path d="${path(series[0])}V1000H${(fx(series[0].steps[0].date) * 1000).toFixed(1)}Z" fill="${series[0].color}" opacity=".1"/>` : ''}
        ${series.map((s) => `<path d="${path(s)}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}
      </svg>
      ${lastV.map(({ s, v }) => `<span class="fc-end" style="bottom:${(fy(v) * 100).toFixed(2)}%;background:${s.color}"></span>${endOk ? `<span class="fc-el" style="bottom:${(fy(v) * 100).toFixed(2)}%">${v.toFixed(2)}</span>` : ''}`).join('')}
      <i class="fc-x" hidden></i>${series.map((s, i) => `<span class="fc-dot" data-i="${i}" style="background:${s.color}" hidden></span>`).join('')}
      <div class="fc-tip" hidden></div>
      <div class="fc-hit" tabindex="0" role="img" aria-label="กราฟราคาน้ำมัน ${esc(thDate(from))} ถึง ${esc(thDate(to))} — ใช้ปุ่มลูกศรซ้าย/ขวาเพื่อดูราคาแต่ละวัน"></div>
    </div>
    <div class="fc-xl">${xt.filter((t) => t.f >= 0 && t.f <= 1).map((t) => `<span style="left:${(t.f * 100).toFixed(2)}%">${esc(t.l)}</span>`).join('')}</div>`;
  const plot = box.querySelector('.fc-plot'), hit = box.querySelector('.fc-hit'), line = box.querySelector('.fc-x'), tip = box.querySelector('.fc-tip'), dots = box.querySelectorAll('.fc-dot');
  let cur = null;
  const show = (t) => {
    t = Math.max(x0, Math.min(x0 + span, t)); cur = t;
    const d = iso(new Date(t)), f = (t - x0) / span;
    line.hidden = false; line.style.left = (f * 100) + '%';
    const rowsH = series.map((s, i) => { const v = at(s, d); const dot = dots[i]; if (v === null) { dot.hidden = true; return ''; } dot.hidden = false; dot.style.left = (f * 100) + '%'; dot.style.bottom = (fy(v) * 100) + '%'; return `<div class="r"><i style="background:${s.color}"></i><b>${v.toFixed(2)}</b><span>${esc(s.f)}</span></div>`; }).join('');
    tip.innerHTML = `<div class="h">${esc(thDate(d))}</div>${rowsH}`;
    tip.hidden = false;
    const w = plot.clientWidth, px = f * w;
    tip.style.left = (px > w - 190 ? px - tip.offsetWidth - 12 : px + 12) + 'px';
  };
  const hide = () => { line.hidden = true; tip.hidden = true; dots.forEach((d) => (d.hidden = true)); };
  hit.addEventListener('pointermove', (e) => { const r = hit.getBoundingClientRect(); show(x0 + Math.round(((e.clientX - r.left) / r.width) * span / day) * day); });
  hit.addEventListener('pointerdown', (e) => { const r = hit.getBoundingClientRect(); show(x0 + Math.round(((e.clientX - r.left) / r.width) * span / day) * day); });
  hit.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  hit.addEventListener('blur', hide);
  hit.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); show((cur === null ? x0 + span : cur) + (e.key === 'ArrowLeft' ? -day : day));
  });
}
