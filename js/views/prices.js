// ===== ราคาวัสดุ: น้ำมัน • ยางแอสฟัลต์ • วัสดุจากแหล่ง • คอนกรีต / ปูน • เหล็กเส้น • ท่อ คสล. =====
import { S, cfg, canPrice, units, syncAt } from '../store.js';
import { call } from '../api.js';
import { esc, $, $$, on, iso, today, thDate, truthy, by, uniq, loadXLSX } from '../util.js';
import { modal, modalHead, closeModal, toast, busy, icon, empty, stamp, hint } from '../ui.js';
import { fuel } from './misc.js';

const SUBS = [['fuel', 'น้ำมัน'], ['asphalt', 'ยางแอสฟัลต์'], ['quarry', 'วัสดุจากแหล่ง'], ['survey', 'ราคาสืบจากแหล่ง'], ['concrete', 'คอนกรีต / ปูนซีเมนต์'], ['steel', 'เหล็กเส้น'], ['pipe', 'ท่อ คสล.']];
const srcLabel = (s) => (s === 'พาณิชย์' ? 'พาณิชย์ (กรุงเทพฯ)' : s);
const AUTO = ['พาณิชย์', 'พาณิชย์จังหวัด'];   // GitHub Action ดึงให้ — แก้ในเว็บไม่ได้
const ui = S.ui.prices || (S.ui.prices = { sub: 'fuel', month: '', date: '', cmonth: '' });

const tabs = (cur) => `<div class="seg-ctl" role="tablist" style="align-self:flex-start">${SUBS.map(([k, l]) => `<a href="#/prices/${k}" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}">${l}</a>`).join('')}</div>`;
const fmt = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const thMonth = (p) => thDate(p + '-01').replace(/^\d+ /, '');
const items = (kind) => cfg('MatItems').filter((i) => i.kind === kind && (truthy(i.active) || i.active === '')).sort(by('sort'));
/** ยางที่ขายเป็นตัน (หน่วย บาท/ตัน ใน ตั้งค่า › รายการวัสดุ) แสดงเฉพาะราคา Bulk — ราคาบรรจุภัณฑ์ใช้กับรายการอื่น เช่น REJUVENATOR / JOINT SEALER */
const bulkOnly = () => new Set(items('asphalt').filter((i) => /ตัน/.test(i.unit || '')).map((i) => i.name));
const docsOf = (kind) => S.db.MatDocs.filter((d) => d.kind === kind);
const pricesOf = (id) => S.db.MatPrices.filter((p) => p.doc_id === id);
const provinces = () => uniq(cfg('Units').filter((u) => (truthy(u.active) || u.active === '') && u.province).sort(by('sort')).map((u) => u.province));
const monthsBack = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const num = (v) => v !== '' && v !== null && v !== undefined && !isNaN(Number(v));
const lowest = (vals) => { const n = vals.filter(num).map(Number); return n.length > 1 ? Math.min(...n) : null; };
const cell = (v, low) => `<td class="r num" style="${low !== null && num(v) && Number(v) === low ? 'color:#0058B0;font-weight:700' : ''}">${fmt(v)}</td>`;
const fileLink = (d) => (d.file_url ? ` <a class="chip" style="height:26px;gap:4px;vertical-align:middle" href="${esc(d.file_url)}" target="_blank" rel="noopener" title="${esc(libName(d.file_url) || 'เปิดเอกสาร')}">${icon('file', 13)}ดูเอกสาร</a>` : '');
const addMonths = (ym, n) => iso(new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)).slice(0, 7);
/** พาณิชย์ (กรุงเทพฯ) ประกาศย้อนหลัง: ราคาที่ใช้เดือน ธ.ค. = ราคาที่ประกาศเป็น "เดือน พ.ย." • ใบสืบบริษัทใช้เดือนตรงกัน */
const LAG = { 'พาณิชย์': 1 };
const priceMonth = (s, cur) => addMonths(cur, -(LAG[s] || 0));
/** ใบสืบยางของแหล่ง s ที่ใช้กับเดือน cur: เดือนที่ตรง (หลังเลื่อนตาม LAG) • ยังไม่ออกใช้เดือนล่าสุดก่อนหน้า (ย้อนไม่เกิน 3 เดือน) */
const asphaltDoc = (all, s, cur) => { const at = priceMonth(s, cur); return all.filter((d) => d.source === s && d.period <= at && monthsBack(d.period, at) <= 3).sort(by('period')).pop(); };

/* ---------- เอกสารจากคลังเอกสาร (ไฟล์จาก LINE + เอกสารอ้างอิง) ---------- */
const library = () => S.db.Files.filter((f) => f.drive_url).map((f) => ({ name: f.name, url: f.drive_url, cat: f.category || 'รอจัดหมวด', at: f.sent_at || '', ext: f.ext || '' }))
  .concat((S.db.RefDocs || []).filter((d) => d.url).map((d) => ({ name: d.title || d.file_name, url: d.url, cat: 'อ้างอิง • ' + (d.category || ''), at: d.created_at || '', ext: d.ext || '' })))
  .sort((a, b) => (a.at < b.at ? 1 : -1));
const libName = (url) => (url && (library().find((x) => x.url === url) || {}).name) || '';
/** ปุ่ม "เลือกจากคลังเอกสาร" ใต้ช่องลิงก์: รายการค้นหาได้ในฟอร์มเดียวกัน (ไม่เปิดหน้าต่างซ้อน) */
function libPicker(input) {
  const box = document.createElement('div');
  box.className = 'col'; box.style.gap = '6px';
  input.closest('label').after(box);
  let q = '', open = false;
  const draw = () => {
    const cur = input.value.trim(), name = libName(cur);
    const ql = q.trim().toLowerCase(), list = library().filter((x) => !ql || (x.name + ' ' + x.cat).toLowerCase().includes(ql)).slice(0, 60);
    box.innerHTML = `<div class="row wrap" style="gap:8px"><button type="button" class="btn sm" data-lp="t">${icon('file', 14)}${open ? 'ปิดรายการ' : 'เลือกจากคลังเอกสาร'}</button>
      ${cur ? `<a class="chip" href="${esc(cur)}" target="_blank" rel="noopener">${icon('ext', 13)}${esc(name || 'เปิดลิงก์')}</a><button type="button" class="chip" data-lp="x">ล้าง</button>` : '<span class="faint small">หรือวางลิงก์เอง</span>'}</div>
      ${open ? `<div class="col" style="gap:6px;background:var(--soft);border-radius:16px;padding:10px">
        <input class="inp" data-lp="q" value="${esc(q)}" placeholder="ค้นชื่อไฟล์ / หมวด เช่น Tipco, ใบเสนอราคา" style="height:38px">
        <div style="max-height:220px;overflow-y:auto">${list.length ? list.map((x, i) => `<button type="button" class="row" data-lp-i="${i}" style="width:100%;text-align:left;padding:8px 6px;border:0;border-top:1px solid var(--line2);background:${x.url === cur ? 'var(--accent-soft)' : 'transparent'};cursor:pointer;gap:8px"><span class="grow small"><b style="word-break:break-all">${esc(x.name)}</b><br><span class="faint">${esc(x.cat)}${x.at ? ' • ' + thDate(x.at) : ''}</span></span>${x.url === cur ? '<span class="tag green">เลือกอยู่</span>' : ''}</button>`).join('') : '<span class="faint small">ไม่พบเอกสาร — ส่งไฟล์เข้ากลุ่ม LINE หรือเพิ่มที่ คลังเอกสาร › เอกสารอ้างอิง</span>'}</div></div>` : ''}`;
    $('[data-lp="t"]', box).onclick = () => { open = !open; draw(); if (open) $('[data-lp="q"]', box).focus(); };
    if ($('[data-lp="x"]', box)) $('[data-lp="x"]', box).onclick = () => { input.value = ''; draw(); };
    if ($('[data-lp="q"]', box)) $('[data-lp="q"]', box).oninput = (e) => { q = e.target.value; const pos = e.target.selectionStart; draw(); const i = $('[data-lp="q"]', box); i.focus(); i.setSelectionRange(pos, pos); };
    $$('[data-lp-i]', box).forEach((b) => (b.onclick = () => { input.value = list[Number(b.dataset.lpI)].url; open = false; draw(); }));
  };
  input.addEventListener('change', draw);
  draw();
}
/** วันเวลาอัปเดตล่าสุดของชุดราคา: ดึงอัตโนมัติ = เวลาที่ดึงจากเว็บส่วนกลาง • กรอกเอง = เวลาที่แก้ไขล่าสุด + ผู้แก้ */
export const docStamp = (d) => (AUTO.includes(d.source) ? stamp(syncAt(d.kind) || d.updated_at || d.created_at, { kind: 'sync' }) : stamp(d.updated_at || d.created_at, { by: d.updated_by || d.created_by }));
const shortConcrete = (n) => n.replace(/^คอนกรีตผสมเสร็จ\s*/, '').replace(/รูปลูกบาศก์\s*/, 'ลูกบาศก์ ').replace(/\s*และรูปทรงกระบอก\s*/, ' / ทรงกระบอก ').replace(/กก\.\/ตร\.ซม\./g, 'ksc');

/** ยางแอสฟัลต์มี 2 หน้า: ตารางราคา • เทียบระยะทาง (ราคา + ค่าขนส่งจากโรงงานยางถึงหน้างาน) */
export const asphaltTabs = (cur) => `<div class="seg-ctl" style="align-self:flex-start">${[['asphalt', 'ตารางราคา'], ['asphalt-km', 'เทียบระยะทาง / ค่าขนส่ง']].map(([k, l]) => `<a href="#/prices/${k}" class="${k === cur ? 'on' : ''}">${l}</a>`).join('')}</div>`;
export function view(main, arg, app) {
  if (arg === 'asphalt-km') { ui.sub = 'asphalt'; ui.akm = true; } else if (SUBS.some((s) => s[0] === arg)) { ui.sub = arg; if (arg === 'asphalt') ui.akm = false; }
  const head = tabs(ui.sub);
  if (ui.sub === 'fuel') return fuel(main, head);
  if (ui.sub === 'asphalt' && ui.akm) return import('./asphaltkm.js').then((m) => m.asphaltKmView(main, head + asphaltTabs('asphalt-km'))).catch((e) => (main.innerHTML = head + empty('เปิดหน้าไม่ได้: ' + esc(e.message))));
  if (ui.sub === 'asphalt') return asphalt(main, app, head + asphaltTabs('asphalt'));
  if (ui.sub === 'quarry') return quarry(main, app, head);
  if (ui.sub === 'survey') return import('./srcprice.js').then((m) => m.surveyView(main, head)).catch((e) => (main.innerHTML = head + empty('เปิดหน้าไม่ได้: ' + esc(e.message))));
  if (ui.sub === 'steel') return steel(main, app, head);
  if (ui.sub === 'pipe') return pipe(main, app, head);
  return concrete(main, app, head);
}
export const fuelRoute = (main, arg, app) => view(main, 'fuel', app);

