// ===== ราคาวัสดุ › ยางแอสฟัลต์ › เทียบระยะทาง: ราคา Bulk ของแต่ละบริษัท + ค่าขนส่งจากโรงงานยางถึงหน้างาน → แหล่งไหนถูกสุดต่อชนิดยาง =====
// โรงงานยาง = แหล่งวัสดุประเภท "ยางแอสฟัลต์" (ตาราง mat_sources) ผูกกับชื่อบริษัทในหน้าราคายาง (link) • บริษัทหนึ่งมีได้หลายโรงงาน
// พิกัดหน้างาน / ระยะทาง / ราคาดีเซล / รถ ใช้ร่วมกับ ตรวจแผน › เทียบแหล่งวัสดุ (โครงการเดียวกัน ไม่ต้องกรอกซ้ำ)
import { S, canPrice, cfg } from '../store.js';
import { call } from '../api.js';
import { esc, $, $$, on, num, uniq, by, thDate } from '../util.js';
import { toast, icon, empty, busy, hint } from '../ui.js';
import { materialCatalog, copyAoa } from './prices.js';
import { srcUi as ui, measure, kmOf, transport, TRUCKS, hasLL, gmap, gpin, kmDialog, merge, TH_BOX, saveSrcUi, addTransportRows, forgetKm } from './srccmp.js';
import { parseLatLng, pickOnMap } from '../mappick.js';