/* ---------- ยางแอสฟัลต์: พาณิชย์ (อัตโนมัติ) + ใบสืบรายเดือน ---------- */
function asphalt(main, app, head) {
  const all = docsOf('asphalt'), thisMonth = iso(today()).slice(0, 7);
  // เดือนที่มีราคา (นับตามเดือนที่ใช้ราคา — พาณิชย์เลื่อนไป 1 เดือน) • เริ่มต้น = เดือนล่าสุดที่มีราคา แต่ไม่เกินเดือนปัจจุบัน
  const months = uniq(all.map((d) => addMonths(d.period, LAG[d.source] || 0))).sort();
  const latest = months.filter((m) => m <= thisMonth).pop() || months[0];
  const cur = ui.month || latest || thisMonth;
  const srcs = uniq(['พาณิชย์'].concat(all.map((d) => d.source).sort()));
  const cols = srcs.map((s) => ({ s, d: asphaltDoc(all, s, cur) })).filter((c) => c.d);
  cols.forEach((c) => (c.carried = c.d.period !== priceMonth(c.s, cur)));
  const bo = bulkOnly();
  cols.forEach((c) => { c.p = {}; pricesOf(c.d.doc_id).forEach((r) => (c.p[r.item] = r)); c.two = Object.values(c.p).some((r) => num(r.price2) && !bo.has(r.item)); });
  const names = uniq(items('asphalt').map((i) => i.name).concat(cols.flatMap((c) => Object.keys(c.p)))).filter((n) => cols.some((c) => c.p[n]));
  const edit = canPrice();
  COPY.asph = { wide: () => [['ชนิดยาง'].concat(cols.flatMap((c) => [srcLabel(c.s) + ' Bulk (บาท/ตัน)'].concat(c.two ? [srcLabel(c.s) + ' บรรจุภัณฑ์'] : [])))]
    .concat(names.map((n) => [n].concat(cols.flatMap((c) => { const r = c.p[n] || {}; return [r2(r.price)].concat(c.two ? [bo.has(n) ? '' : r2(r.price2)] : []); })))) };
  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ราคายางแอสฟัลต์ <span class="h-sub">${thMonth(cur)}</span></h1><span class="muted small">ราคาจากพาณิชย์และใบเสนอราคาของแต่ละบริษัท วางเทียบกันในเดือนเดียว</span>
      ${hint(['ราคา Bulk เป็นบาทต่อตัน ไม่รวม VAT', `พาณิชย์ (กรุงเทพฯ) ประกาศย้อนหลัง 1 เดือน เดือน ${thMonth(cur)} จึงใช้ราคาที่ประกาศเดือน ${thMonth(priceMonth('พาณิชย์', cur))}`, 'ตัวเลข<b style="color:#0058B0">สีน้ำเงิน</b>คือราคาที่ถูกที่สุดในแถว'])}</div>
    <label class="f" style="flex:0 0 170px">เดือน<input class="inp" type="month" id="pa-m" value="${esc(cur)}"></label>
    ${edit ? `<button class="btn pri" id="pa-add">${icon('plus', 16)}กรอกราคาจากใบสืบ</button>` : ''}</div>
  ${cols.some((c) => c.s === 'พาณิชย์') ? '' : `<div class="note grey">ยังไม่มีราคาพาณิชย์ (กรุงเทพฯ) ประกาศเดือน ${thMonth(priceMonth('พาณิชย์', cur))} ในระบบ — ${priceMonth('พาณิชย์', cur) >= addMonths(thisMonth, -1) ? 'พาณิชย์มักลงราคาเดือนก่อนช่วงต้นเดือน ระบบดึงให้อัตโนมัติทุกเช้า' : 'ถ้าต้องการราคาย้อนหลังเดือนนี้ แจ้งผู้ดูแลระบบให้ดึงข้อมูลย้อนหลัง'}</div>`}
  ${names.length ? `<section class="card flush asph-card"><div class="row" style="padding:10px 18px 0">${copyBtns('asph')}</div><table class="tbl asph-tbl"><colgroup><col class="ac-name">${cols.map((c) => (c.two ? '<col><col>' : '<col>')).join('')}</colgroup><thead>
    <tr><th style="padding-left:18px">ชนิดยาง</th>${cols.map((c) => `<th class="r" colspan="${c.two ? 2 : 1}"><b class="ah-name">${esc(srcLabel(c.s))}</b><span class="ah-act">${fileLink(c.d)}${edit && !AUTO.includes(c.s) ? (c.carried ? ` <button class="chip" style="height:26px" data-cp="${esc(c.d.doc_id)}" title="สร้างใบสืบเดือน ${esc(thMonth(cur))} โดยเริ่มจากราคาเดือน ${esc(thMonth(c.d.period))} (ราคาเดือนเดิมยังอยู่)">${icon('plus', 13)}กรอกเดือนนี้</button>` : ` <button class="chip" style="height:26px" data-ed="${esc(c.d.doc_id)}">แก้ไข</button>`) : ''}</span><span class="faint ah-per">${c.carried ? 'ใช้ราคา ' : LAG[c.s] ? 'ราคาประกาศ ' : ''}${thMonth(c.d.period)}${c.d.doc_no ? ' • ' + esc(c.d.doc_no) : ''}</span>${docStamp(c.d)}</th>`).join('')}</tr>
    <tr><th></th>${cols.map((c) => (c.two ? '<th class="r faint">Bulk</th><th class="r faint">บรรจุภัณฑ์</th>' : '<th class="r faint">Bulk</th>')).join('')}</tr></thead>
    <tbody>${names.map((n) => { const low = lowest(cols.map((c) => c.p[n] && c.p[n].price)); return `<tr><td style="padding-left:18px;white-space:nowrap"><b>${esc(n)}</b></td>${cols.map((c) => { const r = c.p[n] || {}; return cell(r.price, low) + (c.two ? `<td class="r num">${bo.has(n) ? '' : fmt(r.price2)}</td>` : ''); }).join('')}</tr>`; }).join('')}</tbody></table></section>
    <section class="asph-m col">${names.map((n) => { const low = lowest(cols.map((c) => c.p[n] && c.p[n].price)); const rows = cols.filter((c) => c.p[n] && num(c.p[n].price)).sort((a, b) => Number(a.p[n].price) - Number(b.p[n].price));
      return `<div class="card am-item"><b>${esc(n)}</b>${rows.length ? rows.map((c) => { const v = Number(c.p[n].price), best = low !== null && v === low; return `<div class="am-row${best ? ' best' : ''}"><span>${esc(srcLabel(c.s))}${best ? ' <span class="tag">ถูกสุด</span>' : ''}</span><span class="num">${fmt(v)}</span></div>`; }).join('') : '<span class="faint small">ยังไม่มีราคา</span>'}</div>`; }).join('')}
      <div class="faint small">บาท/ตัน (Bulk) ไม่รวม VAT • เรียงจากถูกไปแพง • ดูหัวตาราง ใบสืบ และปุ่มแก้ไขได้บนคอมพิวเตอร์</div></section>
    ${cols.some((c) => c.d.note) ? `<p class="faint small" style="margin:0">${cols.filter((c) => c.d.note).map((c) => esc(srcLabel(c.s) + ': ' + c.d.note)).join(' • ')}</p>` : ''}`
    : empty(`ยังไม่มีราคาเดือน ${thMonth(cur)}${months.length ? ' — เลือกเดือนที่มีราคาด้านล่าง' : ' — ราคาพาณิชย์ดึงอัตโนมัติทุกเช้า • ใบสืบ Tipco/Zola กด "กรอกราคาจากใบสืบ"'}`)}
  ${months.length ? `<div class="row wrap small" style="gap:6px"><span class="muted">เดือนที่มีราคา:</span>${months.slice().reverse().map((m) => `<button class="chip ${m === cur ? 'on' : ''}" data-go="${esc(m)}">${thMonth(m)}</button>`).join('')}</div>` : ''}`;
  $('#pa-m').onchange = (e) => { if (e.target.value) { ui.month = e.target.value; view(main, '', app); } };
  on(main, '[data-go]', 'click', (e, b) => { ui.month = b.dataset.go; view(main, '', app); });
  if ($('#pa-add')) $('#pa-add').onclick = () => docForm('asphalt', null, cur, main, app);
  on(main, '[data-ed]', 'click', (e, b) => docForm('asphalt', S.db.MatDocs.find((d) => d.doc_id === b.dataset.ed), cur, main, app));
  on(main, '[data-cp]', 'click', (e, b) => docForm('asphalt', null, cur, main, app, S.db.MatDocs.find((d) => d.doc_id === b.dataset.cp)));
  bindTables(main, [], () => view(main, '', app));
}

/* ---------- วัสดุจากแหล่ง: ใช้ราคาที่ออกล่าสุด ณ วันที่เลือก ---------- */
/** หินผสมแอสฟัลต์ = ระบบคำนวณเอง (ไม่มีช่องกรอก): หินฝุ่น×0.40 + หิน 3/8"×0.30 + หิน 1/2"×0.20 + หิน 3/4"×0.10 */
const MIX_NAME = 'หินผสมแอสฟัลต์';
const MIX = [['หินฝุ่น', 0.40], ['หิน 3/8"', 0.30], ['หิน 1/2"', 0.20], ['หิน 3/4"', 0.10]];
function mixPrice(p, area) {
  let s = 0;
  for (const [n, w] of MIX) { const k = Object.keys(p).find((x) => normName(x) === normName(n)), v = k && p[k][area]; if (!num(v)) return null; s += Number(v) * w; }
  return Math.round(s * 100) / 100;
}
function quarry(main, app, head) {
  const all = docsOf('quarry'), at = ui.date || iso(today()), provs = provinces(), edit = canPrice();
  const blocks = uniq(all.map((d) => d.source).sort()).map((s) => all.filter((d) => d.source === s && d.period <= at).sort(by('period')).pop()).filter(Boolean);
  const unit = (n) => (items('quarry').find((i) => i.name === n) || {}).unit || '';
  const table = (d) => {
    const p = {}; pricesOf(d.doc_id).forEach((r) => ((p[r.item] = p[r.item] || {})[r.area] = r.price));
    const areas = pickAreas(uniq(provs.concat(Object.values(p).flatMap((o) => Object.keys(o)))).filter((a) => Object.values(p).some((o) => num(o[a]))));
    const names = uniq(items('quarry').map((i) => i.name).concat(Object.keys(p))).filter((n) => p[n] && normName(n) !== normName(MIX_NAME) && matchQ(n));
    const mix = matchQ(MIX_NAME) ? areas.map((a) => mixPrice(p, a)) : [], at_ = names.findIndex((n) => normName(n) === normName('หินผสมคอนกรีต'));
    const order = names.slice(); if (mix.some((x) => x !== null)) order.splice(at_ >= 0 ? at_ + 1 : order.length, 0, MIX_NAME);
    COPY['q-' + d.doc_id] = { wide: () => [['วัสดุ', 'หน่วย'].concat(areas)].concat(order.map((n) => [n, n === MIX_NAME ? 'บาท/ลบ.ม.' : unit(n)].concat(areas.map((a, i) => r2(n === MIX_NAME ? mix[i] : p[n][a]))))) };
    const mixRow = mix.some((x) => x !== null) ?`<tr class="mixrow"><td style="padding-left:18px;white-space:nowrap"><b>${MIX_NAME}</b> <span class="faint small">บาท/ลบ.ม.</span> <span class="tag" data-tip="คำนวณอัตโนมัติ|หินฝุ่น × 0.40|หิน 3/8&quot; × 0.30|หิน 1/2&quot; × 0.20|หิน 3/4&quot; × 0.10">คำนวณ</span></td>${mix.map((x, i) => withRaw(cell(x, lowest(mix)), MIX_NAME, areas[i])).join('')}</tr>` : '';
    const rowOf = (n) => { const low = lowest(areas.map((a) => p[n][a])); return `<tr><td style="padding-left:18px;white-space:nowrap"><b>${esc(n)}</b> <span class="faint small">${esc(unit(n))}</span></td>${areas.map((a) => withRaw(cell(p[n][a], low), n, a)).join('')}</tr>`; };
    const bodyRows = names.map(rowOf); bodyRows.splice(at_ >= 0 ? at_ + 1 : bodyRows.length, 0, mixRow);
    return `<section class="card flush scroll-x">
      <div class="row wrap" style="padding:14px 18px 6px;gap:8px"><span class="grow"><b>${esc(d.source)}</b> • ราคาที่ออกเมื่อ ${thDate(d.period)}${fileLink(d)} ${docStamp(d)}${d.doc_no || d.note ? `<br><span class="faint small">${esc([d.doc_no, d.note].filter(Boolean).join(' • '))}</span>` : ''}</span>${copyBtns('q-' + d.doc_id)}${edit ? `<button class="btn sm" data-ed="${esc(d.doc_id)}">แก้ไข</button>` : ''}</div>
      <table class="tbl"><thead><tr><th style="padding-left:18px">วัสดุ</th>${areas.map((a) => `<th class="r">${esc(a)}</th>`).join('')}</tr></thead>
      <tbody>${bodyRows.join('')}</tbody></table></section>`;
  };
  const issued = all.slice().sort(by('period')).reverse();
  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ราคาวัสดุจากแหล่ง</h1><span class="muted small">ราคาตามมติที่ประชุม ใช้ฉบับล่าสุด ณ วันที่เลือก</span>
      ${hint(['ตัวเลข<b style="color:#0058B0">สีน้ำเงิน</b>คือราคาที่ถูกที่สุดในแถว', 'หินผสมแอสฟัลต์คำนวณให้เอง: หินฝุ่น ×0.40 + หิน 3/8" ×0.30 + หิน 1/2" ×0.20 + หิน 3/4" ×0.10', rawLoaded() ? 'ตัวเลขเล็กใต้ราคา คือช่วงราคาที่สืบจากแหล่งในจังหวัดนั้น (ต่ำสุด–สูงสุด)' : ''])}</div>
    <a class="btn" href="#/prices/survey">ราคาสืบจากแหล่ง</a>
    <label class="f" style="flex:0 0 170px">ราคา ณ วันที่<input class="inp" type="date" id="pq-d" value="${esc(at)}"></label>
    ${edit ? `<button class="btn pri" id="pq-add">${icon('plus', 16)}ออกราคาใหม่</button>` : ''}</div>
  ${blocks.length ? filterBar(provs, 'ค้นวัสดุ เช่น หิน 3/4') : ''}
  ${blocks.length ? blocks.map(table).join('') : empty(all.length ? 'ยังไม่มีราคาที่ออกก่อนวันที่นี้' : 'ยังไม่มีราคา — กด "ออกราคาใหม่" เพื่อกรอกจากบันทึก สทล.2')}
  ${issued.length ? `<div class="row wrap small" style="gap:6px"><span class="muted">ราคาที่ออกแล้ว:</span>${issued.map((d) => `<button class="chip" data-go="${esc(d.period)}">${thDate(d.period)} • ${esc(d.source)}</button>`).join('')}</div>` : ''}`;
  $('#pq-d').onchange = (e) => { if (e.target.value) { ui.date = e.target.value; view(main, '', app); } };
  on(main, '[data-go]', 'click', (e, b) => { ui.date = b.dataset.go; view(main, '', app); });
  if ($('#pq-add')) $('#pq-add').onclick = () => docForm('quarry', null, at, main, app);
  on(main, '[data-ed]', 'click', (e, b) => docForm('quarry', S.db.MatDocs.find((d) => d.doc_id === b.dataset.ed), at, main, app));
  bindTables(main, provs, () => view(main, '', app));
}

/* ---------- ราคาสืบจากแหล่ง (ตาราง mat_sources) ↔ ราคามติ (วัสดุจากแหล่ง) ---------- */
/** หมวดที่มีราคาสืบของตัวเอง (ศาลากลาง / โรงงานยาง ใช้ราคาจากหน้าอื่น) */
export const SRC_KINDS = ['หิน', 'ดิน/ลูกรัง', 'ทราย', 'ท่อ คสล.'];
export const srcPrices = (s) => { try { const a = JSON.parse(s.prices || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
/** รายการวัสดุของหมวด: บัญชีรายการ (เรียงตามลำดับ) + ชื่อที่มีราคาในแหล่งแต่ยังไม่อยู่ในบัญชี (extra) */
export function srcItems(kind) {
  const master = (S.db.MatSourceItems || []).filter((i) => i.kind === kind).sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0));
  const have = new Set(master.map((i) => i.name)), extra = [];
  (S.db.MatSources || []).filter((s) => s.kind === kind).forEach((s) => srcPrices(s).forEach((p) => { if (!have.has(p.item)) { have.add(p.item); extra.push({ kind, name: p.item, unit: p.unit || '', link: '', active: true, extra: true }); } }));
  if (kind === 'ท่อ คสล.') extra.sort((a, b) => natural(a.name, b.name));   // ชั้น 2 Ø0.30 … ชั้น 3 Ø1.50 (แหล่งแรกอาจไม่มีบางขนาด)
  return master.map((i) => ({ ...i, active: i.active !== false && i.active !== 'false' })).concat(extra);
}
/** ชื่อรายการราคามติที่ใช้ได้ (ตั้งค่า › รายการวัสดุ หมวด quarry + หินผสมแอสฟัลต์ที่คำนวณ) */
export const meetNames = () => uniq(items('quarry').map((i) => i.name).concat([MIX_NAME]));
const ALIAS = { 'หินผสม AC': MIX_NAME, 'ลูกรังรองพื้นทาง': 'วัสดุลูกรัง', 'ดินถมคันทาง': 'ดินถม', 'ทรายถมคันทาง': 'ทรายถม' };
/** รายการสืบ → ชื่อรายการราคามติ • link '-' = ไม่เทียบ • ว่าง = เดาจากชื่อ (ตัด "(รวม/ไม่รวมค่าขุด)" ออก) */
export function meetLink(it, auto) {
  const l = String(it.link || '').trim();
  if (l === '-') return '';
  if (l && !auto) return l;
  if (it.kind === 'ท่อ คสล.') return '';
  const base = String(it.name).replace(/\s*\((ไม่)?รวมค่าขุด\)\s*$/, '').trim(), want = ALIAS[base] || base;
  return meetNames().find((n) => normName(n) === normName(want)) || '';
}
/** จังหวัดของแหล่ง: จากที่อยู่ (จ.) หรือชื่อแขวง เช่น "น่านที่ 1" → น่าน */
export const srcProvince = (s) => s.province || provinces().find((p) => String(s.area || '').startsWith(p)) || '';
/** ราคามติล่าสุด ณ วันที่ at: { normName(รายการ): { จังหวัด: { price, src, date } } } */
export function meetingPrices(at) {
  const all = docsOf('quarry'), out = {}, d0 = at || iso(today());
  uniq(all.map((d) => d.source).sort()).forEach((s) => {
    const d = all.filter((x) => x.source === s && x.period <= d0).sort(by('period')).pop(); if (!d) return;
    const p = {}; pricesOf(d.doc_id).forEach((r) => ((p[r.item] = p[r.item] || {})[r.area] = r.price));
    const put = (n, a, v) => { if (!num(v)) return; const o = out[normName(n)] || (out[normName(n)] = {}); if (!o[a]) o[a] = { price: Number(v), src: s, date: d.period }; };
    Object.keys(p).forEach((n) => Object.keys(p[n]).forEach((a) => put(n, a, p[n][a])));
    uniq(Object.values(p).flatMap((o) => Object.keys(o))).forEach((a) => put(MIX_NAME, a, mixPrice(p, a)));
  });
  return out;
}
const rawLoaded = () => (S.db.MatSources || []).some((s) => SRC_KINDS.includes(s.kind) && srcPrices(s).length);
/** ช่วงราคาสืบ (แหล่งที่เปิดอยู่) ของรายการราคามติ n ในจังหวัด a → ต่อท้ายช่องในตารางราคามติ */
function withRaw(td, n, a) {
  if (!rawLoaded()) return td;
  const vals = [];
  SRC_KINDS.forEach((k) => {
    const its = srcItems(k).filter((i) => i.active && normName(meetLink(i)) === normName(n)); if (!its.length) return;
    const names = new Set(its.map((i) => i.name));
    // แหล่งละ 1 ราคา: มีทั้ง "รวมค่าขุด" และ "ไม่รวมค่าขุด" → ใช้แบบรวมค่าขุด
    (S.db.MatSources || []).filter((s) => s.kind === k && s.active !== false && srcProvince(s) === a).forEach((s) => {
      const ps = srcPrices(s).filter((p) => names.has(p.item) && num(p.price) && Number(p.price) > 0);
      const p = ps.find((x) => !/ไม่รวมค่าขุด/.test(x.item)) || ps[0]; if (p) vals.push(Number(p.price));
    });
  });
  if (!vals.length) return td;
  const lo = Math.min(...vals), hi = Math.max(...vals), f0 = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return td.replace(/<\/td>$/, `<br><a class="faint small" href="#/prices/survey" style="font-weight:400;color:var(--muted);text-decoration:none" title="ราคาสืบจากแหล่งใน จ.${esc(a)} (${vals.length} แหล่ง) — กดเพื่อดูตาราง">สืบ ${f0(lo)}${hi !== lo ? '–' + f0(hi) : ''}</a></td>`);
}

/* ---------- คอนกรีตผสมเสร็จ / ปูนซีเมนต์: พาณิชย์จังหวัด (อัตโนมัติ) • แต่ละจังหวัดใช้เดือนล่าสุดที่ประกาศ ---------- */
function concrete(main, app, head) {
  const all = S.db.MatDocs.filter((d) => d.kind === 'concrete' || d.kind === 'cement');
  const months = uniq(all.map((d) => d.period)).sort();
  const cur = ui.cmonth || months[months.length - 1] || iso(today()).slice(0, 7), provs = provinces();
  const body = areaSection('concrete', 'คอนกรีตผสมเสร็จ (แยกตามกำลังอัด)', cur, provs) + areaSection('cement', 'ปูนซีเมนต์ (แยกตามชนิด)', cur, provs);
  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>คอนกรีตและปูนซีเมนต์ <span class="h-sub">${thMonth(cur)}</span></h1><span class="muted small">ราคาจากพาณิชย์จังหวัด อัปเดตให้ทุกเช้า</span>
      ${hint(['ราคาไม่รวม VAT', 'แต่ละจังหวัดใช้ราคาเดือนล่าสุดที่ประกาศ ถ้าไม่ใช่เดือนนี้จะบอกเดือนไว้ใต้ชื่อจังหวัด', 'ราคาในแถวคือ<b>ราคาต่ำสุดของทุกยี่ห้อ</b> แตะแถวที่มี ▸ เพื่อดูแยกยี่ห้อ', 'ตัวเลข<b style="color:#0058B0">สีน้ำเงิน</b>คือราคาที่ถูกที่สุด'])}</div>
    <label class="f" style="flex:0 0 170px">เดือน<input class="inp" type="month" id="pc-m" value="${esc(cur)}"></label></div>
  ${filterBar(provs, 'ค้นรายการ / ยี่ห้อ เช่น 240, SCG')}
  ${body || empty('ยังไม่มีราคาเดือนนี้ — ระบบดึงจากพาณิชย์จังหวัดให้อัตโนมัติทุกเช้า')}`;
  $('#pc-m').onchange = (e) => { if (e.target.value) { ui.cmonth = e.target.value; view(main, '', app); } };
  bindTables(main, provs, () => view(main, '', app));
}

/* ---------- ตัวกรองจังหวัด • ค้นหารายการ • คัดลอกไป Excel (ใช้กับทุกตารางราคา) ---------- */
const AREA_KEY = 'price-areas';
const chosen = () => { try { const a = JSON.parse(localStorage.getItem(AREA_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
/** จังหวัดที่เลือกไว้ (จำในเครื่อง ใช้ร่วมทุกหน้า) • ไม่ได้เลือก หรือไม่มีจังหวัดที่เลือกในหน้านี้ = ทุกจังหวัด */
const pickAreas = (list) => { const s = chosen().filter((a) => list.includes(a)); return s.length ? list.filter((a) => s.includes(a)) : list; };
const matchQ = (...txt) => { const q = normName(ui.q || ''); return !q || txt.some((t) => normName(t).includes(q)); };
function filterBar(list, hint = 'ค้นรายการ') {
  const s = chosen().filter((a) => list.includes(a));
  return `<div class="row wrap" style="gap:6px;align-items:center"><span class="muted small">จังหวัด:</span>
    <button class="chip ${s.length ? '' : 'on'}" data-ar="">ทุกจังหวัด</button>${list.map((a) => `<button class="chip ${s.includes(a) ? 'on' : ''}" data-ar="${esc(a)}" title="แตะเพื่อเลือก/ยกเลิก (เลือกได้หลายจังหวัด)">${esc(a)}</button>`).join('')}
    <input class="inp" id="pf-q" type="search" value="${esc(ui.q || '')}" placeholder="${esc(hint)}" style="flex:1 1 200px;max-width:300px;height:36px;margin-left:auto"></div>`;
}
/** ตารางที่คัดลอกได้: COPY[id] = { wide: () => aoa (ตามที่เห็น), long: () => aoa (1 แถว = 1 ราคา) } */
const COPY = {}, OPEN = new Set();
const copyBtns = (id, long) => `<span class="row wrap" style="gap:6px;margin-left:auto"><button class="chip" data-xw="${esc(id)}" title="คัดลอกตารางตามที่เห็น แล้ววาง (Ctrl+V) ใน Excel ได้ทันที">${icon('copy', 13)}คัดลอกตาราง</button>${long ? `<button class="chip" data-xl="${esc(id)}" title="1 แถว = 1 ราคา (จังหวัด / รายการ / ยี่ห้อ / ราคา) — เหมาะกับกรองหรือ Pivot ใน Excel">${icon('copy', 13)}คัดลอกแบบรายการ</button>` : ''}</span>`;
const r2 = (v) => (num(v) ? Math.round(Number(v) * 100) / 100 : '');
export async function copyAoa(aoa, what) {
  const txt = aoa.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c).replace(/[\t\r\n]+/g, ' '))).join('\t')).join('\r\n');
  try { await navigator.clipboard.writeText(txt); } catch (e) {
    const t = document.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(`คัดลอก${what} ${aoa.length - 1} แถวแล้ว — วางใน Excel ได้เลย`);
}
/** ผูกปุ่มจังหวัด / ช่องค้นหา / คัดลอก / เปิดดูแยกยี่ห้อ */
function bindTables(main, list, redraw) {
  on(main, '[data-ar]', 'click', (e, b) => {
    const a = b.dataset.ar, other = chosen().filter((x) => !list.includes(x));
    let s = chosen().filter((x) => list.includes(x));
    s = !a ? [] : s.includes(a) ? s.filter((x) => x !== a) : s.concat([a]);
    try { localStorage.setItem(AREA_KEY, JSON.stringify(other.concat(s.length === list.length ? [] : s))); } catch (x) {}
    redraw();
  });
  const q = $('#pf-q', main);
  if (q) { let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { ui.q = q.value; const pos = q.selectionStart; redraw(); const n = $('#pf-q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 300); }; }
  on(main, '[data-xw]', 'click', (e, b) => copyAoa(COPY[b.dataset.xw].wide(), 'ตาราง'));
  on(main, '[data-xl]', 'click', (e, b) => copyAoa(COPY[b.dataset.xl].long(), 'แบบรายการ'));
  on(main, '[data-tg]', 'click', (e, tr) => {
    const k = tr.dataset.tg, open = !OPEN.has(k);
    if (open) OPEN.add(k); else OPEN.delete(k);
    $$(`[data-sub="${CSS.escape(k)}"]`, main).forEach((r) => (r.hidden = !open));
    const c = $('.pg-chev', tr); if (c) c.classList.toggle('on', open);
  });
}

/* ---------- แยกชื่อสินค้าพาณิชย์ → กลุ่ม (กำลังอัด / ชนิด / ขนาด) + ยี่ห้อ ---------- */
const cleanBrand = (s) => String(s).replace(/\(\s*ลบ\.ม\.\s*\)/g, '').replace(/^\s*ตรา\s*/, '').replace(/ซีเแพค/g, 'ซีแพค').replace(/นกอินทรีย์/g, 'นกอินทรี')
  .replace(/ปูนซิเมนต์/g, 'ปูนซีเมนต์').replace(/ตึกนำเงิน/g, 'ตึกน้ำเงิน').replace(/\s+/g, ' ').trim();
/** เหล็กเส้น: SR24 → SD30 → SD40 → SD40 (Tempcore) → SD50 แล้วเรียงตามขนาด */
const steelRank = (n) => (/SR\.?\s*24/i.test(n) ? 1 : /SD\.?\s*30/i.test(n) ? 2 : /SD\.?\s*40/i.test(n) ? (/tempcore/i.test(n) ? 4 : 3) : /SD\.?\s*50/i.test(n) ? 5 : 9);
const pad = (v, n = 6) => String(Math.round(Number(v) * 100) || 0).padStart(n, '0');
/** ท่อ คสล. ของพาณิชย์ → "ท่อ คสล. ชั้น 3 Ø0.60 ม." • แบบ = มอก. ที่ระบุ (ชื่อซ้ำหลายรหัส) */
function pipeParts(n) {
  const c = /ชั้น\s*(\d)/.exec(n), d = /ศก\.\s*(\d+(?:\.\d+)?)/.exec(n), L = /x\s*(\d+(?:\.\d+)?)/.exec(n), std = /มอก\.?\s*([\d/.-]+\d)/.exec(n);
  const bell = /ระฆัง/.test(n), plain = /ไม่เสริมเหล็ก/.test(n), dia = d ? Number(d[1]).toFixed(2) : '';
  return { cls: c ? c[1] : '', dia, std: std ? 'มอก.' + std[1] : '', label: `${plain ? 'ท่อคอนกรีตไม่เสริมเหล็ก' : 'ท่อ คสล.'}${c ? ' ชั้น ' + c[1] : ''} Ø${dia} ม.${bell ? ' ปากระฆัง' : ''}${L ? ` ยาว ${L[1]} ม.` : ''}`, sort: `${plain ? 1 : 0}${bell ? 1 : 0}${c ? c[1] : 0}-${pad(dia)}-${L ? pad(L[1]) : ''}` };
}
export function splitItem(kind, name) {
  const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (kind === 'concrete') {
    const a = /ลูกบาศก์\s*(\d+)/.exec(n), b = /ทรงกระบอก\s*(\d+)/.exec(n);
    if (a) { const i = n.lastIndexOf('ตร.ซม.'); return { key: `c${a[1]}-${b ? b[1] : ''}`, sort: pad(a[1]) + pad(b ? b[1] : 0), label: `ลูกบาศก์ ${a[1]}${b ? ` / ทรงกระบอก ${b[1]}` : ''} กก./ตร.ซม.`, brand: cleanBrand(i >= 0 ? n.slice(i + 6) : '') || '—' }; }
  }
  if (kind === 'concrete' || kind === 'cement') {
    const i = n.search(/\s*ตรา/), base = (i >= 0 ? n.slice(0, i) : n).trim(), brand = i >= 0 ? cleanBrand(n.slice(i)) : '';
    if (kind === 'cement') {
      const type = (/^(ปูนซีเมนต์\S*)/.exec(base) || [])[1] || base, use = ((/สำหรับ\s*(งาน\S*)/.exec(base) || [])[1] || '').replace(/และ.*$/, ''), bag = (/บรรจุ\s*(\d+)\s*กก/.exec(base) || [])[1];
      return { key: [type, use, bag].join('|'), sort: [type, use, bag].join('|'), label: [type, use, bag ? bag + ' กก./ถุง' : ''].filter(Boolean).join(' • '), brand };
    }
    return { key: base, sort: base, label: shortConcrete(base), brand };
  }
  if (kind === 'steel') { const d = /(\d+(?:\.\d+)?)\s*มม/.exec(n); return { key: n, sort: `${steelRank(n)}-${pad(d ? d[1] : 0)}-${n}`, label: shortSteel(n), brand: '' }; }
  if (kind === 'pipe') { const p = pipeParts(n); return { key: p.sort, sort: p.sort, label: p.label, brand: p.std || 'ไม่ระบุ มอก.' }; }
  return { key: n, sort: n, label: n, brand: '' };
}
/** รวมราคาตามกลุ่ม: g.rows = Map(ยี่ห้อ → {จังหวัด: {price, item}}) • g.min[จังหวัด] = ราคาต่ำสุดของทุกยี่ห้อ */
function grouped(kind, per, areas) {
  const G = new Map();
  areas.forEach((a) => Object.values(per[a].p).forEach((r) => {
    if (!num(r.price)) return;
    const s = splitItem(kind, r.item);
    let g = G.get(s.key); if (!g) G.set(s.key, (g = { ...s, unit: r.unit, rows: new Map(), names: new Set() }));
    g.names.add(r.item);
    const bk = s.brand || '', b = g.rows.get(bk) || (g.rows.set(bk, {}), g.rows.get(bk));
    if (!b[a] || Number(r.price) < b[a].price) b[a] = { price: Number(r.price), item: r.item };
  }));
  const out = [...G.values()].sort((x, y) => natural(x.sort, y.sort));
  out.forEach((g) => {
    g.brands = [...g.rows.keys()].sort(natural); g.min = {};
    areas.forEach((a) => g.brands.forEach((b) => { const v = g.rows.get(b)[a]; if (v && (!g.min[a] || v.price < g.min[a].price)) g.min[a] = { ...v, brand: b }; }));
  });
  return out;
}

/* ---------- ฟอร์มกรอกราคา (ใบสืบยาง / ออกราคาวัสดุจากแหล่ง) ---------- */
function docForm(kind, doc, period, main, app, from = null) {
  const isA = kind === 'asphalt', provs = provinces();
  // ชุดใหม่เริ่มจากราคาชุดล่าสุด แก้เฉพาะที่เปลี่ยน • วัสดุจากแหล่ง: ชุดใหม่แทนที่ทั้งชุด (เริ่มว่างจะทำให้รายการอื่นหาย)
  // ยาง: เริ่มจากใบสืบที่กด "กรอกเดือนนี้" หรือใบสืบล่าสุดของบริษัทนั้นก่อนเดือนที่เลือก
  const latestA = (s) => docsOf('asphalt').filter((d) => d.source === s && d.period <= period).sort(by('period')).pop() || null;
  const last = doc ? null : from || (isA ? latestA('Tipco') : docsOf(kind).filter((d) => d.period <= iso(today())).sort(by('period')).pop());
  const old = doc ? pricesOf(doc.doc_id) : last ? pricesOf(last.doc_id) : [];
  const f = doc ? { ...doc } : { source: last ? last.source : isA ? 'Tipco' : 'สทล.2', period: isA ? period : iso(today()), doc_no: '', doc_date: iso(today()), note: !isA && last ? last.note || '' : '', file_url: '' };
  const lastHint = (l) => (l ? ` • เริ่มจากราคา${isA ? 'เดือน ' + thMonth(l.period) : 'ที่ออกเมื่อ ' + thDate(l.period)} แก้เฉพาะที่เปลี่ยน` : '');
  const val = {}; old.forEach((r) => (val[r.item + '|' + r.area] = r));
  const v = (n, a, k) => { const r = val[n + '|' + a]; return r && num(r[k]) ? r[k] : ''; };
  const names = uniq(items(kind).map((i) => i.name).concat(old.map((r) => r.item))).filter((n) => isA || normName(n) !== normName(MIX_NAME));
  const srcs = uniq((isA ? ['Tipco', 'Zola'] : ['สทล.2']).concat(docsOf(kind).map((d) => d.source))).filter((s) => !AUTO.includes(s));
  const inp = (n, a, k, w) => `<td><input class="inp num" style="height:36px;min-width:${w}px" data-n="${esc(n)}" data-a="${esc(a)}" data-k="${k}" value="${esc(v(n, a, k))}" inputmode="decimal"></td>`;
  const bo = bulkOnly();
  const row = (n) => `<tr><td><b>${esc(n)}</b></td>${isA ? inp(n, '-', 'price', 110) + (bo.has(n) ? '<td></td>' : inp(n, '-', 'price2', 110)) : provs.map((a) => inp(n, a, 'price', 90)).join('')}</tr>`;
  modal(`${modalHead(doc ? 'แก้ไขราคา ' + doc.source : isA ? 'กรอกราคายางจากใบสืบ' : 'ออกราคาวัสดุจากแหล่ง', (isA ? 'ไม่รวม VAT • Bulk = บาท/ตัน • ช่องว่าง = ไม่มีราคา' : 'มีผลตั้งแต่วันที่ออกราคา จนกว่าจะออกราคาใหม่ • ช่องว่าง = ไม่มีราคา') + (doc ? ` • เปลี่ยน${isA ? 'เดือน' : 'วันที่'} = บันทึกเป็นชุดใหม่ (ชุดเดิมยังอยู่)` : ''))}
    ${doc ? '' : `<span class="faint small" id="md-from">${esc(lastHint(last).replace(/^ • /, ''))}</span>`}
    <div class="fgrid">
      <label class="f">${isA ? 'บริษัท / แหล่งราคา *' : 'แหล่งราคา *'}<select class="inp" id="md-srcsel">${srcs.map((s) => `<option ${s === f.source ? 'selected' : ''}>${esc(s)}</option>`).join('')}<option value="__new">+ เพิ่ม${isA ? 'บริษัท' : 'แหล่ง'}ใหม่…</option></select></label>
      <label class="f" id="md-srcnew" style="display:none">ชื่อ${isA ? 'บริษัท' : 'แหล่ง'}ใหม่ *<input class="inp" id="md-src" placeholder="${isA ? 'เช่น Shell, ESSO, บจก. …' : 'เช่น สทล.2'}"></label>
      <label class="f">${isA ? 'เดือน *' : 'วันที่ออกราคา (มีผล) *'}<input class="inp" type="${isA ? 'month' : 'date'}" id="md-per" value="${esc(f.period)}"></label>
      <label class="f">เลขที่เอกสาร<input class="inp" id="md-no" value="${esc(f.doc_no || '')}"></label>
      ${isA ? `<label class="f">วันที่ในใบสืบ<input class="inp" type="date" id="md-dd" value="${esc(f.doc_date || '')}"></label>` : ''}
    </div>
    <label class="f">ลิงก์ไฟล์เอกสาร (Google Drive ฯลฯ)<input class="inp" id="md-url" value="${esc(f.file_url || '')}" placeholder="https://"></label>
    <label class="f">หมายเหตุ<input class="inp" id="md-note" value="${esc(f.note || '')}" placeholder="${isA ? '' : 'เช่น ราคาประชุมเมื่อ … • ไม่รวม VAT 7%'}"></label>
    ${isA ? '' : `<div class="row wrap" style="gap:8px"><label class="btn sm">${icon('up', 14)}กรอกจากไฟล์ (Excel / PDF)<input type="file" id="md-file" accept=".xlsx,.xls,.csv,.pdf" hidden></label><span class="faint small" id="md-msg">ไฟล์ต้องมีหัวตารางชื่อจังหวัด และชื่อวัสดุอยู่ต้นแถว • หินผสมแอสฟัลต์ระบบคำนวณให้เอง</span></div>`}
    <div class="scroll-x" style="max-height:46vh;overflow-y:auto"><table class="tbl"><thead><tr><th>${isA ? 'ชนิดยาง' : 'วัสดุ'}</th>${isA ? '<th class="r">Bulk</th><th class="r">บรรจุภัณฑ์</th>' : provs.map((a) => `<th class="r">${esc(a)}</th>`).join('')}</tr></thead>
      <tbody id="md-rows">${names.map(row).join('')}</tbody></table></div>
    <div class="row wrap" style="gap:8px"><input class="inp" id="md-newitem" style="flex:1 1 220px" placeholder="${isA ? 'ชนิดยางที่ไม่มีในรายการ' : 'วัสดุที่ไม่มีในรายการ'}"><button class="btn sm" id="md-additem">${icon('plus', 14)}เพิ่มแถว</button></div>
    <span class="faint small">รายการประจำแก้ได้ที่ ตั้งค่า › รายการวัสดุ</span>
    <span class="err" id="md-err"></span>
    <div class="dlg-foot">${doc ? '<button class="btn danger" id="md-del" style="margin-right:auto">ลบชุดราคานี้</button>' : ''}<button class="btn" data-dismiss>ยกเลิก</button><button class="btn pri" id="md-save">บันทึก</button></div>`, { wide: true });
  const err = (m) => ($('#md-err').textContent = m);
  const done = (msg) => { closeModal(); toast(msg); view(main, kind, app); };
  const sel = $('#md-srcsel'), box = $('#md-srcnew');
  const showNew = () => { box.style.display = sel.value === '__new' ? '' : 'none'; if (sel.value === '__new') $('#md-src').focus(); };
  if (!srcs.length) sel.value = '__new';
  libPicker($('#md-url'));
  // ใบสืบยางชุดใหม่: เปลี่ยนบริษัท → เติมราคาจากใบสืบล่าสุดของบริษัทนั้นใหม่
  const refill = (d) => {
    $$('#modal-root [data-n]').forEach((el) => (el.value = ''));
    if (d) pricesOf(d.doc_id).forEach((r) => ['price', 'price2'].forEach((k) => { const el = $(`#modal-root [data-n="${CSS.escape(r.item)}"][data-a="${CSS.escape(r.area)}"][data-k="${k}"]`); if (el && num(r[k])) el.value = r[k]; }));
    if ($('#md-from')) $('#md-from').textContent = lastHint(d).replace(/^ • /, '');
  };
  sel.onchange = () => { showNew(); if (isA && !doc && sel.value !== '__new') refill(latestA(sel.value)); };
  showNew();
  const source = () => (sel.value === '__new' ? $('#md-src').value : sel.value).trim();
  $('#md-additem').onclick = () => {
    const n = $('#md-newitem').value.trim();
    if (!n) return err('พิมพ์ชื่อรายการก่อนกดเพิ่มแถว');
    if ($$('#md-rows tr').some((tr) => tr.cells[0].textContent === n)) return err(`"${n}" มีอยู่แล้ว`);
    $('#md-rows').insertAdjacentHTML('beforeend', row(n)); $('#md-newitem').value = ''; err('');
    $$('#md-rows tr').pop().querySelector('input').focus();
  };
  const fileIn = $('#md-file');
  if (fileIn) fileIn.onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const msg = $('#md-msg'); msg.textContent = 'กำลังอ่านไฟล์…'; err('');
    try {
      const got = parseQuarry(await readTable(file), provs).filter((g) => normName(g.name) !== normName(MIX_NAME));
      let n = 0, added = 0;
      got.forEach((g) => {
        let tr = $$('#md-rows tr').find((x) => normName(x.cells[0].textContent) === normName(g.name)) || $$('#md-rows tr').find((x) => { const a = normName(x.cells[0].textContent), b = normName(g.name); return a.length > 2 && (b.startsWith(a) || a.startsWith(b)); });
        if (!tr) { $('#md-rows').insertAdjacentHTML('beforeend', row(g.name)); tr = $$('#md-rows tr').pop(); added++; }
        Object.entries(g.vals).forEach(([a, v]) => { const el = tr.querySelector(`[data-a="${CSS.escape(a)}"]`); if (el) { el.value = v; n++; } });
      });
      if (!n) throw new Error('อ่านไฟล์ได้แต่ไม่พบราคาที่ตรงกับรายการวัสดุ/จังหวัด');
      msg.textContent = `กรอกจากไฟล์แล้ว ${n} ช่อง${added ? ` (เพิ่มแถวใหม่ ${added} รายการ)` : ''} — ตรวจทานก่อนบันทึก`;
    } catch (x) { msg.textContent = ''; err(x.message); }
  };
  $('#md-save').onclick = async (e) => {
    const b = e.currentTarget, prices = {};
    $$('#modal-root [data-n]').forEach((el) => { const k = el.dataset.n + '|' + el.dataset.a; const o = prices[k] || (prices[k] = { item: el.dataset.n, area: el.dataset.a, price: '', price2: '' }); o[el.dataset.k] = el.value.replace(/,/g, '').trim(); });
    const bad = Object.values(prices).find((o) => [o.price, o.price2].some((x) => x !== '' && isNaN(Number(x))));
    if (bad) return err(`ราคา "${bad.item}" ต้องเป็นตัวเลข`);
    if (!source()) return err(`กรุณาใส่ชื่อ${isA ? 'บริษัท' : 'แหล่ง'}`);
    const d = { kind, source: source(), period: $('#md-per').value, doc_no: $('#md-no').value.trim(), doc_date: isA ? $('#md-dd').value : $('#md-per').value, file_url: $('#md-url').value.trim(), note: $('#md-note').value.trim() };
    // แก้ชุดเดิมแต่เปลี่ยนเดือน/วันที่/แหล่ง = ชุดใหม่ — เดิมย้ายชุดเก่าไปทั้งชุด ทำให้เดือนเก่าไม่มีราคาเหลือ
    if (doc && d.period === doc.period && d.source === doc.source) d.doc_id = doc.doc_id;
    busy(b);
    try {
      const r = await call('saveMatDoc', { doc: d, prices: Object.values(prices) });
      S.db.MatDocs = S.db.MatDocs.filter((x) => x.doc_id !== r.doc.doc_id).concat([r.doc]);
      S.db.MatPrices = S.db.MatPrices.filter((x) => x.doc_id !== r.doc.doc_id).concat(r.prices);
      if (isA) ui.month = r.doc.period; else ui.date = r.doc.period;
      done('บันทึกราคาแล้ว');
    } catch (x) { err(x.message); busy(b, false); }
  };
  const del = $('#md-del');
  if (del) del.onclick = async () => {
    if (!confirm('ลบราคาชุดนี้ทั้งหมด?')) return;
    busy(del);
    try {
      await call('deleteMatDoc', { doc_id: doc.doc_id });
      S.db.MatDocs = S.db.MatDocs.filter((x) => x.doc_id !== doc.doc_id);
      S.db.MatPrices = S.db.MatPrices.filter((x) => x.doc_id !== doc.doc_id);
      done('ลบแล้ว');
    } catch (x) { err(x.message); busy(del, false); }
  };
}