const KIND = 'ยางแอสฟัลต์';
const f2 = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fs = (v) => (Number(v) % 1 ? f2(v) : Number(v).toLocaleString('en-US'));   // ราคา Bulk ส่วนใหญ่ลงตัว → ตัด .00 ให้คอลัมน์แคบลง
const km1 =(v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
const r2 = (x) => Math.round(x * 100) / 100;
const isNum = (v) => v !== '' && v !== null && v !== undefined && !isNaN(Number(v));
const plants = () => (S.db.MatSources || []).filter((s) => s.kind === KIND);
/** บริษัทยาง = แหล่งราคาในหน้าราคายาง (ยกเว้นพาณิชย์ กทม. ซึ่งไม่มีโรงงาน) + บริษัทที่ผูกกับโรงงานไว้แล้ว */
const companies = () => uniq((S.db.MatDocs || []).filter((d) => d.kind === 'asphalt' && d.source !== 'พาณิชย์').map((d) => d.source).concat(plants().map((s) => s.link).filter(Boolean))).sort((a, b) => a.localeCompare(b));
/** โรงงานตั้งต้นเมื่อยังไม่เคยกรอก — Asian Asphalt มี 2 โรงงาน (เชียงใหม่ / ลำปาง) บริษัทอื่นมีจุดเดียว */
const DEFAULT_PLANTS = (co) => (/asian|เอเชีย/i.test(co) ? ['โรงงานเชียงใหม่', 'โรงงานลำปาง'] : ['โรงงาน']);
/** ราคากลางกรุงเทพฯ (พาณิชย์) ไม่มีโรงงาน → ใช้จุดเสมือนใจกลางกรุงเทพฯ คิดค่าขนส่ง (ระยะแก้เองได้) • ถ้าบันทึกโรงงานที่ผูกชื่อนี้ไว้เอง จะใช้ของจริงแทน */
const BKK_LINK = 'พาณิชย์ (กรุงเทพฯ)';
const bkkPlant = () => (plants().some((s) => s.link === BKK_LINK) ? [] : [{ source_id: '__bkk_central', kind: KIND, name: BKK_LINK, link: BKK_LINK, lat: 13.7563, lng: 100.5018, active: true, virtual: true }]);
const allPlants = () => plants().concat(bkkPlant());
const plantLabel =(s) => String(s.name || '').replace(new RegExp('^' + String(s.link || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[•\\-–:]?\\s*'), '') || s.name;
let measuring = null, mapFor = null;

export async function asphaltKmView(main, head) {
  const { TR } = await import('../data/transport.js');
  const price = num(ui.price), band = ui.price && !isNaN(price) ? Math.floor(price + 1e-9) : null, inBand = band !== null && !!TR.bands.t6[band];
  const cat = materialCatalog().filter((c) => c.group === 'ยางแอสฟัลต์' && !/บรรจุภัณฑ์/.test(c.src));
  const edit = canPrice(), o = ui.o;
  const order = cfg('MatItems').filter((i) => i.kind === 'asphalt').sort(by('sort')).map((i) => i.name);
  const fuel = (S.db.Fuel || []).filter((r) => /ดีเซล/.test(r.fuel) && !/พรีเมี่ยม|premium/i.test(r.fuel));
  const quick = uniq(fuel.map((r) => r.province)).map((p) => fuel.filter((r) => r.province === p).reduce((m, r) => (!m || r.date > m.date ? r : m), null));

  // โรงงานที่ใช้เทียบได้: เปิดอยู่ + ผูกบริษัท + มีพิกัด • ราคาของโรงงาน = ราคา Bulk ล่าสุดของบริษัท
  const cols = allPlants().filter((s) => s.active !== false && s.link && hasLL(s)).map((s) => {
    const head = `${s.link} • `, p = {};
    cat.filter((c) => c.src.startsWith(head)).forEach((c) => (p[c.item] = c));
    return { s, p, k: kmOf(s.source_id) };
  }).filter((c) => Object.keys(c.p).length).sort((a, b) => (a.k ? a.k.km : 1e9) - (b.k ? b.k.km : 1e9));
  const names = uniq(cols.flatMap((c) => Object.keys(c.p))).sort((a, b) => { const ia = order.indexOf(a), ib = order.indexOf(b); return ia >= 0 && ib >= 0 ? ia - ib : ia >= 0 ? -1 : ib >= 0 ? 1 : a.localeCompare(b, 'th', { numeric: true }); });
  // ราคาที่หน้างาน = ราคา Bulk + ค่าขนส่ง (ตาราง กรมบัญชีกลาง ทางราบลาดยาง) • ยังไม่มีดีเซล/ระยะ → เทียบราคาที่โรงงานอย่างเดียว
  const calc = (c, n) => {
    const e = c.p[n]; if (!e) return null;
    const t = c.k ? transport(TR, inBand ? band : null, c.k.km, e.unit) : { v: null };
    return { e, t: t.v, site: t.v !== null ? r2(e.price + t.v) : null };
  };
  const full = inBand && cols.length && cols.every((c) => c.k);
  const rows = names.map((n) => {
    const cs = cols.map((c) => calc(c, n)), val = (x) => (x ? (full ? x.site : x.e.price) : null);
    const vs = cs.map(val).filter((v) => v !== null), low = vs.length ? Math.min(...vs) : null, bi = cs.findIndex((x) => x && val(x) === low);
    return { n, cs, low, best: bi >= 0 ? cols[bi] : null, bc: bi >= 0 ? cs[bi] : null };
  });
  const unitOf = (n) => { const c = cols.find((x) => x.p[n]); return c ? c.p[n].unit : 'ตัน'; };

  const plantHead = (c) => `<th class="r" style="vertical-align:top;white-space:normal"><b>${esc(c.s.virtual ? 'พาณิชย์' : plantLabel(c.s) === c.s.name ? c.s.name : c.s.link)}</b>${c.s.virtual ? '<br><span class="small">ราคากลาง กรุงเทพฯ</span>' : plantLabel(c.s) !== c.s.name ? `<br><span class="small">${esc(plantLabel(c.s))}</span>` : ''}
    <br>${c.k ? `<button class="chip" style="height:24px;margin-top:4px" data-km="${esc(c.s.source_id)}" title="แตะเพื่อแก้ระยะทาง"><b>${km1(c.k.km)}</b>&nbsp;กม.${c.k.by === 'road' ? '' : c.k.by === 'manual' ? ' (แก้เอง)' : ' ≈'}</button>` : '<span class="faint small">ยังไม่มีระยะ</span>'}
    ${o ? `<br><a class="faint small" href="${esc(gmap(o, c.s))}" target="_blank" rel="noopener">Google Maps</a>` : ''}</th>`;
  const cellOf = (x, r) => {
    if (!x) return '<td class="r faint">—</td>';
    const best = r.low !== null && (full ? x.site : x.e.price) === r.low;
    return `<td class="r num" style="white-space:nowrap;${best ? 'background:var(--accent-soft)' : ''}">${full ? `<b style="${best ? 'color:#0058B0' : ''}">${f2(x.site)}</b><br><span class="faint small">${fs(x.e.price)} + ${f2(x.t)}</span>` : `<b style="${best ? 'color:#0058B0' : ''}">${f2(x.e.price)}</b>${x.t !== null ? `<br><span class="faint small">+ ขนส่ง ${f2(x.t)}</span>` : ''}`}</td>`;
  };
  const bestName = (s) => (s.virtual ? 'พาณิชย์ กทม.' : s.name);
  const table = `<section class="card flush scroll-x"><div class="row wrap" style="padding:14px 18px 6px;gap:8px"><span class="grow"><b>${full ? 'ราคาที่หน้างาน (บาท/ตัน)' : 'ราคาที่โรงงาน (บาท/ตัน)'}</b><br><span class="faint small">${full ? 'ราคา Bulk + ค่าขนส่ง (ตัวเลขเล็ก = ราคา Bulk + ค่าขนส่ง) • พาณิชย์ = ราคากลางกรุงเทพฯ ขนส่งจากใจกลางกรุงเทพฯ • ' :'ยังไม่ครบ (ใส่ดีเซล / ระยะทาง) จึงเทียบเฉพาะราคาที่โรงงาน • '}<b style="color:#0058B0">สีน้ำเงิน</b> = ถูกสุดของชนิดยางนั้น • ไม่รวม VAT</span></span>
      <button class="chip" id="ak-copy">${icon('copy', 13)}คัดลอกตาราง</button>
      ${full ? `<button class="btn sm pri" id="ak-all" title="เพิ่มทุกชนิดยาง (ใช้โรงงานที่ถูกสุด) เป็นรายการในหน้า ตรวจแผน › ค่าขนส่ง">${icon('plus', 14)}ส่งทุกรายการไปหน้า ค่าขนส่ง</button>` : ''}</div>
    <table class="tbl ak-tbl"><thead><tr><th style="padding-left:18px">ชนิดยาง</th>${cols.map(plantHead).join('')}<th>ถูกสุด</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td style="padding-left:18px;white-space:nowrap"><b>${esc(r.n)}</b><br><span class="faint small">บาท/${esc(unitOf(r.n))}</span></td>${r.cs.map((x) => cellOf(x, r)).join('')}
      <td style="min-width:120px">${r.best ? `<b>${esc(bestName(r.best.s))}</b>${full && r.bc && r.best.k ? `<br><button class="chip" style="height:26px;margin-top:4px" data-use="${esc(r.n)}" title="เพิ่ม ${esc(r.n)} จาก ${esc(r.best.s.name)} ในหน้า ค่าขนส่ง">${icon('plus', 13)}ใช้ในค่าขนส่ง</button>` : ''}` : '—'}</td></tr>`).join('')}</tbody></table></section>`;

  const total = plants().length, withLL = plants().filter(hasLL).length;
  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ซื้อยางแอสฟัลต์ที่ไหนคุ้มที่สุด</h1><span class="muted small">ปักหมุดหน้างาน แล้วดูว่ายางแต่ละชนิดซื้อจากโรงงานไหนถูกที่สุดเมื่อรวมค่าขนส่ง</span>
      ${hint(['ระยะทางวัดตามถนนจริงจากแผนที่ แก้ตัวเลขเองได้', 'ค่าขนส่งคิดตามตารางกรมบัญชีกลาง (ทางราบลาดยาง)', 'ราคายางใช้ราคา Bulk เดือนล่าสุดจากหน้าตารางราคา'])}</div></div>
  <section class="card col" style="gap:12px">
    <div class="row wrap" style="gap:12px;align-items:flex-end">
      <label class="f" style="flex:1 1 280px">พิกัดหน้างาน<input class="inp" id="ak-o" value="${esc(o ? `${o.lat}, ${o.lng}` : '')}" placeholder="วางพิกัด เช่น 18.1446, 100.1403 หรือลิงก์ Google Maps"></label>
      <label class="f" style="flex:1 1 200px">ชื่อโครงการ / จุด (ไม่บังคับ)<input class="inp" id="ak-lb" value="${esc(ui.label || '')}" placeholder="เช่น ทล.101 กม.300+000"></label>
      <button class="btn" id="ak-map">${icon('pin', 16)}ปักหมุดบนแผนที่</button>
      ${o ? `<a class="btn" href="${esc(gpin(o))}" target="_blank" rel="noopener">${icon('ext', 16)}ดูจุดนี้</a><button class="btn" id="ak-re" title="คำนวณระยะถนนใหม่ทุกโรงงาน (ระยะที่แก้เองยังอยู่)">คำนวณระยะใหม่</button>` : ''}
    </div>
    <div id="ak-mapbox" class="col" style="gap:8px"></div>
    <div class="row wrap" style="gap:12px;align-items:flex-end">
      <label class="f" style="flex:0 1 190px">ราคาดีเซล (บาท/ลิตร)<input class="inp num" id="ak-fuel" value="${esc(ui.price || '')}" inputmode="decimal" placeholder="เช่น 32.94"></label>
      <div class="f" style="flex:0 0 auto"><span>รถขนส่ง</span><div class="seg-ctl" id="ak-truck">${TRUCKS.map(([k, l]) => `<button data-v="${k}" class="${k === ui.truck ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    </div>
    ${quick.length ? `<div class="row wrap" style="gap:6px"><span class="muted small">ราคาดีเซลล่าสุด:</span>${quick.map((r) => `<button class="chip" data-fp="${Number(r.price).toFixed(2)}" title="${esc(r.fuel + ' • ' + thDate(r.date))}">${esc(r.province)} <b>${Number(r.price).toFixed(2)}</b></button>`).join('')}</div>` : ''}
    ${band !== null && !inBand ? `<div class="note">ราคาน้ำมัน ${esc(ui.price)} บาท/ลิตร อยู่นอกตารางค่าขนส่ง</div>` : ''}
  </section>
  ${!cols.length ? empty(withLL ? 'โรงงานที่มีพิกัดยังไม่มีราคายาง — ตรวจว่าชื่อบริษัทตรงกับแหล่งราคาในหน้า ตารางราคา' : 'ยังไม่มีพิกัดโรงงานยาง — กรอกที่ "พิกัดโรงงานยาง" ด้านล่าง')
    : !o ? empty('ใส่พิกัดหน้างาน (วางพิกัด / ลิงก์ Google Maps หรือปักหมุดบนแผนที่) เพื่อคำนวณระยะทางไปทุกโรงงานยาง')
    : `${!inBand ? '<div class="note">กรอกราคาดีเซล (หรือแตะราคาล่าสุดด้านบน) เพื่อคำนวณค่าขนส่งและราคาที่หน้างาน</div>' : ''}${table}
      <span class="faint small">ค่าขนส่งตามตารางกรมบัญชีกลาง (${esc((TRUCKS.find((t) => t[0] === ui.truck) || [])[1])} • ทางราบลาดยาง • ระยะปัดเป็นกิโลเมตร) — เส้นทางมีเนิน/เขา กด "ใช้ในค่าขนส่ง" แล้วแยกระยะในหน้า ค่าขนส่ง • ไม่รวมค่าขนขึ้นลง</span>`}
  ${plantEditor(edit, total, withLL)}`;

  const redraw = () => { saveSrcUi(); asphaltKmView(main, head); };
  const setO = (p) => { ui.o = p; redraw(); };
  $('#ak-o').onchange = () => { const v = $('#ak-o').value.trim(); if (!v) return setO(null); const p = parseLatLng(v); if (!p) return toast('อ่านพิกัดไม่ได้ — วาง "ละติจูด, ลองจิจูด" หรือลิงก์ Google Maps แบบเต็ม (ลิงก์ย่อ maps.app.goo.gl อ่านพิกัดไม่ได้)', 'err'); if (!TH_BOX(p.lat, p.lng)) return toast('พิกัดอยู่นอกประเทศไทย — ตรวจตัวเลขอีกครั้ง', 'err'); setO(p); };
  $('#ak-lb').onchange = () => { ui.label = $('#ak-lb').value.trim(); saveSrcUi(); };
  $('#ak-map').onclick = () => {
    const box = $('#ak-mapbox'); if (box.childElementCount) { box.innerHTML = ''; return; }
    let pick = o;
    pickOnMap(box, o, (p) => (pick = p)).then(() => { const b = document.createElement('div'); b.className = 'row'; b.style.gap = '8px'; b.innerHTML = '<button class="btn pri sm" id="ak-use">ใช้จุดนี้เป็นหน้างาน</button><button class="btn sm" id="ak-cancel">ปิดแผนที่</button>'; box.appendChild(b); $('#ak-use').onclick = () => (pick ? setO(pick) : toast('แตะบนแผนที่เพื่อปักหมุดก่อน', 'err')); $('#ak-cancel').onclick = () => (box.innerHTML = ''); }).catch((e) => toast(e.message, 'err'));
  };
  if ($('#ak-re')) $('#ak-re').onclick = async (e) => { busy(e.currentTarget); await measure(true, bkkPlant()); redraw(); };
  $('#ak-fuel').onchange = (e) => { ui.price = e.target.value.trim(); redraw(); };
  on(main, '[data-fp]', 'click', (e, b) => { ui.price = b.dataset.fp; redraw(); });
  on(main, '#ak-truck button', 'click', (e, b) => { ui.truck = b.dataset.v; redraw(); });
  on(main, '[data-km]', 'click', (e, b) => kmDialog(allPlants().find((s) => s.source_id === b.dataset.km), redraw));
  const send = (list) => {
    addTransportRows(list.map((r) => ({ e: { key: 'ยางแอสฟัลต์|' + r.n, src: r.bc.e.src, unit: r.bc.e.unit }, km: r.best.k.km, place: r.best.s.name })));
    toast(`เพิ่ม ${list.length} รายการในหน้า ค่าขนส่ง แล้ว${ui.label ? ' • ' + ui.label : ''}`);
    location.hash = '#/check/transport';
  };
  on(main, '[data-use]', 'click', (e, b) => { const r = rows.find((x) => x.n === b.dataset.use); if (r && r.best) send([r]); });
  if ($('#ak-all')) $('#ak-all').onclick = () => { const list = rows.filter((r) => r.best && r.bc && r.best.k); if (list.length) send(list); };
  if ($('#ak-copy')) $('#ak-copy').onclick = () => copyAoa([['ชนิดยาง', 'หน่วย'].concat(cols.map((c) => `${c.s.name} (${c.k ? km1(c.k.km) + ' กม.' : 'ไม่มีระยะ'})`), ['ถูกสุด'])]
    .concat(rows.map((r) => [r.n, 'บาท/' + unitOf(r.n)].concat(r.cs.map((x) => (x ? (full ? x.site : x.e.price) : '')), [r.best ? r.best.s.name : '']))), 'ตาราง');
  bindEditor(main, redraw);

  // คำนวณระยะที่ยังขาด (ครั้งเดียวต่อหน้างาน) แล้ววาดใหม่
  if (o && !measuring && allPlants().some((s) => hasLL(s) && !kmOf(s.source_id))) {
    const tag = document.createElement('div'); tag.className = 'note grey'; tag.innerHTML = '<span class="spin"></span> กำลังคำนวณระยะทางถนนไปทุกโรงงานยาง…';
    $('.page-head', main).after(tag);
    measuring = measure(false, bkkPlant()).finally(() => (measuring = null));
    if (await measuring) redraw(); else tag.remove();
  }
}

/* ---------- พิกัดโรงงานยาง (ผู้มีสิทธิ์แก้ราคากรอกเอง) ---------- */
function editorRows() {
  return companies().flatMap((co) => {
    const have = plants().filter((s) => s.link === co);
    return (have.length ? have.map((s) => ({ co, s, label: plantLabel(s), ll: hasLL(s) || isNum(s.lat) ? `${s.lat}, ${s.lng}` : '' })) : DEFAULT_PLANTS(co).map((label) => ({ co, s: null, label, ll: '' })));
  });
}
let draft = null;   // แถวที่กำลังแก้ (เก็บไว้ระหว่างวาดหน้าใหม่ เช่น ตอนเพิ่มโรงงาน)
function plantEditor(edit, total, withLL) {
  const list = draft || editorRows();
  const open = !withLL || !!draft;
  return `<details class="card" id="ak-ed" ${open ? 'open' : ''}><summary><b>พิกัดโรงงานยาง</b> <span class="faint small">${total} โรงงาน • ${withLL} มีพิกัด</span></summary>
    <div class="col" style="gap:10px;margin-top:10px">
      <span class="faint small">วางพิกัดจาก Google Maps (คลิกขวาที่โรงงาน › คัดลอกพิกัด) หรือกด ${icon('pin', 12)} เพื่อปักหมุด • ราคาของโรงงาน = ราคา Bulk ของบริษัทนั้นในหน้า ตารางราคา • ชื่อบริษัทต้องตรงกับแหล่งราคา</span>
      ${list.length ? `<div class="scroll-x"><table class="tbl"><thead><tr><th>บริษัท</th><th>โรงงาน</th><th>พิกัด</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>
        ${list.map((r, i) => `<tr data-pr="${i}"><td style="white-space:nowrap"><b>${esc(r.co)}</b></td>
          <td>${edit ? `<input class="inp" data-f="label" value="${esc(r.label)}" style="min-width:160px;height:36px">` : esc(r.label)}</td>
          <td>${edit ? `<div class="row" style="gap:6px"><input class="inp" data-f="ll" value="${esc(r.ll)}" placeholder="18.2888, 99.4908" style="min-width:200px;height:36px"><button class="icon-btn sm" data-pin="${i}" title="ปักหมุดบนแผนที่" aria-label="ปักหมุด">${icon('pin', 15)}</button></div>` : r.s && hasLL(r.s) ? `<a class="tag green" href="${esc(gpin(r.s))}" target="_blank" rel="noopener">${esc(r.ll)}</a>` : '<span class="tag">ไม่มีพิกัด</span>'}</td>
          ${edit ? `<td style="white-space:nowrap"><button class="chip" data-addp="${esc(r.co)}" title="เพิ่มโรงงานอีกแห่งของบริษัทนี้">${icon('plus', 12)}โรงงาน</button>${r.s ? ` <button class="icon-btn sm" data-delp="${esc(r.s.source_id)}" title="ลบโรงงานนี้" aria-label="ลบ">${icon('trash', 14)}</button>` : ''}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>` : '<span class="faint small">ยังไม่มีบริษัทยาง — เพิ่มใบสืบราคาในหน้า ตารางราคา ก่อน</span>'}
      <div id="ak-pinbox" class="col" style="gap:8px"></div>
      ${edit && list.length ? `<div class="row" style="gap:8px"><span class="err grow" id="ak-err"></span>${draft ? '<button class="btn" id="ak-undo">ยกเลิก</button>' : ''}<button class="btn pri" id="ak-save">บันทึกพิกัดโรงงาน</button></div>` : ''}
    </div></details>`;
}
function bindEditor(main, redraw) {
  const rowsNow = () => { const list = draft || editorRows(); $$('#ak-ed [data-pr]', main).forEach((tr) => { const r = list[Number(tr.dataset.pr)]; $$('[data-f]', tr).forEach((el) => (r[el.dataset.f] = el.value.trim())); }); return list; };
  on(main, '[data-addp]', 'click', (e, b) => { const list = rowsNow().map((r) => ({ ...r })), i = list.map((r) => r.co).lastIndexOf(b.dataset.addp); list.splice(i + 1, 0, { co: b.dataset.addp, s: null, label: 'โรงงาน' + (list.filter((r) => r.co === b.dataset.addp).length + 1), ll: '' }); draft = list; redraw(); });
  on(main, '[data-pin]', 'click', (e, b) => {
    const i = Number(b.dataset.pin), box = $('#ak-pinbox', main), inp = $(`#ak-ed [data-pr="${i}"] [data-f="ll"]`, main);
    if (mapFor === i && box.childElementCount) { box.innerHTML = ''; mapFor = null; return; }
    box.innerHTML = ''; mapFor = i;
    const list = draft || editorRows();
    box.insertAdjacentHTML('beforeend', `<span class="small">ปักหมุด: <b>${esc(list[i].co)} • ${esc(inp ? $(`#ak-ed [data-pr="${i}"] [data-f="label"]`, main).value : '')}</b> — แตะบนแผนที่ แล้วกด "บันทึกพิกัดโรงงาน"</span>`);
    pickOnMap(box, parseLatLng(inp.value), (p) => (inp.value = `${p.lat}, ${p.lng}`)).catch((x) => toast(x.message, 'err'));
  });
  on(main, '[data-delp]', 'click', async (e, b) => {
    const s = plants().find((x) => x.source_id === b.dataset.delp); if (!s || !confirm(`ลบ "${s.name}" ออกจากบัญชีโรงงานยาง?`)) return;
    busy(b);
    try { await call('deleteMatSource', { source_id: s.source_id }); S.db.MatSources = (S.db.MatSources || []).filter((x) => x.source_id !== s.source_id); draft = null; toast('ลบแล้ว'); redraw(); }
    catch (x) { toast(x.message, 'err'); busy(b, false); }
  });
  if ($('#ak-undo', main)) $('#ak-undo', main).onclick = () => { draft = null; redraw(); };
  const save = $('#ak-save', main);
  if (save) save.onclick = async () => {
    const err = (m) => ($('#ak-err', main).textContent = m), list = rowsNow(), out = [];
    for (const r of list) {
      const ll = r.ll ? parseLatLng(r.ll) : null;
      if (r.ll && !ll) return err(`${r.co} ${r.label}: อ่านพิกัดไม่ได้ — ใช้รูปแบบ "18.2888, 99.4908"`);
      if (ll && !TH_BOX(ll.lat, ll.lng)) return err(`${r.co} ${r.label}: พิกัดอยู่นอกประเทศไทย`);
      if (!r.s && !ll) continue;   // แถวตั้งต้นที่ยังไม่กรอก = ข้าม
      const name = `${r.co} • ${r.label || 'โรงงาน'}`;
      if (r.s && r.s.name === name && String(r.s.lat) === String(ll ? ll.lat : '') && String(r.s.lng) === String(ll ? ll.lng : '')) continue;   // ไม่เปลี่ยน
      out.push({ ...(r.s ? { source_id: r.s.source_id } : {}), kind: KIND, name, link: r.co, lat: ll ? ll.lat : '', lng: ll ? ll.lng : '', active: true, province: r.s ? r.s.province || '' : (/(เชียงใหม่|ลำปาง)/.exec(r.label) || [])[1] || '' });
    }
    const names = out.map((x) => x.name), dup = names.find((n, i) => names.indexOf(n) !== i);
    if (dup) return err(`ชื่อโรงงาน "${dup}" ซ้ำกัน`);
    if (!out.length) { draft = null; return toast('ไม่มีอะไรเปลี่ยน'); }
    busy(save);
    try {
      const r = await call('saveMatSources', { sources: out, replace_prices: false });
      out.forEach((x) => x.source_id && forgetKm(x.source_id));
      merge(r.sources, r.items); draft = null;
      toast(`บันทึกพิกัดโรงงานยางแล้ว ${out.length} แห่ง`); redraw();
    } catch (x) { err(/mat_sources|does not exist/.test(x.message) ? x.message + ' — ระบบยังไม่ได้เปิดใช้ส่วนแหล่งวัสดุ แจ้งผู้ดูแลระบบ' : x.message); busy(save, false); }
  };
}