/* ---------- เหล็กเส้น: พาณิชย์จังหวัด + กรุงเทพฯ (อัตโนมัติ) ---------- */
const shortSteel = (n) => n.replace(/^เหล็กเส้นกลมผิวเรียบ\s*/, 'กลม ').replace(/^เหล็กเส้นกลม(ผิว)?ข้ออ้อย\s*/, 'ข้ออ้อย ').replace(/^เหล็กเส้น\s*/, '')
  .replace(/มอก\.\s*[\d-]+\s*/, '').replace(/ขนาดเส้นผ่านศูนย์กลาง\s*/, 'Ø').replace(/\s*ยาว\s*10\s*เมตร/, '').replace(/\s+/g, ' ').trim();
const natural = (a, b) => String(a).localeCompare(String(b), 'th', { numeric: true });
function steel(main, app, head) {
  const all = docsOf('steel'), months = uniq(all.map((d) => d.period)).sort();
  const cur = ui.smonth || months[months.length - 1] || iso(today()).slice(0, 7), list = ['กรุงเทพฯ'].concat(provinces());
  const body = areaSection('steel', 'เหล็กเส้น (บาท/ตัน)', cur, list);
  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ราคาเหล็กเส้น <span class="h-sub">${thMonth(cur)}</span></h1><span class="muted small">ราคาจากพาณิชย์จังหวัดและกรุงเทพฯ อัปเดตให้ทุกเช้า</span>
      ${hint(['ราคาไม่รวม VAT', 'แต่ละพื้นที่ใช้ราคาเดือนล่าสุดที่ประกาศ', 'เรียงจาก SR24 → SD40 → SD50 แล้วตามขนาด', 'ตัวเลข<b style="color:#0058B0">สีน้ำเงิน</b>คือราคาที่ถูกที่สุดในแถว'])}</div>
    <label class="f" style="flex:0 0 170px">เดือน<input class="inp" type="month" id="ps-m" value="${esc(cur)}"></label></div>
  ${filterBar(list, 'ค้นรายการ เช่น SD40, 12 มม.')}
  ${body || empty('ยังไม่มีราคาเหล็กเส้น — ระบบจะดึงจากพาณิชย์ให้อัตโนมัติทุกเช้า')}`;
  $('#ps-m').onchange = (e) => { if (e.target.value) { ui.smonth = e.target.value; view(main, '', app); } };
  bindTables(main, list, () => view(main, '', app));
}

/** ตารางราคาแยกพื้นที่ (คอนกรีต / ปูน / เหล็กเส้น / ท่อพาณิชย์): แต่ละพื้นที่ใช้เดือนล่าสุด ≤ เดือนที่เลือก */
function latestByArea(kind, cur, areas, source) {
  const ds = S.db.MatDocs.filter((d) => d.kind === kind && d.period <= cur && (!source || d.source === source)), per = {};
  areas.forEach((a) => {
    const d = ds.filter((x) => pricesOf(x.doc_id).some((r) => r.area === a)).sort(by('period')).pop();
    if (d) { per[a] = { period: d.period, p: {} }; pricesOf(d.doc_id).filter((r) => r.area === a).forEach((r) => (per[a].p[r.item] = r)); }
  });
  return per;
}
/** ตารางรายการ × จังหวัด: รายการที่มีหลายยี่ห้อ (หรือหลายแบบ) รวมเป็นแถวเดียว แสดงราคาต่ำสุด — แตะแถวเพื่อดูแยกยี่ห้อ */
function areaSection(kind, title, cur, areaList, opt = {}) {
  const per = latestByArea(kind, cur, areaList, opt.source), all = areaList.filter((a) => per[a]);
  if (!all.length) return '';
  const areas = pickAreas(all), id = kind + (opt.source ? '-' + opt.source : ''), vName = opt.variant || 'ยี่ห้อ';
  const gs = grouped(kind, per, areas).filter((g) => matchQ(g.label, ...g.brands, ...g.names));
  const multi = (g) => g.brands.length > 1, kOf = (g) => id + '|' + g.key;
  const qBrand = (g) => multi(g) && !!ui.q && !matchQ(g.label) && g.brands.some((b) => matchQ(b));   // ค้นเจอที่ยี่ห้อ → เปิดให้เห็น
  const hdr = (a) => a + (per[a].period !== cur ? ` (${thMonth(per[a].period)})` : '');
  const pr = (o, a) => (o[a] ? r2(o[a].price) : '');
  COPY[id] = {
    wide: () => [['รายการ', vName, 'หน่วย'].concat(areas.map(hdr))].concat(gs.flatMap((g) => [[g.label, multi(g) ? 'ต่ำสุด' : g.brands[0], 'บาท/' + g.unit].concat(areas.map((a) => pr(g.min, a)))]
      .concat(multi(g) && (OPEN.has(kOf(g)) || qBrand(g)) ? g.brands.map((b) => [g.label, b, 'บาท/' + g.unit].concat(areas.map((a) => pr(g.rows.get(b), a)))) : []))),
    long: () => [['จังหวัด', 'เดือนราคา', 'รายการ', vName, 'ราคา (บาท)', 'หน่วย', 'ต่ำสุดของรายการในจังหวัด', 'ชื่อตามพาณิชย์']]
      .concat(gs.flatMap((g) => areas.flatMap((a) => g.brands.filter((b) => g.rows.get(b)[a]).map((b) => { const v = g.rows.get(b)[a]; return [a, thMonth(per[a].period), g.label, b, r2(v.price), g.unit, g.min[a] && g.min[a].price === v.price ? 'ใช่' : '', v.item]; }))))
  };
  const minCell = (v, m) => `<td class="r num" style="${v && m && v.price === m.price ? 'color:#0058B0;font-weight:700' : 'color:var(--muted)'}">${fmt(v && v.price)}</td>`;
  const rows = gs.map((g) => {
    const m = multi(g), key = kOf(g), open = m && (OPEN.has(key) || qBrand(g));
    const low = lowest(areas.map((a) => g.min[a] && g.min[a].price));
    const head = `<tr ${m ? `class="pg-row" data-tg="${esc(key)}" title="แตะเพื่อดูราคาแยก${vName}"` : ''}><td style="padding-left:${m ? 10 : 18}px" title="${esc([...g.names].join('\n'))}">${m ? `<span class="pg-chev ${open ? 'on' : ''}">${icon('chev', 14)}</span>` : ''}<b>${esc(g.label)}</b> <span class="faint small">บาท/${esc(g.unit)}</span>${m ? `<br><span class="faint small" style="padding-left:20px">ต่ำสุดจาก ${g.brands.length} ${vName}</span>` : g.brands[0] && g.brands[0] !== 'ไม่ระบุ มอก.' ? `<br><span class="faint small">${esc(g.brands[0])}</span>` : ''}</td>${areas.map((a) => { const v = g.min[a]; return cell(v && v.price, low).replace(/<\/td>$/, m && v ? `<br><span class="faint small" style="font-weight:400">${esc(v.brand)}</span></td>` : '</td>'); }).join('')}</tr>`;
    const subs = m ? g.brands.map((b) => { const r = g.rows.get(b); return `<tr class="pg-sub" data-sub="${esc(key)}" ${open ? '' : 'hidden'}><td style="padding-left:40px" title="${esc(uniq(Object.values(r).map((v) => v.item)).join('\n'))}">${esc(b)}</td>${areas.map((a) => minCell(r[a], g.min[a])).join('')}</tr>`; }).join('') : '';
    return head + subs;
  }).join('');
  return `<section class="card flush scroll-x"><div class="row wrap" style="padding:14px 18px 4px;gap:8px"><h2 style="margin:0">${title}</h2>${stamp(syncAt(kind), { kind: 'sync' })}${copyBtns(id, true)}</div>
    ${gs.length ? `<table class="tbl pg-tbl"><thead><tr><th style="padding-left:18px">รายการ</th>${areas.map((a) => `<th class="r">${esc(a)}${per[a].period !== cur ? `<br><span class="faint">${thMonth(per[a].period)}</span>` : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table>` : '<p class="faint small" style="padding:0 18px 14px;margin:0">ไม่พบรายการที่ค้น</p>'}</section>`;
}

/* ---------- ท่อ คสล. ของแต่ละแขวง (กรอกเอง รายเดือน) ---------- */
// source = หน่วยงาน (แขวง) • item = โรงงาน • area = Ø (ม.) • price = มอก. ชั้น 2 • price2 = ชั้น 3 • unit = ที่ตั้งโรงงาน
export const PIPE_DIA = ['0.30', '0.40', '0.60', '0.80', '1.00', '1.20', '1.50'];
const pipeUnits = () => units().filter((u) => u.kind !== 'เขต').map((u) => u.name);
function pipeData(d) {
  const f = {};
  pricesOf(d.doc_id).forEach((r) => { const o = f[r.item] || (f[r.item] = { name: r.item, loc: r.unit || '', c2: {}, c3: {} }); o.c2[r.area] = r.price; o.c3[r.area] = r.price2; if (r.unit) o.loc = r.unit; });
  return Object.values(f);
}
function pipe(main, app, head) {
  const all = docsOf('pipe').filter((d) => !AUTO.includes(d.source)), edit = canPrice(), provs = provinces();
  const months = uniq(docsOf('pipe').map((d) => d.period)).sort();
  const cur = ui.pmonth || months[months.length - 1] || iso(today()).slice(0, 7);
  const srcs = uniq(pipeUnits().concat(all.map((d) => d.source)));
  // ตัวกรองจังหวัด: แขวงแสดงเมื่อจังหวัดของแขวงถูกเลือก • ค้นหา = ชื่อโรงงาน / ที่ตั้ง
  const sel = pickAreas(provs), provOf = (s) => (units().find((u) => u.name === s) || {}).province || '';
  const blocks = srcs.map((s) => all.filter((d) => d.source === s && d.period <= cur).sort(by('period')).pop()).filter((d) => d && (!provOf(d.source) || sel.includes(provOf(d.source))));
  const tpso = areaSection('pipe', 'ราคาพาณิชย์จังหวัด • ท่อระบายน้ำ คสล. ปากลิ้นราง (บาท/ท่อน ยาว 1 ม.)', cur, provs, { source: 'พาณิชย์จังหวัด', variant: 'แบบ (มอก.)' });
  const card = (d) => {
    const fs = pipeData(d).filter((f) => matchQ(f.name, f.loc)), low = (k, dia) => lowest(fs.map((f) => f[k][dia]));
    if (!fs.length) return '';
    COPY['p-' + d.doc_id] = { wide: () => [['แขวง', 'โรงงาน', 'ที่ตั้ง'].concat(PIPE_DIA.map((x) => 'ชั้น 2 Ø' + x), PIPE_DIA.map((x) => 'ชั้น 3 Ø' + x))].concat(fs.map((f) => [d.source, f.name, f.loc].concat(PIPE_DIA.map((x) => r2(f.c2[x])), PIPE_DIA.map((x) => r2(f.c3[x]))))) };
    return `<section class="card flush scroll-x">
      <div class="row wrap" style="padding:14px 18px 6px;gap:8px"><span class="grow"><b>${esc(d.source)}</b> • ราคาเดือน ${thMonth(d.period)}${fileLink(d)} ${docStamp(d)}${d.doc_no || d.note ? `<br><span class="faint small">${esc([d.doc_no, d.note].filter(Boolean).join(' • '))}</span>` : ''}</span>${copyBtns('p-' + d.doc_id)}${edit ? `<button class="btn sm" data-pe="${esc(d.doc_id)}">แก้ไข</button>` : ''}</div>
      <table class="tbl pipetbl"><thead><tr><th rowspan="2" style="padding-left:18px">โรงงาน / ที่ตั้ง</th><th colspan="${PIPE_DIA.length}" class="center">มอก. ชั้น 2 (บาท/ม.)</th><th colspan="${PIPE_DIA.length}" class="center pc3">มอก. ชั้น 3 (บาท/ม.)</th></tr>
        <tr>${['c2', 'c3'].map((k) => PIPE_DIA.map((x, i) => `<th class="r faint ${k === 'c3' && !i ? 'pc3' : ''}">Ø ${x}</th>`).join('')).join('')}</tr></thead>
      <tbody>${fs.map((f) => `<tr><td style="padding-left:18px;min-width:220px"><b>${esc(f.name)}</b>${f.loc ? `<br><span class="faint small">${esc(f.loc)}</span>` : ''}</td>${['c2', 'c3'].map((k) => PIPE_DIA.map((x, i) => cell(f[k][x], low(k, x)).replace('<td class="r num"', `<td class="r num${k === 'c3' && !i ? ' pc3' : ''}"`)).join('')).join('')}</tr>`).join('')}</tbody></table></section>`;
  };
  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ราคาท่อ คสล. <span class="h-sub">${thMonth(cur)}</span></h1><span class="muted small">ราคาหน้าโรงงานในพื้นที่ของแต่ละแขวง</span>
      ${hint(['ราคาเป็นบาทต่อเมตร ไม่รวม VAT และค่าขนส่ง', 'แต่ละแขวงใช้ราคาเดือนล่าสุดที่กรอกไว้', 'ตัวเลข<b style="color:#0058B0">สีน้ำเงิน</b>คือราคาที่ถูกที่สุดในแขวง'])}</div>
    <label class="f" style="flex:0 0 170px">เดือน<input class="inp" type="month" id="pp-m" value="${esc(cur)}"></label>
    ${(S.db.MatSources || []).some((s) => s.kind === 'ท่อ คสล.') ? '<a class="btn" href="#/prices/survey" id="pp-raw">ราคาสืบจากโรงท่อ</a>' : ''}
    ${edit ? `<button class="btn pri" id="pp-add">${icon('plus', 16)}กรอกราคาท่อ</button>` : ''}</div>
  ${filterBar(provs, 'ค้นโรงงาน / ขนาด เช่น Ø0.60')}
  ${blocks.length ? blocks.map(card).join('') : empty('ยังไม่มีราคาท่อของแขวง — กด "กรอกราคาท่อ" แล้วกรอกเอง หรือนำเข้าจากไฟล์ Excel')}
  ${tpso || `<div class="note grey">ยังไม่มีราคาท่อ คสล. จากพาณิชย์จังหวัด (มีเฉพาะบางจังหวัด) — ระบบดึงให้อัตโนมัติพร้อมราคาคอนกรีต/เหล็กเส้นทุกเช้า</div>`}`;
  $('#pp-m').onchange = (e) => { if (e.target.value) { ui.pmonth = e.target.value; view(main, '', app); } };
  bindTables(main, provs, () => view(main, '', app));
  if ($('#pp-add')) $('#pp-add').onclick = () => pipeForm(null, cur, main, app);
  if ($('#pp-raw')) $('#pp-raw').onclick = () => (S.ui.survey = Object.assign(S.ui.survey || {}, { kind: 'ท่อ คสล.', area: '' }));
  on(main, '[data-pe]', 'click', (e, b) => pipeForm(S.db.MatDocs.find((d) => d.doc_id === b.dataset.pe), cur, main, app));
}

function pipeForm(doc, month, main, app) {
  const us = uniq(pipeUnits().concat(doc ? [doc.source] : []));
  const f = doc ? { ...doc } : { source: us[0] || '', period: month, doc_no: '', note: 'ไม่รวม VAT 7% • ไม่รวมค่าขนส่ง', file_url: '' };
  const copy = (d) => (d ? pipeData(d).map((x) => ({ name: x.name, loc: x.loc, c2: { ...x.c2 }, c3: { ...x.c3 } })) : []);
  /** กรอกเดือนใหม่: เริ่มจากราคาเดือนล่าสุดของแขวงนั้น (แก้เฉพาะที่เปลี่ยน) */
  const latestOf = (s) => docsOf('pipe').filter((d) => d.source === s && d.period <= f.period).sort(by('period')).pop();
  let rows = copy(doc || latestOf(f.source));
  if (!rows.length) rows.push({ name: '', loc: '', c2: {}, c3: {} });
  const v = (x) => (num(x) ? x : '');
  const rowHtml = (r, i) => `<tr data-r="${i}"><td><input class="inp" data-f="name" value="${esc(r.name)}" placeholder="ชื่อโรงงาน" style="min-width:190px;height:36px"><input class="inp" data-f="loc" value="${esc(r.loc)}" placeholder="ที่ตั้ง / กม. / พิกัด" style="min-width:190px;height:32px;margin-top:4px;font-size:12px"></td>
    ${['c2', 'c3'].map((k) => PIPE_DIA.map((x) => `<td><input class="inp num" data-k="${k}" data-d="${x}" value="${esc(v(r[k][x]))}" inputmode="decimal" style="width:84px;height:36px"></td>`).join('')).join('')}
    <td><button class="icon-btn sm" data-rm="${i}" aria-label="ลบโรงงาน">${icon('x', 14)}</button></td></tr>`;
  modal(`${modalHead(doc ? 'แก้ไขราคาท่อ ' + doc.source : 'กรอกราคาท่อ คสล.', 'บาท/ม. • ไม่รวม VAT • ช่องว่าง = ไม่มีราคา • นำเข้าจากไฟล์ Excel / PDF (ที่มีตัวอักษร) ได้' + (doc ? ' • เปลี่ยนเดือน = บันทึกเป็นชุดใหม่ (ชุดเดิมยังอยู่)' : ''))}
    <div class="fgrid">
      <label class="f">แขวง *<select class="inp" id="pf-src">${us.map((s) => `<option ${s === f.source ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label class="f">เดือน *<input class="inp" type="month" id="pf-per" value="${esc(f.period)}"></label>
      <label class="f">เลขที่เอกสาร<input class="inp" id="pf-no" value="${esc(f.doc_no || '')}"></label>
    </div>
    <div class="fgrid"><label class="f">ลิงก์ไฟล์เอกสาร<input class="inp" id="pf-url" value="${esc(f.file_url || '')}" placeholder="https://"></label><label class="f">หมายเหตุ<input class="inp" id="pf-note" value="${esc(f.note || '')}"></label></div>
    <div class="row wrap" style="gap:8px"><label class="btn sm">${icon('up', 14)}กรอกจากไฟล์ (Excel / PDF)<input type="file" id="pf-file" accept=".xlsx,.xls,.csv,.pdf" hidden></label><button class="btn sm" id="pf-tpl">${icon('download', 14)}แม่แบบ Excel</button><span class="faint small" id="pf-msg"></span></div>
    <div class="scroll-x" style="max-height:48vh;overflow-y:auto"><table class="tbl"><thead><tr><th rowspan="2">โรงงาน / ที่ตั้ง</th><th colspan="7" class="center">มอก. ชั้น 2</th><th colspan="7" class="center">มอก. ชั้น 3</th><th rowspan="2"></th></tr>
      <tr>${PIPE_DIA.concat(PIPE_DIA).map((x) => `<th class="r faint">Ø ${x}</th>`).join('')}</tr></thead><tbody id="pf-rows"></tbody></table></div>
    <button class="btn sm" id="pf-addrow" style="align-self:flex-start">${icon('plus', 14)}เพิ่มโรงงาน</button>
    <span class="err" id="pf-err"></span>
    <div class="dlg-foot">${doc ? '<button class="btn danger" id="pf-del" style="margin-right:auto">ลบชุดราคานี้</button>' : ''}<button class="btn" data-dismiss>ยกเลิก</button><button class="btn pri" id="pf-save">บันทึก</button></div>`, { wide: true });
  const err = (m) => ($('#pf-err').textContent = m);
  const sync = () => $$('#pf-rows tr').forEach((tr) => { const r = rows[tr.dataset.r]; $$('[data-f]', tr).forEach((el) => (r[el.dataset.f] = el.value.trim())); $$('[data-k]', tr).forEach((el) => (r[el.dataset.k][el.dataset.d] = el.value.replace(/,/g, '').trim())); });
  libPicker($('#pf-url'));
  const draw = () => { $('#pf-rows').innerHTML = rows.map(rowHtml).join(''); on($('#pf-rows'), '[data-rm]', 'click', (e, b) => { sync(); rows.splice(Number(b.dataset.rm), 1); if (!rows.length) rows.push({ name: '', loc: '', c2: {}, c3: {} }); draw(); }); };
  draw();
  if (!doc) $('#pf-src').onchange = (e) => { f.source = e.target.value; rows = copy(latestOf(f.source)); if (!rows.length) rows.push({ name: '', loc: '', c2: {}, c3: {} }); draw(); const l = latestOf(f.source); $('#pf-msg').textContent = l ? `เริ่มจากราคาเดือน ${thMonth(l.period)} ของแขวงนี้ — แก้เฉพาะที่เปลี่ยน` : ''; };
  if (!doc && latestOf(f.source)) $('#pf-msg').textContent = `เริ่มจากราคาเดือน ${thMonth(latestOf(f.source).period)} ของแขวงนี้ — แก้เฉพาะที่เปลี่ยน`;
  $('#pf-addrow').onclick = () => { sync(); rows.push({ name: '', loc: '', c2: {}, c3: {} }); draw(); };
  $('#pf-tpl').onclick = async () => {
    try { await loadXLSX(); } catch (x) { return toast(x.message, 'err'); }
    const aoa = [['โรงงาน', 'ที่ตั้ง'].concat(PIPE_DIA.map((x) => 'ชั้น 2 Ø' + x), PIPE_DIA.map((x) => 'ชั้น 3 Ø' + x)), ['โรงหล่อท่อ หจก.ตัวอย่าง', 'ทล.101 กม.231+800 LT • ต.… อ.… จ.…', '', 611, 845, 1430, 2730, 3705, '', '', 470, 650, 1100, 2100, 2850, '']];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'ท่อ คสล.'); XLSX.writeFile(wb, 'แม่แบบราคาท่อ.xlsx');
  };
  $('#pf-file').onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const msg = $('#pf-msg'); msg.textContent = 'กำลังอ่านไฟล์…'; err('');
    try {
      const got = parsePipe(await readTable(file));
      if (!got.length) throw new Error('ไม่พบแถวราคาท่อในไฟล์ — ต้องมีหัวคอลัมน์ขนาด Ø 0.30–1.50 (ดูแม่แบบ Excel)');
      sync(); rows = rows.filter((r) => r.name || Object.values(r.c2).some(num) || Object.values(r.c3).some(num));
      got.forEach((g) => { const r = rows.find((x) => normName(x.name) === normName(g.name)); if (r) Object.assign(r, { loc: g.loc || r.loc, c2: { ...r.c2, ...g.c2 }, c3: { ...r.c3, ...g.c3 } }); else rows.push(g); });
      draw(); msg.textContent = `กรอกจากไฟล์แล้ว ${got.length} โรงงาน — ตรวจทานก่อนบันทึก`;
    } catch (x) { msg.textContent = ''; err(x.message); }
  };
  $('#pf-save').onclick = async (e) => {
    sync();
    const prices = [];
    for (const r of rows) {
      const any = PIPE_DIA.some((x) => r.c2[x] || r.c3[x]);
      if (!r.name && !any) continue;
      if (!r.name) return err('กรุณาใส่ชื่อโรงงานทุกแถวที่มีราคา');
      for (const x of PIPE_DIA) {
        const a = r.c2[x] || '', b = r.c3[x] || '';
        if ([a, b].some((y) => y !== '' && isNaN(Number(y)))) return err(`ราคา ${r.name} Ø${x} ต้องเป็นตัวเลข`);
        if (a !== '' || b !== '') prices.push({ item: r.name, area: x, price: a, price2: b, unit: r.loc });
      }
    }
    if (!prices.length) return err('กรุณากรอกราคาอย่างน้อย 1 ช่อง');
    const names = rows.filter((r) => r.name).map((r) => r.name.trim()), dupName = names.find((n, i) => names.indexOf(n) !== i);
    if (dupName) return err(`ชื่อโรงงาน "${dupName}" ซ้ำกัน — รวมเป็นแถวเดียวหรือเติมชื่อให้ต่างกัน`);
    const d = { kind: 'pipe', source: $('#pf-src').value, period: $('#pf-per').value, doc_no: $('#pf-no').value.trim(), doc_date: '', file_url: $('#pf-url').value.trim(), note: $('#pf-note').value.trim() };
    if (doc && d.period === doc.period && d.source === doc.source) d.doc_id = doc.doc_id;   // เปลี่ยนเดือน/แขวง = ชุดใหม่ ชุดเดิมยังอยู่
    const b = e.currentTarget; busy(b);
    try {
      const res = await call('saveMatDoc', { doc: d, prices });
      S.db.MatDocs = S.db.MatDocs.filter((x) => x.doc_id !== res.doc.doc_id).concat([res.doc]);
      S.db.MatPrices = S.db.MatPrices.filter((x) => x.doc_id !== res.doc.doc_id).concat(res.prices);
      ui.pmonth = res.doc.period; closeModal(); toast('บันทึกราคาท่อแล้ว'); view(main, 'pipe', app);
    } catch (x) { err(x.message); busy(b, false); }
  };
  const del = $('#pf-del');
  if (del) del.onclick = async () => {
    if (!confirm('ลบราคาท่อชุดนี้ทั้งหมด?')) return;
    busy(del);
    try {
      await call('deleteMatDoc', { doc_id: doc.doc_id });
      S.db.MatDocs = S.db.MatDocs.filter((x) => x.doc_id !== doc.doc_id); S.db.MatPrices = S.db.MatPrices.filter((x) => x.doc_id !== doc.doc_id);
      closeModal(); toast('ลบแล้ว'); view(main, 'pipe', app);
    } catch (x) { err(x.message); busy(del, false); }
  };
}

/* ---------- อ่านตารางจากไฟล์ (Excel / PDF ที่มีตัวอักษร) ---------- */
/** ชื่อเทียบกันได้: ตัดช่องว่าง/เครื่องหมายคำพูด • แก้สระอำที่ PDF แยกเป็น นิคหิต+สระอา */
const normName = (s) => String(s ?? '').replace(/ํา/g, 'ำ').replace(/[″”“'`]/g, '"').replace(/\s+/g, '').toLowerCase();
const isNum = (s) => /^-?\d{1,3}(,\d{3})+(\.\d+)?$|^-?\d+(\.\d+)?$/.test(String(s).trim());
const toNum = (s) => Number(String(s).replace(/,/g, ''));
let pdfP = null;
function loadPDF() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return pdfP || (pdfP = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = () => { pdfP = null; bad(new Error('โหลดตัวอ่าน PDF ไม่ได้ — ตรวจอินเทอร์เน็ต')); };
    document.head.appendChild(s);
  }));
}
/** คืน { rows: [[{x, s}]] } — Excel: x = เลขคอลัมน์ • PDF: x = ตำแหน่งแนวนอน (บรรทัดเรียงบนลงล่าง) */
async function readTable(file) {
  if (/\.pdf$/i.test(file.name)) {
    const lib = await loadPDF(), pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise, rows = [];
    let chars = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const items = (await (await pdf.getPage(i)).getTextContent()).items.filter((t) => t.str.trim());
      chars += items.reduce((a, t) => a + t.str.trim().length, 0);
      const lines = [];
      items.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]).forEach((t) => {
        const y = t.transform[5], l = lines.find((q) => Math.abs(q.y - y) < 3);
        (l ? l.c : (lines.push({ y, c: [] }), lines[lines.length - 1].c)).push({ x: t.transform[4], s: t.str.trim() });
      });
      lines.forEach((l) => rows.push(l.c.sort((a, b) => a.x - b.x)));
    }
    if (chars < 30) throw new Error('ไฟล์ PDF นี้เป็นภาพสแกน ไม่มีตัวอักษรให้อ่าน — ใช้ไฟล์ Excel (ดาวน์โหลดแม่แบบ) หรือกรอกเอง');
    return { pdf: true, rows };
  }
  await loadXLSX();
  const wb = XLSX.read(await file.arrayBuffer()), aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
  return { pdf: false, rows: aoa.map((r) => r.map((s, x) => ({ x, s: String(s ?? '').replace(/\s+/g, ' ').trim() })).filter((c) => c.s)) };
}
/** คอลัมน์ตัวเลขในแถว → คอลัมน์หัวตารางที่ใกล้ที่สุด (Excel ตรงเลขคอลัมน์ • PDF ใกล้สุดตามแนวนอน) */
function nearest(cols, x, pdf) {
  if (!pdf) return cols.find((c) => c.x === x) || null;
  let best = null, d = Infinity; cols.forEach((c) => { const k = Math.abs(c.x - x); if (k < d) { d = k; best = c; } });
  const gap = cols.length > 1 ? Math.min(...cols.slice(1).map((c, i) => Math.abs(c.x - cols[i].x))) : 80;
  return d <= gap * 0.75 ? best : null;
}
/** ราคาวัสดุจากแหล่ง: หัวตาราง = ชื่อจังหวัด • แต่ละแถว = ชื่อวัสดุ + ราคาตามจังหวัด */
function parseQuarry(t, areas) {
  const hi = t.rows.findIndex((r) => areas.filter((a) => r.some((c) => normName(c.s).includes(normName(a)))).length >= Math.min(2, areas.length));
  if (hi < 0) throw new Error('ไม่พบหัวตารางที่มีชื่อจังหวัด (' + areas.join(', ') + ')');
  const cols = areas.map((a) => { const c = t.rows[hi].find((q) => normName(q.s).includes(normName(a))); return c ? { a, x: c.x } : null; }).filter(Boolean);
  const out = [];
  t.rows.slice(hi + 1).forEach((r) => {
    const label = r.filter((c) => !isNum(c.s) && c.s !== '-').map((c) => c.s).join(' ').replace(/^\d+\.?\s*/, '').trim();
    const vals = {};
    r.filter((c) => isNum(c.s)).forEach((c) => { const col = nearest(cols, c.x, t.pdf); if (col && vals[col.a] === undefined) vals[col.a] = toNum(c.s); });
    if (label && Object.keys(vals).length) out.push({ name: label, vals });
  });
  return out;
}
/** ราคาท่อ: หัวตาราง Ø 0.30–1.50 สองชุด (ชั้น 2 แล้วชั้น 3) • แถวที่มีตัวเลข = โรงงาน • แถวข้อความถัดมา = ชื่อ/ที่ตั้งต่อ */
function parsePipe(t) {
  const diaOf = (s) => { const m = /(\d\.\d{2})/.exec(s); return m && PIPE_DIA.includes(m[1]) ? m[1] : null; };
  let hi = -1, cols = [];
  for (let i = 0; i < t.rows.length && hi < 0; i++) {
    const ds = t.rows[i].filter((c) => diaOf(c.s));
    if (ds.length >= 6) { hi = i; cols = ds.map((c, j) => ({ x: c.x, dia: diaOf(c.s), cls: /ชั้น\s*3/.test(c.s) ? 'c3' : /ชั้น\s*2/.test(c.s) ? 'c2' : j < ds.length / 2 || ds.length <= PIPE_DIA.length ? 'c2' : 'c3' })); }
  }
  if (hi < 0) return [];
  const firstNumX = Math.min(...cols.map((c) => c.x)), head = t.rows.slice(Math.max(0, hi - 3), hi + 1).flat();
  const locX = (head.find((c) => /ที่ตั้ง/.test(c.s)) || {}).x;
  const out = []; let cur = null;
  t.rows.slice(hi + 1).forEach((r) => {
    const text = r.filter((c) => !isNum(c.s) && c.s !== '-' && c.x < firstNumX - (t.pdf ? 5 : 0.5));
    const nums = r.filter((c) => isNum(c.s) && c.x >= firstNumX - (t.pdf ? 20 : 0.5));
    const nameCells = text.filter((c) => locX === undefined ? c === text[0] : c.x < locX - (t.pdf ? 5 : 0.5)), locCells = text.filter((c) => !nameCells.includes(c));
    const name = nameCells.map((c) => c.s).join(' ').replace(/^\d+\.?\s*/, '').trim(), loc = locCells.map((c) => c.s).join(' ').trim();
    if (nums.length) {
      cur = { name, loc, c2: {}, c3: {} }; out.push(cur);
      nums.forEach((c) => { const col = nearest(cols, c.x, t.pdf); if (col) cur[col.cls][col.dia] = String(toNum(c.s)); });
    } else if (cur && (name || loc) && !/หมายเหตุ|ลงชื่อ|ที่มา/.test(name + loc)) {
      // ชื่อที่ขึ้นบรรทัดใหม่ในเซลล์ (ไทยต่อไทย) ต่อกันโดยไม่เว้นวรรค • บรรทัด ต./อ./จ. เป็นที่ตั้ง
      const addLoc = (s) => (cur.loc = cur.loc ? cur.loc + ' • ' + s : s);
      if (name && /^(ต\.|อ\.|จ\.|ตำบล|อำเภอ|จังหวัด)/.test(name)) addLoc(name);
      else if (name) cur.name = cur.name + (/[฀-๿]$/.test(cur.name) && /^[฀-๿]/.test(name) ? '' : ' ') + name;
      if (loc) addLoc(loc);
    } else if (/หมายเหตุ|ลงชื่อ|ที่มา/.test(name + loc)) cur = null;
  });
  return out.filter((f) => f.name);
}

/* ---------- รายการวัสดุทั้งหมดพร้อมราคาล่าสุด (ใช้ในตรวจแผน › ค่าขนส่ง) ---------- */
/** [{ group, item, src, label, price, unit }] — ราคาล่าสุด ณ วันนี้ของทุกหมวด */
export function materialCatalog() {
  const out = [], now = iso(today()), month = now.slice(0, 7), provs = provinces(), add = (o) => num(o.price) && out.push({ ...o, price: Number(o.price) });
  const ia = (n) => (items('asphalt').find((i) => i.name === n) || {}).unit || 'บาท/ตัน';
  const asph = docsOf('asphalt'), bo = bulkOnly();
  uniq(asph.map((d) => d.source)).forEach((s) => {
    const d = asphaltDoc(asph, s, month);
    if (d) pricesOf(d.doc_id).forEach((r) => { add({ group: 'ยางแอสฟัลต์', item: r.item, src: srcLabel(s) + ' • ' + thMonth(d.period), price: r.price, unit: ia(r.item).replace('บาท/', '') }); if (!bo.has(r.item)) add({ group: 'ยางแอสฟัลต์', item: r.item, src: srcLabel(s) + ' • บรรจุภัณฑ์ • ' + thMonth(d.period), price: r.price2, unit: ia(r.item).replace('บาท/', '') }); });
  });
  const qd = docsOf('quarry');
  uniq(qd.map((d) => d.source)).forEach((s) => {
    const d = qd.filter((x) => x.source === s && x.period <= now).sort(by('period')).pop(); if (!d) return;
    const p = {}; pricesOf(d.doc_id).forEach((r) => ((p[r.item] = p[r.item] || {})[r.area] = r.price));
    const qu = (n) => ((items('quarry').find((i) => i.name === n) || {}).unit || 'บาท/ลบ.ม.').replace('บาท/', '');
    Object.keys(p).filter((n) => normName(n) !== normName(MIX_NAME)).forEach((n) => Object.keys(p[n]).forEach((a) => add({ group: 'วัสดุจากแหล่ง', item: n, src: `${s} • ${a}`, price: p[n][a], unit: qu(n) })));
    uniq(Object.values(p).flatMap((o) => Object.keys(o))).forEach((a) => add({ group: 'วัสดุจากแหล่ง', item: MIX_NAME, src: `${s} • ${a} (คำนวณ)`, price: mixPrice(p, a), unit: 'ลบ.ม.' }));
  });
  [['concrete', 'คอนกรีตผสมเสร็จ', provs, shortConcrete], ['cement', 'ปูนซีเมนต์', provs, (n) => n], ['steel', 'เหล็กเส้น', ['กรุงเทพฯ'].concat(provs), shortSteel]].forEach(([k, g, areas, short]) => {
    const per = latestByArea(k, month, areas);
    Object.keys(per).forEach((a) => Object.values(per[a].p).forEach((r) => add({ group: g, item: short(r.item), src: `พาณิชย์ • ${a} • ${thMonth(per[a].period)}`, price: r.price, unit: r.unit || '' })));
  });
  const tp = latestByArea('pipe', month, provs, 'พาณิชย์จังหวัด');   // ท่อ คสล. พาณิชย์จังหวัด (บาท/ท่อน)
  Object.keys(tp).forEach((a) => Object.values(tp[a].p).forEach((r) => { const s = splitItem('pipe', r.item); add({ group: 'ท่อ คสล.', item: s.label + (s.brand !== 'ไม่ระบุ มอก.' ? ` (${s.brand})` : ''), src: `พาณิชย์ • ${a} • ${thMonth(tp[a].period)}`, price: r.price, unit: r.unit || 'ท่อน' }); }));
  const pd = docsOf('pipe').filter((d) => !AUTO.includes(d.source));
  uniq(pd.map((d) => d.source)).forEach((s) => {
    const d = pd.filter((x) => x.source === s && x.period <= month).sort(by('period')).pop(); if (!d) return;
    pipeData(d).forEach((f) => PIPE_DIA.forEach((x) => { add({ group: 'ท่อ คสล.', item: `ท่อ คสล. ชั้น 2 Ø${x} ม.`, src: `${s} • ${f.name}`, price: f.c2[x], unit: 'ม.' }); add({ group: 'ท่อ คสล.', item: `ท่อ คสล. ชั้น 3 Ø${x} ม.`, src: `${s} • ${f.name}`, price: f.c3[x], unit: 'ม.' }); }));
  });
  // แหล่งวัสดุพร้อมพิกัด (ตรวจแผน › เทียบแหล่งวัสดุ) — ราคาที่แหล่งแต่ละแห่ง • ศาลากลาง/โรงงานยางใช้ราคาด้านบนอยู่แล้ว
  (S.db.MatSources || []).filter((s) => s.active !== false).forEach((s) => {
    let ps = []; try { ps = JSON.parse(s.prices || '[]'); } catch (e) { ps = []; }
    (Array.isArray(ps) ? ps : []).forEach((p) => Number(p.price) > 0 && add({ group: 'แหล่งวัสดุ • ' + s.kind, item: p.item, src: s.name, price: p.price, unit: p.unit || '' }));
  });
  return out;
}
