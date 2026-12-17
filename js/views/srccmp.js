// ===== ตรวจแผน › เทียบแหล่งวัสดุ: ระยะทางจากกึ่งกลางโครงการถึงทุกแหล่ง → ราคาที่หน้างาน = ราคาที่แหล่ง + ค่าขนส่ง =====
// ระยะทางถนนจาก OSRM (แผนที่ OpenStreetMap, ฟรี ไม่ต้องใช้คีย์) • ทุกแถวมีลิงก์เปิดเส้นทางใน Google Maps เพื่อตรวจ และแก้ระยะเองได้
import { S, canPrice } from '../store.js';
import { call } from '../api.js';
import { esc, $, $$, on, num, iso, today, thDate, uniq, loadXLSX } from '../util.js';
import { toast, icon, empty, modal, modalHead, closeModal, busy, hint } from '../ui.js';
import { materialCatalog, srcItems } from './prices.js';
import { parseLatLng, pickOnMap } from '../mappick.js';

export const KINDS = ['หิน', 'ทราย', 'ดิน/ลูกรัง', 'ท่อ คสล.', 'ยางแอสฟัลต์', 'ศาลากลาง', 'อื่นๆ'];
export const KIND_LABEL = { 'หิน': 'โรงโม่หิน', 'ทราย': 'ท่าทราย', 'ดิน/ลูกรัง': 'บ่อดิน / ลูกรัง', 'ท่อ คสล.': 'โรงหล่อท่อ', 'ยางแอสฟัลต์': 'โรงงานยางแอสฟัลต์', 'ศาลากลาง': 'ศาลากลางจังหวัด', 'อื่นๆ': 'อื่นๆ' };
/** ศาลากลาง = ราคาพาณิชย์จังหวัด (คอนกรีต / ปูน / เหล็กเส้น) ของจังหวัดนั้น • โรงงานยาง = ราคาของบริษัทในหน้าราคายาง (Bulk) */
const LINKED = { 'ศาลากลาง': ['คอนกรีตผสมเสร็จ', 'ปูนซีเมนต์', 'เหล็กเส้น', 'ท่อ คสล.'], 'ยางแอสฟัลต์': ['ยางแอสฟัลต์'] };
const TRUCKS = [['t6', '6 ล้อ'], ['t10', '10 ล้อ'], ['t10p', '10 ล้อพ่วง']];
const OSRM = 'https://router.project-osrm.org/table/v1/driving/';
const TH_BOX = (lat, lng) => lat >= 5.5 && lat <= 20.6 && lng >= 97.3 && lng <= 105.7;   // กรอบประเทศไทยโดยประมาณ — กันพิกัดพิมพ์ผิด

const ui = S.ui.src || (S.ui.src = load('src-cmp', { o: null, label: '', item: '', truck: 't10', all: false, w: '', kind: '', q: '' }));
const f2 = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const km1 = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
const r2 = (x) => Math.round(x * 100) / 100;
function load(k, def) { try { return Object.assign({}, def, JSON.parse(localStorage.getItem(k) || 'null') || {}); } catch (e) { return { ...def }; } }
const save = () => { try { localStorage.setItem('src-cmp', JSON.stringify({ ...ui, q: '' })); } catch (e) {} };
const sources = () => S.db.MatSources || [];
const hasLL = (s) => num(s.lat) && num(s.lng) && TH_BOX(Number(s.lat), Number(s.lng));
const okey = (o) => o ? `${o.lat},${o.lng}` : '';
const gmap = (o, s) => `https://www.google.com/maps/dir/?api=1&origin=${o.lat},${o.lng}&destination=${Number(s.lat)},${Number(s.lng)}&travelmode=driving`;
const gpin = (s) => `https://www.google.com/maps/search/?api=1&query=${Number(s.lat)},${Number(s.lng)}`;

/* ---------- ระยะทาง: เก็บในเครื่องต่อจุดกึ่งกลาง { [lat,lng]: { [source_id]: { km, by: road|line|manual } } } ---------- */
const KM_KEY = 'src-km';
let KM = load(KM_KEY, {});
const kmOf = (sid) => (KM[okey(ui.o)] || {})[sid] || null;
function putKm(sid, v) {
  const k = okey(ui.o); if (!k) return;
  KM[k] = KM[k] || {}; if (v) KM[k][sid] = v; else delete KM[k][sid];
  const keys = Object.keys(KM); if (keys.length > 12) keys.slice(0, keys.length - 12).forEach((x) => delete KM[x]);   // เก็บแค่ 12 โครงการล่าสุด
  try { localStorage.setItem(KM_KEY, JSON.stringify(KM)); } catch (e) {}
}
const line = (a, b) => { const R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad, x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
/** ระยะทางถนนจากจุดกึ่งกลางไปทุกแหล่งที่ยังไม่มีระยะ — OSRM ตารางเดียว (ต้นทาง 1 จุด → ปลายทางหลายจุด) • เรียกไม่ได้ใช้เส้นตรง × 1.3 แทน (มีป้าย "≈") */
async function measure(force, extra = []) {   // extra = จุดเสมือนที่ไม่อยู่ในบัญชีแหล่ง (เช่น ราคากลางกรุงเทพฯ ในหน้าเทียบระยะทางยาง)
  const o = ui.o; if (!o) return 0;
  const list = sources().concat(extra).filter(hasLL).filter((s) => force ? (kmOf(s.source_id) || {}).by !== 'manual' : !kmOf(s.source_id));
  if (!list.length) return 0;
  let ok = 0;
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    const coords = [o].concat(part.map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) }))).map((p) => `${p.lng},${p.lat}`).join(';');
    let d = null;
    try {
      const r = await fetch(`${OSRM}${coords}?sources=0&annotations=distance`).then((x) => x.json());
      if (r.code === 'Ok') d = r.distances[0];
    } catch (e) { d = null; }
    part.forEach((s, j) => {
      const m = d && d[j + 1];
      if (num(m)) { putKm(s.source_id, { km: Math.round(m / 100) / 10, by: 'road' }); ok++; }
      else putKm(s.source_id, { km: Math.round(line(o, { lat: Number(s.lat), lng: Number(s.lng) }) * 1.3 * 10) / 10, by: 'line' });
    });
  }
  if (!ok) toast('คำนวณระยะทางถนนไม่ได้ — ใช้ระยะเส้นตรง × 1.3 ชั่วคราว (ตรวจอินเทอร์เน็ต แล้วกด "คำนวณระยะใหม่")', 'err');
  return list.length;
}

/* ---------- ราคาของแต่ละแหล่ง ---------- */
const ownPrices = (s) => { try { const a = JSON.parse(s.prices || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
/** [{ key, group, item, src, price, unit }] — key/group/src ตรงกับ materialCatalog() เพื่อส่งต่อไปหน้า ค่าขนส่ง ได้ */
function entriesOf(s, cat) {
  const groups = LINKED[s.kind];
  if (groups) {
    const link = String(s.link || '').trim(); if (!link) return [];
    const head = s.kind === 'ศาลากลาง' ? `พาณิชย์ • ${link} • ` : `${link} • `;
    return cat.filter((c) => groups.includes(c.group) && c.src.startsWith(head) && !/บรรจุภัณฑ์/.test(c.src))
      .map((c) => ({ key: c.group + '|' + c.item, group: c.group, item: c.item, src: c.src, price: c.price, unit: c.unit, note: c.src.slice(head.length) }));
  }
  const g = 'แหล่งวัสดุ • ' + s.kind;
  return ownPrices(s).filter((p) => num(p.price) && Number(p.price) > 0).map((p) => ({ key: g + '|' + p.item, group: g, item: p.item, src: s.name, price: Number(p.price), unit: p.unit || '' }));
}
/** หน่วยราคา → คอลัมน์ตารางค่าขนส่ง (0 = บาท/ตัน, 1 = บาท/ลบ.ม.) × ตัวคูณ • ปูนถุง 50 กก. • ท่อ = ตัน/ม. ที่ผู้ใช้กรอก */
function perUnit(u) {
  if (/ลบ/.test(u)) return { j: 1, k: 1 };
  if (/ตัน/.test(u)) return { j: 0, k: 1 };
  if (/ถุง/.test(u)) return { j: 0, k: 0.05, how: 'ปูนถุงละ 50 กก.' };
  if (/^ม\.?$|เมตร/.test(String(u).trim())) return num(ui.w) && Number(ui.w) > 0 ? { j: 0, k: Number(ui.w), how: `ท่อหนัก ${ui.w} ตัน/ม.` } : { pipe: true };
  return null;
}
function transport(TR, band, km, u) {
  const pu = perUnit(u), b = band !== null && TR.bands[ui.truck] && TR.bands[ui.truck][band];
  if (!pu || pu.pipe || !b || !km) return { v: null, pipe: pu && pu.pipe };
  const d = Math.max(1, Math.round(km)), base = d <= 200 ? b.r[d - 1][pu.j] : b.r[199][pu.j] + (d - 200) * b.x[pu.j];
  return { v: r2(base * pu.k), d, how: pu.how };
}

/* ---------- หน้า ---------- */
export async function sourceView(main, tabsHtml) {
  const { TR } = await import('../data/transport.js');
  if (!ui.price && S.ui.check && S.ui.check.tr && S.ui.check.tr.price) ui.price = S.ui.check.tr.price;
  const price = num(ui.price), band = ui.price && !isNaN(price) ? Math.floor(price + 1e-9) : null;
  const inBand = band !== null && TR.bands.t6[band];
  const cat = materialCatalog(), all = sources(), edit = canPrice();
  const act = all.filter((s) => ui.all || s.active !== false);
  const withE = act.map((s) => ({ s, es: entriesOf(s, cat) }));
  const items = new Map(); withE.forEach(({ s, es }) => es.forEach((e) => { if (!items.has(e.key)) items.set(e.key, { ...e, kinds: new Set() }); items.get(e.key).kinds.add(s.kind); }));
  if (ui.item && !items.has(ui.item)) ui.item = '';
  const cur = ui.item && items.get(ui.item);
  const o = ui.o;
  const fuel = (S.db.Fuel || []).filter((r) => /ดีเซล/.test(r.fuel) && !/พรีเมี่ยม|premium/i.test(r.fuel));
  const quick = uniq(fuel.map((r) => r.province)).map((p) => fuel.filter((r) => r.province === p).reduce((m, r) => (!m || r.date > m.date ? r : m), null));

  // แถวผลลัพธ์: เลือกวัสดุ → แหล่งที่มีราคา (เรียงราคาที่หน้างาน) • ไม่เลือก → ทุกแหล่ง (เรียงระยะทาง)
  let rows = withE.filter(({ s, es }) => hasLL(s) && (!cur || es.some((e) => e.key === ui.item))).map(({ s, es }) => {
    const e = cur ? es.find((x) => x.key === ui.item) : null, k = kmOf(s.source_id), t = e && k ? transport(TR, inBand ? band : null, k.km, e.unit) : { v: null };
    return { s, e, k, t, site: e && t.v !== null ? r2(e.price + t.v) : null };
  });
  const far = (r) => (r.k ? r.k.km : 1e9);
  rows.sort((a, b) => cur ? ((a.site ?? 1e12) - (b.site ?? 1e12) || (a.e ? a.e.price : 0) - (b.e ? b.e.price : 0) || far(a) - far(b)) : far(a) - far(b));
  const noLL = act.filter((s) => !hasLL(s) && (!cur || entriesOf(s, cat).some((e) => e.key === ui.item)));
  const priced = rows.filter((r) => r.site !== null), best = priced[0], near = rows.filter((r) => r.k).slice().sort((a, b) => far(a) - far(b))[0];
  const unitTxt = cur ? cur.unit : '';

  const opts = uniq(KINDS.concat(Object.values(LINKED).flat())).map((g) => { const its = [...items.values()].filter((x) => x.group === 'แหล่งวัสดุ • ' + g || x.group === g); return its.length ? `<optgroup label="${esc(KIND_LABEL[g] || g)}">${its.sort((a, b) => { const o = KINDS.includes(g) ? srcItems(g).map((i) => i.name) : [], ia = o.indexOf(a.item), ib = o.indexOf(b.item); return ia >= 0 && ib >= 0 ? ia - ib : a.item.localeCompare(b.item, 'th', { numeric: true }); }).map((x) => `<option value="${esc(x.key)}" ${x.key === ui.item ? 'selected' : ''}>${esc(x.item)}</option>`).join('')}</optgroup>` : ''; }).join('');
  const kmCell = (r) => r.k ? `<button class="sc-km" data-km="${esc(r.s.source_id)}" title="แตะเพื่อแก้ระยะทาง"><span class="v"><b>${km1(r.k.km)}</b> กม.</span><span>${r.k.by === 'road' ? 'ระยะถนน' : r.k.by === 'manual' ? 'แก้เอง' : '≈ ประมาณ'}</span></button>` : '<span class="faint small">—</span>';
  const row = (r, i) => `<article class="sc-row ${cur && best && r === best ? 'best' : ''}">
    <span class="sc-no">${i + 1}</span>
    <div class="sc-name"><b>${esc(r.s.name)}</b>${r.s.active === false ? ' <span class="tag">ปิด/ไม่ผลิต</span>' : ''}
      <span class="faint small">${esc([KIND_LABEL[r.s.kind] || r.s.kind, r.s.area, r.s.location].filter(Boolean).join(' • '))}</span>
      ${r.e && r.e.note ? `<span class="faint small">ราคา ${esc(r.e.note)}</span>` : ''}${r.s.note ? `<span class="small ${/ปิด|ไม่ผลิต|ไม่มี|ไม่ให้|รอ|เลิก/.test(r.s.note) ? '' : 'faint'}" style="${/ปิด|ไม่ผลิต|ไม่มี|ไม่ให้|รอ|เลิก/.test(r.s.note) ? 'color:#B25000' : ''}">${esc(r.s.note)}</span>` : ''}</div>
    <div class="sc-f sc-d"><span>ระยะทาง</span>${kmCell(r)}</div>
    ${cur ? `<div class="sc-f sc-p"><span>ราคาที่แหล่ง</span><b class="num">${f2(r.e.price)}</b></div>
    <div class="sc-f sc-c"><span>ค่าขนส่ง</span><b class="num">${r.t.v !== null ? f2(r.t.v) : r.t.pipe ? '<span class="faint small">กรอกน้ำหนักท่อ</span>' : '—'}</b></div>
    <div class="sc-site"><span>ที่หน้างาน</span><b>${r.site !== null ? f2(r.site) : '—'}</b><small>บาท/${esc(unitTxt)}</small></div>` : ''}
    <div class="sc-act">${o ? `<a class="chip" href="${esc(gmap(o, r.s))}" target="_blank" rel="noopener" title="เปิดเส้นทางใน Google Maps">${icon('ext', 13)}Google Maps</a>` : ''}
      ${cur && r.e && /ลบ|ตัน/.test(r.e.unit) ? `<button class="chip" data-use="${esc(r.s.source_id)}" title="เพิ่มเป็นรายการในหน้า ค่าขนส่ง (ราคาวัสดุที่หน้างาน)">${icon('plus', 13)}ใช้ในค่าขนส่ง</button>` : ''}
      ${edit ? `<button class="chip" data-ed="${esc(r.s.source_id)}">แก้ไข</button>` : ''}</div>
  </article>`;
  const saving = best && near && best !== near && near.site !== null ? r2(near.site - best.site) : 0;

  main.innerHTML = `${tabsHtml}
  <div class="page-head"><div class="t"><h1>เทียบแหล่งวัสดุ</h1><span class="muted small">ใส่จุดกึ่งกลางโครงการ แล้วดูว่าแหล่งวัสดุไหนถูกที่สุดเมื่อส่งถึงหน้างาน</span>
      ${hint(['ราคาที่หน้างาน = ราคาที่แหล่ง + ค่าขนส่ง (คิดแบบทางราบลาดยาง)', 'ระยะทางวัดตามถนนจริงจากแผนที่ กด Google Maps เพื่อตรวจเส้นทาง', 'แตะตัวเลขระยะทางเพื่อแก้เองได้'])}</div></div>
  <section class="card col" style="gap:12px">
    <div class="row wrap" style="gap:12px;align-items:flex-end">
      <label class="f" style="flex:1 1 280px">พิกัดกึ่งกลางโครงการ<input class="inp" id="sc-o" value="${esc(o ? `${o.lat}, ${o.lng}` : '')}" placeholder="วางพิกัด เช่น 18.1446, 100.1403 หรือลิงก์ Google Maps"></label>
      <label class="f" style="flex:1 1 200px">ชื่อโครงการ / จุด (ไม่บังคับ)<input class="inp" id="sc-lb" value="${esc(ui.label || '')}" placeholder="เช่น ทล.101 กม.300+000"></label>
      <button class="btn" id="sc-map">${icon('pin', 16)}เลือกบนแผนที่</button>
      ${o ? `<a class="btn" href="${esc(gpin(o))}" target="_blank" rel="noopener">${icon('ext', 16)}ดูจุดนี้</a><button class="btn" id="sc-re" title="คำนวณระยะถนนใหม่ทุกแหล่ง (ระยะที่แก้เองยังอยู่)">คำนวณระยะใหม่</button>` : ''}
    </div>
    <div id="sc-mapbox" class="col" style="gap:8px"></div>
    <div class="row wrap" style="gap:12px;align-items:flex-end">
      <label class="f" style="flex:2 1 260px">วัสดุที่จะเทียบ<select class="inp" id="sc-item"><option value="">— ไม่เลือก: แสดงทุกแหล่ง เรียงตามระยะทาง —</option>${opts}</select></label>
      <label class="f" style="flex:0 1 170px">ราคาดีเซล (บาท/ลิตร)<input class="inp num" id="sc-fuel" value="${esc(ui.price || '')}" inputmode="decimal" placeholder="เช่น 32.94"></label>
      <div class="f" style="flex:0 0 auto"><span>รถขนส่ง</span><div class="seg-ctl" id="sc-truck">${TRUCKS.map(([k, l]) => `<button data-v="${k}" class="${k === ui.truck ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${cur && /^ม\.?$/.test(cur.unit.trim()) ? `<label class="f" style="flex:0 1 160px">น้ำหนักท่อ (ตัน/ม.)<input class="inp num" id="sc-w" value="${esc(ui.w || '')}" inputmode="decimal" placeholder="เช่น 0.25"></label>` : ''}
    </div>
    ${quick.length ? `<div class="row wrap" style="gap:6px"><span class="muted small">ราคาดีเซลล่าสุด:</span>${quick.map((r) => `<button class="chip" data-fp="${Number(r.price).toFixed(2)}" title="${esc(r.fuel + ' • ' + thDate(r.date))}">${esc(r.province)} <b>${Number(r.price).toFixed(2)}</b></button>`).join('')}</div>` : ''}
    ${band !== null && !inBand ? `<div class="note">ราคาน้ำมัน ${esc(ui.price)} บาท/ลิตร อยู่นอกตารางค่าขนส่ง</div>` : ''}
    <label class="row small" style="gap:6px;cursor:pointer"><input type="checkbox" id="sc-all" ${ui.all ? 'checked' : ''}> รวมแหล่งที่ปิดกิจการ / ไม่ผลิตแล้ว</label>
  </section>
  ${!all.length ? empty(edit ? 'ยังไม่มีแหล่งวัสดุ — กด "นำเข้าจาก Excel" ด้านล่าง (ตารางสรุปแหล่งวัสดุ สทล.2) หรือ "เพิ่มแหล่ง"' : 'ยังไม่มีแหล่งวัสดุในระบบ')
    : !o ? empty('ใส่พิกัดกึ่งกลางโครงการ (วางพิกัด / ลิงก์ Google Maps หรือเลือกบนแผนที่) เพื่อคำนวณระยะทางไปทุกแหล่ง')
    : `${cur && best ? `<section class="card sc-sum"><div><span class="muted small">ถูกที่สุดเมื่อรวมค่าขนส่ง • ${esc(cur.item)}</span><h2 style="margin:2px 0">${esc(best.s.name)}</h2>
        <span>ราคาที่หน้างาน <b>${f2(best.site)}</b> บาท/${esc(unitTxt)} • ระยะ ${km1(best.k.km)} กม.</span></div>
        ${saving > 0 ? `<div class="note" style="margin:0">ไกลกว่า <b>${esc(near.s.name)}</b> (${km1(near.k.km)} กม.) แต่ถูกกว่า <b>${f2(saving)}</b> บาท/${esc(unitTxt)} เพราะราคาที่แหล่งต่ำกว่า</div>` : near && best === near ? '<div class="note grey" style="margin:0">แหล่งที่ใกล้ที่สุดก็ถูกที่สุด</div>' : ''}
        ${!inBand ? '<div class="note" style="margin:0">กรอกราคาดีเซลเพื่อคำนวณค่าขนส่ง</div>' : ''}</section>` : ''}
      ${cur && !inBand && !best ? '<div class="note">กรอกราคาน้ำมันดีเซล เพื่อคำนวณค่าขนส่งและราคาที่หน้างาน</div>' : ''}
      <div class="sc-list">${rows.length ? rows.map(row).join('') : empty(cur ? 'ไม่มีแหล่งที่มีพิกัดและราคาของวัสดุนี้' : 'ยังไม่มีแหล่งที่มีพิกัด')}</div>
      ${cur ? `<span class="faint small">ค่าขนส่งตามตารางกรมบัญชีกลาง (${esc((TRUCKS.find((t) => t[0] === ui.truck) || [])[1])} • ทางราบลาดยาง • ระยะปัดเป็นกิโลเมตร) — ถ้าเส้นทางมีเนิน/เขา/ลูกรัง กด "ใช้ในค่าขนส่ง" แล้วแยกระยะในหน้า ค่าขนส่ง • ไม่รวมค่าขนขึ้นลง • ราคาไม่รวม VAT</span>` : ''}`}
  ${noLL.length ? `<div class="note grey">${noLL.length} แหล่งยังไม่มีพิกัด (หรือพิกัดอยู่นอกประเทศไทย) จึงไม่ได้คำนวณ: ${noLL.map((s) => edit ? `<button class="chip" data-ed="${esc(s.source_id)}">${esc(s.name)}</button>` : esc(s.name)).join(' ')}</div>` : ''}
  ${manageHtml(all, cat, edit)}`;

  const redraw = () => { save(); sourceView(main, tabsHtml); };
  const setO = (p) => { ui.o = p; save(); redraw(); };   // หน้าใหม่คำนวณระยะที่ยังขาดเอง (ท้าย sourceView)
  $('#sc-o').onchange = () => { const v = $('#sc-o').value.trim(); if (!v) return setO(null); const p = parseLatLng(v); if (!p) return toast('อ่านพิกัดไม่ได้ — วาง "ละติจูด, ลองจิจูด" หรือลิงก์ Google Maps แบบเต็ม (ลิงก์ย่อ maps.app.goo.gl อ่านพิกัดไม่ได้)', 'err'); setO(p); };
  $('#sc-lb').onchange = () => { ui.label = $('#sc-lb').value.trim(); save(); };
  $('#sc-map').onclick = () => {
    const box = $('#sc-mapbox'); if (box.childElementCount) { box.innerHTML = ''; return; }
    let pick = o;
    pickOnMap(box, o, (p) => (pick = p)).then(() => { const b = document.createElement('div'); b.className = 'row'; b.style.gap = '8px'; b.innerHTML = '<button class="btn pri sm" id="sc-use">ใช้จุดนี้</button><button class="btn sm" id="sc-cancel">ปิดแผนที่</button>'; box.appendChild(b); $('#sc-use').onclick = () => (pick ? setO(pick) : toast('แตะบนแผนที่เพื่อปักหมุดก่อน', 'err')); $('#sc-cancel').onclick = () => (box.innerHTML = ''); }).catch((e) => toast(e.message, 'err'));
  };
  if ($('#sc-re')) $('#sc-re').onclick = async (e) => { busy(e.currentTarget); await measure(true); redraw(); };
  $('#sc-item').onchange = (e) => { ui.item = e.target.value; redraw(); };
  $('#sc-fuel').onchange = (e) => { ui.price = e.target.value.trim(); redraw(); };
  on(main, '[data-fp]', 'click', (e, b) => { ui.price = b.dataset.fp; redraw(); });
  on(main, '#sc-truck button', 'click', (e, b) => { ui.truck = b.dataset.v; redraw(); });
  if ($('#sc-w')) $('#sc-w').onchange = (e) => { ui.w = e.target.value.trim(); redraw(); };
  $('#sc-all').onchange = (e) => { ui.all = e.target.checked; redraw(); };
  on(main, '[data-km]', 'click', (e, b) => kmDialog(all.find((s) => s.source_id === b.dataset.km), redraw));
  on(main, '[data-use]', 'click', (e, b) => {
    const r = rows.find((x) => x.s.source_id === b.dataset.use); if (!r || !r.e) return;
    useInTransport(r);
  });
  on(main, '[data-ed]', 'click', (e, b) => sourceForm(all.find((s) => s.source_id === b.dataset.ed), cat, redraw));
  bindManage(main, all, cat, edit, redraw);
  if (o && !measuring && all.some((s) => hasLL(s) && !kmOf(s.source_id))) {
    const tag = document.createElement('div'); tag.className = 'note grey'; tag.innerHTML = '<span class="spin"></span> กำลังคำนวณระยะทางถนนไปทุกแหล่ง…';
    const list = $('.sc-list', main); if (list) list.before(tag);
    measuring = measure(false).finally(() => (measuring = null));
    if (await measuring) redraw(); else tag.remove();
  }
}
let measuring = null;

/** ส่งแหล่งที่เลือกไปเป็นรายการในหน้า ค่าขนส่ง (ราคาวัสดุที่หน้างาน) — ระยะเข้าช่อง ลาดยาง-ราบ แยกเนิน/เขาต่อเองได้ */
function useInTransport(r) {
  addTransportRows([{ e: r.e, km: r.k.km, place: r.s.name }]);
  toast(`เพิ่ม ${r.e.item} จาก ${r.s.name} (${km1(r.k.km)} กม.) ในหน้า ค่าขนส่ง แล้ว`);
  location.hash = '#/check/transport';
}
/** เพิ่มหลายรายการในหน้า ค่าขนส่ง: [{ e: {key, src, unit}, km, place }] — รายการเดิม (วัสดุ + แหล่ง + ที่ตั้งเดียวกัน) ถูกแทนที่ ไม่ซ้ำ */
export function addTransportRows(list) {
  const tr = (S.ui.check && S.ui.check.tr) || {};
  let rows = tr.rows; if (!rows) { try { rows = JSON.parse(localStorage.getItem('tr-rows') || '[]'); } catch (e) { rows = []; } }
  rows = (rows || []).filter((x) => x.item || x.price);
  list.forEach(({ e, km, place }) => {
    const unit = /ตัน/.test(e.unit) ? 'ton' : 'm3';   // หน้า ค่าขนส่ง คิดได้แค่ ตัน / ลบ.ม.
    const row = { item: e.key, src: e.src, unit, price: '', truck: ui.truck, pr: String(km), ph: '', pm: '', lr: '', lh: '', lm: '', load: '', cut: '', place };
    const i = rows.findIndex((x) => x.item === row.item && x.place === place);
    if (i >= 0) rows[i] = { ...rows[i], src: row.src, pr: row.pr, ph: '', pm: '', lr: '', lh: '', lm: '', truck: row.truck }; else rows.push(row);
  });
  if (S.ui.check) { S.ui.check.tr = S.ui.check.tr || {}; S.ui.check.tr.rows = rows; if (ui.price) S.ui.check.tr.price = ui.price; }
  try { localStorage.setItem('tr-rows', JSON.stringify(rows)); } catch (e) {}
}
/** พิกัดแหล่งเปลี่ยน → ลืมระยะที่ระบบคำนวณไว้ (ระยะที่แก้เองยังอยู่) */
export const forgetKm = (sid) => Object.keys(KM).forEach((k) => { if (KM[k][sid] && KM[k][sid].by !== 'manual') delete KM[k][sid]; });
export { ui as srcUi, measure, kmOf, transport, TRUCKS, hasLL, gmap, gpin, kmDialog, merge, TH_BOX, save as saveSrcUi };

function kmDialog(s, redraw) {
  const k = kmOf(s.source_id);
  modal(`${modalHead('ระยะทาง • ' + s.name, 'กรอกระยะทางถนน (กม.) ตามที่ตรวจจาก Google Maps • ว่าง = กลับไปใช้ระยะที่ระบบคำนวณ')}
    <a class="btn" href="${esc(gmap(ui.o, s))}" target="_blank" rel="noopener" style="align-self:flex-start">${icon('ext', 16)}เปิดเส้นทางใน Google Maps</a>
    <label class="f">ระยะทาง (กม.)<input class="inp num" id="kd-v" value="${esc(k && k.by === 'manual' ? k.km : '')}" placeholder="${esc(k ? km1(k.km) : '')}" inputmode="decimal" style="font-size:20px"></label>
    <div class="dlg-foot"><button class="btn" data-dismiss>ยกเลิก</button><button class="btn pri" id="kd-ok">บันทึก</button></div>`, {
    onMount: (dlg) => {
      const ok = async () => {
        const v = $('#kd-v', dlg).value.trim();
        if (v && !(num(v) > 0)) return toast('ระยะทางต้องเป็นตัวเลขมากกว่า 0', 'err');
        if (v) putKm(s.source_id, { km: Math.round(num(v) * 10) / 10, by: 'manual' });
        else { putKm(s.source_id, null); await measure(false); }
        closeModal(); redraw();
      };
      $('#kd-ok', dlg).onclick = ok; $('#kd-v', dlg).onkeydown = (e) => { if (e.key === 'Enter') ok(); }; $('#kd-v', dlg).focus();
    }
  });
}

/* ---------- จัดการแหล่งวัสดุ ---------- */
function manageHtml(all, cat, edit) {
  const ql = (ui.q || '').trim().toLowerCase();
  const list = all.filter((s) => (!ui.kind || s.kind === ui.kind) && (!ql || [s.name, s.area, s.province, s.location].join(' ').toLowerCase().includes(ql)));
  const cnt = (k) => all.filter((s) => s.kind === k).length;
  const llTag = (s) => hasLL(s) ? `<a class="tag green" href="${esc(gpin(s))}" target="_blank" rel="noopener">${Number(s.lat).toFixed(5)}, ${Number(s.lng).toFixed(5)}</a>` : num(s.lat) ? '<span class="tag red">พิกัดนอกประเทศไทย</span>' : '<span class="tag">ไม่มีพิกัด</span>';
  const pr = (s) => { const es = entriesOf(s, cat); return LINKED[s.kind] ? (s.link ? `${es.length} รายการ จาก${s.kind === 'ศาลากลาง' ? 'พาณิชย์จังหวัด ' : ''}${esc(s.link)}` : '<span class="faint">ยังไม่ผูกแหล่งราคา</span>') : es.length ? `${es.length} รายการ${s.price_date ? ' • ' + thDate(s.price_date) : ''}` : '<span class="faint">ไม่มีราคา</span>'; };
  return `<details class="card" id="sc-man" ${ui.man ? 'open' : ''}><summary><b>แหล่งวัสดุในบัญชี</b> <span class="faint small">${all.length} แหล่ง • ${all.filter(hasLL).length} แหล่งมีพิกัด</span></summary>
    <div class="col" style="gap:10px;margin-top:10px">
      <div class="row wrap" style="gap:8px">
        ${edit ? `<button class="btn sm pri" id="sc-add">${icon('plus', 14)}เพิ่มแหล่ง</button><label class="btn sm">${icon('up', 14)}นำเข้าจาก Excel<input type="file" id="sc-imp" accept=".xlsx,.xls" hidden></label>` : ''}
        <button class="btn sm" id="sc-x">${icon('download', 14)}ส่งออก Excel</button>
        <input class="inp" id="sc-q" value="${esc(ui.q || '')}" placeholder="ค้นชื่อ / แขวง / จังหวัด" style="flex:1 1 180px;height:36px">
      </div>
      <div class="row wrap" style="gap:6px"><button class="chip ${!ui.kind ? 'on' : ''}" data-kf="">ทั้งหมด ${all.length}</button>${KINDS.filter(cnt).map((k) => `<button class="chip ${ui.kind === k ? 'on' : ''}" data-kf="${esc(k)}">${esc(KIND_LABEL[k])} ${cnt(k)}</button>`).join('')}</div>
      ${KINDS.filter((k) => !cnt(k) && k !== 'อื่นๆ').length ? `<span class="faint small">ยังไม่มี: ${KINDS.filter((k) => !cnt(k) && k !== 'อื่นๆ').map((k) => KIND_LABEL[k]).join(', ')}${edit ? ' — กด "เพิ่มแหล่ง" (ศาลากลาง: ผูกกับจังหวัด • โรงงานยาง: ผูกกับชื่อบริษัทในหน้าราคายาง)' : ''}</span>` : ''}
      <div class="scroll-x"><table class="tbl"><thead><tr><th>แหล่ง</th><th>ประเภท</th><th>แขวง / จังหวัด</th><th>พิกัด</th><th>ราคา</th>${edit ? '<th></th>' : ''}</tr></thead>
        <tbody>${list.map((s) => `<tr><td style="min-width:200px"><b>${esc(s.name)}</b>${s.active === false ? ' <span class="tag">ปิด</span>' : ''}${s.location ? `<br><span class="faint small">${esc(s.location)}</span>` : ''}</td><td>${esc(KIND_LABEL[s.kind] || s.kind)}</td><td>${esc([s.area, s.province].filter(Boolean).join(' • '))}</td><td>${llTag(s)}</td><td class="small">${pr(s)}</td>${edit ? `<td><button class="btn sm" data-ed="${esc(s.source_id)}">แก้ไข</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="6" class="faint">ไม่พบแหล่ง</td></tr>`}</tbody></table></div>
    </div></details>`;
}
function bindManage(main, all, cat, edit, redraw) {
  const det = $('#sc-man'); if (det) det.ontoggle = () => (ui.man = det.open);
  on(main, '[data-kf]', 'click', (e, b) => { ui.kind = b.dataset.kf; ui.man = true; redraw(); });
  const q = $('#sc-q'); if (q) q.onchange = () => { ui.q = q.value; ui.man = true; redraw(); };
  if ($('#sc-add')) $('#sc-add').onclick = () => sourceForm(null, cat, redraw);
  if ($('#sc-imp')) $('#sc-imp').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importDialog(f, redraw); };
  $('#sc-x').onclick = () => exportSources(all, cat);
}

export function sourceForm(s, cat, redraw) {
  const f = s ? { ...s } : { kind: ui.kind || 'หิน', name: '', area: '', province: '', location: '', address: '', lat: '', lng: '', prices: '[]', price_date: iso(today()), link: '', note: '', active: true };
  let prices = ownPrices(f).map((p) => ({ ...p }));
  const units = (S.cfg.cfg_Units || []).map((u) => u.name), provs = uniq((S.cfg.cfg_Units || []).map((u) => u.province).filter(Boolean));
  const asphaltCos = uniq((S.db.MatDocs || []).filter((d) => d.kind === 'asphalt' && d.source !== 'พาณิชย์').map((d) => d.source));
  const itemsOf = (k) => srcItems(k).filter((i) => i.active).map((i) => i.name);
  modal(`${modalHead(s ? 'แก้ไขแหล่งวัสดุ' : 'เพิ่มแหล่งวัสดุ', 'พิกัด: วางจาก Google Maps (คลิกขวาที่จุด › คัดลอกพิกัด) หรือเลือกบนแผนที่ • ราคาไม่รวม VAT')}
    <div class="fgrid">
      <label class="f">ประเภท *<select class="inp" id="sf-kind">${KINDS.map((k) => `<option value="${esc(k)}" ${k === f.kind ? 'selected' : ''}>${esc(KIND_LABEL[k])}</option>`).join('')}</select></label>
      <label class="f" style="grid-column:span 2">ชื่อแหล่ง *<input class="inp" id="sf-name" value="${esc(f.name)}"></label>
    </div>
    <div class="fgrid">
      <label class="f">แขวง<input class="inp" id="sf-area" value="${esc(f.area || '')}" list="sf-units"><datalist id="sf-units">${units.map((u) => `<option value="${esc(u)}">`).join('')}</datalist></label>
      <label class="f">จังหวัด<input class="inp" id="sf-prov" value="${esc(f.province || '')}" list="sf-provs"><datalist id="sf-provs">${provs.map((u) => `<option value="${esc(u)}">`).join('')}</datalist></label>
      <label class="f">ที่ตั้ง (ทล. / กม.)<input class="inp" id="sf-loc" value="${esc(f.location || '')}" placeholder="ทล. 101 กม. 280+900 RT 4.700 กม."></label>
    </div>
    <div class="fgrid">
      <label class="f">ที่อยู่<input class="inp" id="sf-addr" value="${esc(f.address || '')}" placeholder="ต. อ. จ."></label>
      <label class="f">พิกัด<input class="inp" id="sf-ll" value="${esc(num(f.lat) ? `${f.lat}, ${f.lng}` : '')}" placeholder="18.016558, 99.950672"></label>
      <div class="f"><span>&nbsp;</span><button type="button" class="btn" id="sf-map">${icon('pin', 16)}เลือกบนแผนที่</button></div>
    </div>
    <div id="sf-mapbox" class="col" style="gap:8px"></div>
    <div id="sf-price"></div>
    <div class="fgrid">
      <label class="f">หมายเหตุ<input class="inp" id="sf-note" value="${esc(f.note || '')}" placeholder="เช่น รอใบเสนอราคา"></label>
      <label class="row small" style="gap:6px;align-self:end;padding-bottom:10px;cursor:pointer"><input type="checkbox" id="sf-act" ${f.active !== false ? 'checked' : ''}> ยังเปิดดำเนินการ</label>
    </div>
    <span class="err" id="sf-err"></span>
    <div class="dlg-foot">${s ? '<button class="btn danger" id="sf-del" style="margin-right:auto">ลบแหล่งนี้</button>' : ''}<button class="btn" data-dismiss>ยกเลิก</button><button class="btn pri" id="sf-save">บันทึก</button></div>`, {
    wide: true,
    onMount: (dlg) => {
      const priceBox = () => {
        const k = $('#sf-kind', dlg).value, box = $('#sf-price', dlg);
        if (k === 'ศาลากลาง') { box.innerHTML = `<label class="f">ใช้ราคาพาณิชย์จังหวัดของ *<select class="inp" id="sf-link"><option value="">— เลือกจังหวัด —</option>${uniq(provs.concat(f.link ? [f.link] : [])).map((p) => `<option ${p === f.link ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select><span class="faint small">ราคาคอนกรีตผสมเสร็จ / ปูนซีเมนต์ / เหล็กเส้น ของจังหวัดนี้ (อัปเดตอัตโนมัติทุกเดือน) ถือเป็นราคา ณ ศาลากลาง</span></label>`; return; }
        if (k === 'ยางแอสฟัลต์') { box.innerHTML = `<label class="f">ใช้ราคายางของบริษัท *<input class="inp" id="sf-link" value="${esc(f.link || '')}" list="sf-cos" placeholder="เช่น Tipco"><datalist id="sf-cos">${asphaltCos.map((c) => `<option value="${esc(c)}">`).join('')}</datalist><span class="faint small">ใช้ราคา Bulk เดือนล่าสุดจากหน้า ราคาวัสดุ › ยางแอสฟัลต์ (ชื่อต้องตรงกับแหล่งราคาในหน้านั้น)</span></label>`; return; }
        const sug = itemsOf(k), unit = k === 'ท่อ คสล.' ? 'ม.' : 'ลบ.ม.';
        box.innerHTML = `<div class="row wrap" style="gap:8px;align-items:flex-end"><b class="small grow">ราคาที่แหล่ง (บาท ไม่รวม VAT)</b><label class="f" style="flex:0 1 170px">ราคา ณ วันที่<input class="inp" type="date" id="sf-pd" value="${esc(f.price_date || '')}"></label></div>
          <datalist id="sf-items">${sug.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
          <div class="col" style="gap:6px" id="sf-rows">${prices.map((p, i) => `<div class="row" style="gap:6px"><input class="inp" data-pi="${i}" data-pk="item" value="${esc(p.item)}" list="sf-items" placeholder="รายการ เช่น หิน 3/4&quot;" style="flex:1 1 200px;height:36px"><input class="inp num" data-pi="${i}" data-pk="price" value="${esc(p.price)}" inputmode="decimal" placeholder="ราคา" style="width:110px;height:36px"><input class="inp" data-pi="${i}" data-pk="unit" value="${esc(p.unit || unit)}" style="width:80px;height:36px" title="หน่วย"><button type="button" class="icon-btn sm" data-prm="${i}" aria-label="ลบรายการ">${icon('x', 14)}</button></div>`).join('')}</div>
          <button type="button" class="btn sm" id="sf-padd" style="align-self:flex-start;margin-top:6px">${icon('plus', 14)}เพิ่มรายการราคา</button>`;
        $$('[data-pk]', box).forEach((el) => (el.oninput = () => (prices[el.dataset.pi][el.dataset.pk] = el.value)));
        $$('[data-prm]', box).forEach((b) => (b.onclick = () => { prices.splice(Number(b.dataset.prm), 1); priceBox(); }));
        $('#sf-padd', box).onclick = () => { prices.push({ item: '', price: '', unit }); priceBox(); $$('[data-pk="item"]', box).pop().focus(); };
      };
      priceBox();
      $('#sf-kind', dlg).onchange = () => { f.link = ''; priceBox(); };
      $('#sf-map', dlg).onclick = () => {
        const box = $('#sf-mapbox', dlg); if (box.childElementCount) { box.innerHTML = ''; return; }
        pickOnMap(box, parseLatLng($('#sf-ll', dlg).value), (p) => ($('#sf-ll', dlg).value = `${p.lat}, ${p.lng}`)).catch((e) => toast(e.message, 'err'));
      };
      $('#sf-save', dlg).onclick = async (e) => {
        const err = (m) => ($('#sf-err', dlg).textContent = m), llv = $('#sf-ll', dlg).value.trim(), ll = llv ? parseLatLng(llv) : null;
        if (llv && !ll) return err('อ่านพิกัดไม่ได้ — ใช้รูปแบบ "18.016558, 99.950672" หรือลิงก์ Google Maps แบบเต็ม');
        if (ll && !TH_BOX(ll.lat, ll.lng)) return err('พิกัดอยู่นอกประเทศไทย — ตรวจตัวเลขอีกครั้ง (เช่น 8.08 ควรเป็น 18.08)');
        const others = sources().filter((x) => hasLL(x) && (!s || x.source_id !== s.source_id)), mid = (k) => { const a = others.map((x) => Number(x[k])).sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
        if (ll && others.length >= 5 && line({ lat: mid('lat'), lng: mid('lng') }, ll) > 300 && !confirm(`พิกัด ${ll.lat}, ${ll.lng} ห่างจากแหล่งอื่นในบัญชีเกิน 300 กม. — ยืนยันว่าถูกต้อง?`)) return;
        const kind = $('#sf-kind', dlg).value, link = $('#sf-link', dlg) ? $('#sf-link', dlg).value.trim() : '';
        if (LINKED[kind] && !link) return err(kind === 'ศาลากลาง' ? 'เลือกจังหวัดที่ใช้ราคา' : 'ระบุชื่อบริษัทที่ใช้ราคายาง');
        const bad = prices.find((p) => String(p.item || '').trim() && !(num(p.price) >= 0 && String(p.price).trim() !== ''));
        if (!LINKED[kind] && bad) return err(`กรอกราคาของ "${bad.item}" ให้เป็นตัวเลข`);
        const d = { kind, name: $('#sf-name', dlg).value.trim(), area: $('#sf-area', dlg).value.trim(), province: $('#sf-prov', dlg).value.trim(), location: $('#sf-loc', dlg).value.trim(), address: $('#sf-addr', dlg).value.trim(),
          lat: ll ? ll.lat : '', lng: ll ? ll.lng : '', link: LINKED[kind] ? link : '', note: $('#sf-note', dlg).value.trim(), active: $('#sf-act', dlg).checked,
          prices: LINKED[kind] ? [] : prices.filter((p) => String(p.item || '').trim()).map((p) => ({ item: p.item.trim(), price: num(p.price), unit: String(p.unit || '').trim() })),
          price_date: $('#sf-pd', dlg) ? $('#sf-pd', dlg).value : '' };
        if (!d.name) return err('กรุณาใส่ชื่อแหล่ง');
        if (s) d.source_id = s.source_id;
        busy(e.currentTarget);
        try {
          const r = await call('saveMatSources', { sources: [d] });
          merge(r.sources, r.items);
          if (s && (String(s.lat) !== String(d.lat) || String(s.lng) !== String(d.lng))) Object.keys(KM).forEach((k) => { if (KM[k][s.source_id] && KM[k][s.source_id].by !== 'manual') delete KM[k][s.source_id]; });
          closeModal(); toast('บันทึกแหล่งวัสดุแล้ว'); redraw();
        } catch (x) { err(x.message); busy(e.currentTarget, false); }
      };
      if ($('#sf-del', dlg)) $('#sf-del', dlg).onclick = async (e) => {
        if (!confirm(`ลบ "${s.name}" ออกจากบัญชีแหล่งวัสดุ?`)) return;
        busy(e.currentTarget);
        try { await call('deleteMatSource', { source_id: s.source_id }); S.db.MatSources = sources().filter((x) => x.source_id !== s.source_id); closeModal(); toast('ลบแล้ว'); redraw(); }
        catch (x) { $('#sf-err', dlg).textContent = x.message; busy(e.currentTarget, false); }
      };
    }
  });
}
const merge = (list, items) => { if (items) S.db.MatSourceItems = items; const ids = new Set(list.map((x) => x.source_id)); S.db.MatSources = sources().filter((x) => !ids.has(x.source_id)).concat(list); };

/* ---------- นำเข้า "ตารางสรุปแหล่งวัสดุ สทล.2" (ชีต 1หิน / 2ดินถม,ลูกรัง / 3ทราย / 4โรงท่อ + ชีต Data = แขวงของแต่ละแหล่ง) ---------- */
const txt = (v) => (v === null || v === undefined ? '' : String(v));
const clean = (s) => txt(s).replace(/\s+/g, ' ').trim();
const nkey = (s) => txt(s).replace(/\s+/g, '');
const isAddr = (s) => /^\s*(ต\.|อ\.|จ\.|ตำบล|อำเภอ)/.test(txt(s));
const LL_RE = /(\d{1,2}\.\d{3,})\s*,\s*(\d{2,3}\.\d{3,})/;
function kindOfSheet(n) { return /ท่อ/.test(n) ? 'ท่อ คสล.' : /ทราย/.test(n) ? 'ทราย' : /ดิน|ลูกรัง/.test(n) ? 'ดิน/ลูกรัง' : /หิน/.test(n) ? 'หิน' : ''; }
/** ชื่อรายการจากหัวตาราง 3 แถว (บน / กลาง / ล่าง) — หัวที่ merge ไว้ใช้ค่าซ้ายสุดต่อไปทางขวา */
function colName(top, mid, sub) {
  const sb = clean(sub), md = clean(mid), tp = clean(top);
  const cls = /ชั้น\s*(\d)/.exec(tp);
  if (cls && num(sb)) return `ท่อ คสล. ชั้น ${cls[1]} Ø${Number(sb).toFixed(2)} ม.`;
  if (/single\s*size/i.test(md)) return sb;
  if (/^(ไม่)?รวมค่าขุด$/.test(sb)) return `${md} (${sb})`;
  if (sb) return md + (/^[A-Za-z]/.test(sb) ? ' ' : '') + sb;
  return md;
}
/** แถวของชีตโดยนับคอลัมน์จาก A เสมอ (ชีตที่ข้อมูลเริ่มคอลัมน์ B จะได้ดัชนีคอลัมน์ตรงกัน) */
function sheetRows(ws) {
  if (ws && ws['!ref']) { const rg = XLSX.utils.decode_range(ws['!ref']); rg.s.r = 0; rg.s.c = 0; ws['!ref'] = XLSX.utils.encode_range(rg); }
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
}
export function parseSourceBook(wb) {
  const out = [], warn = [], area = new Map();
  const dataName = wb.SheetNames.find((n) => /^data$/i.test(n.trim()));
  if (dataName) sheetRows(wb.Sheets[dataName]).forEach((r) => { if (clean(r[1]) && clean(r[2])) area.set(nkey(r[1]), clean(r[2])); });
  wb.SheetNames.forEach((sn) => {
    const kind = kindOfSheet(sn); if (!kind || sn === dataName) return;
    const R = sheetRows(wb.Sheets[sn]);
    const cell = (r, c) => (R[r] ? R[r][c] : '');
    let cols = null;
    for (let r = 0; r < R.length; r++) {
      if (clean(cell(r, 1)) === 'ชื่อแหล่งวัสดุ') {   // หัวตาราง (ซ้ำทุกหน้า/ทุกแขวง)
        cols = []; let tp = '', md = '', notes = [];
        for (let c = 3; c < Math.max((R[r - 1] || []).length, (R[r] || []).length, (R[r + 1] || []).length); c++) {
          const t = clean(cell(r - 1, c)), m = clean(cell(r, c));
          if (/ข้อมูลจาก|หมายเหตุ|แขวงทางหลวง/.test(t + m)) { notes.push(c); continue; }
          if (notes.length) { notes.push(c); continue; }
          if (/อัตราการผลิต|โดยประมาณ/.test(t + m)) continue;
          if (t) tp = t; if (m) md = m;
          const name = colName(tp, md, cell(r + 1, c));
          if (name) cols.push({ c, name });
        }
        cols.notes = notes; r++; continue;
      }
      if (!cols || !num(cell(r, 0)) || !clean(cell(r, 1))) continue;
      // ชื่อ: แถวแรก + แถวต่อเนื่อง (ชื่อยาวถูกตัดบรรทัด) จนถึงแถวที่อยู่ "ต. อ. จ."
      let name = txt(cell(r, 1)), j = r + 1, address = '', ll = null, loc = clean(cell(r, 2)), note = [];
      const end = (k) => k >= R.length || (num(cell(k, 0)) && clean(cell(k, 1))) || clean(cell(k, 1)) === 'ชื่อแหล่งวัสดุ' || /หมายเหตุ|ลงชื่อ/.test(txt(cell(k, 1)) + txt(cell(k, 0)));
      for (; j < r + 5 && !end(j); j++) {
        const b = txt(cell(j, 1));
        if (!address && b.trim() && !isAddr(b)) name += b;
        else if (b.trim() && isAddr(b) && !/จ\./.test(address)) address = clean(address + ' ' + b);
        const c2 = clean(cell(j, 2));
        if (/^กม\./.test(c2)) loc = clean(loc + ' ' + c2);
        const d = clean(cell(j, 3)); if (/^ที่มา/.test(d)) note.push(d);
      }
      for (let k = r; k < j; k++) { const m = LL_RE.exec(txt(cell(k, 2))) || LL_RE.exec(txt(cell(k, 1))); if (m) { ll = { lat: Number(m[1]), lng: Number(m[2]) }; break; } }
      if (!ll) for (let k = r; k < j; k++) { const m = /(\d{1,2}\.\d+)\s*,\s*(\d{2,3}\.\d+)/.exec(txt(cell(k, 2))); if (m) { ll = { lat: Number(m[1]), lng: Number(m[2]) }; break; } }
      for (let k = r; k < j; k++) (cols.notes || []).forEach((c) => { const v = clean(cell(k, c)); if (v && !num(v)) note.unshift(v); });
      name = clean(name);
      const prices = cols.map(({ c, name: item }) => ({ item, price: cell(r, c) })).filter((p) => num(p.price) && Number(p.price) > 0).map((p) => ({ item: p.item, price: Number(p.price), unit: kind === 'ท่อ คสล.' ? 'ม.' : 'ลบ.ม.' }));
      const prov = (/จ\.\s*([^\s]+)/.exec(address) || [])[1] || '';
      const closed = note.some((n) => /ปิดกิจการ|เลิกผลิต|ไม่ผลิตแล้ว/.test(n));
      const x = { kind, name, area: kind === 'ท่อ คสล.' ? '' : area.get(nkey(name)) || '', province: prov, location: loc.replace(/^พิกัด.*$/, ''), address, lat: '', lng: '', prices, note: uniq(note).join(' • '), active: !closed, _sheet: sn, _row: r + 1 };
      if (ll && TH_BOX(ll.lat, ll.lng)) { x.lat = ll.lat; x.lng = ll.lng; }
      else warn.push(`${sn} แถว ${r + 1} ${name}: ${ll ? `พิกัด ${ll.lat}, ${ll.lng} อยู่นอกประเทศไทย — ไม่นำเข้าพิกัด แก้ในไฟล์หรือในเว็บภายหลัง` : 'ไม่พบพิกัด'}`);
      const dup = out.findIndex((o) => o.kind === kind && o.name === name);
      if (dup >= 0) { if (!out[dup].area.includes(x.area) && x.area) out[dup].area = [out[dup].area, x.area].filter(Boolean).join(', '); }
      else out.push(x);
      r = j - 1;
    }
  });
  // พิกัดที่ห่างจากกลุ่มแหล่งอื่นเกิน 300 กม. = น่าจะพิมพ์ผิด (เช่น 8.08 แทน 18.08) → ไม่นำเข้าพิกัด
  const ll = out.filter((x) => x.lat !== ''), mid = (k) => { const a = ll.map((x) => x[k]).sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
  if (ll.length >= 5) {
    const c = { lat: mid('lat'), lng: mid('lng') };
    ll.forEach((x) => {
      if (line(c, x) <= 300) return;
      const fix = x.lat < 10 ? (x.lat + 10).toFixed(6) : '';
      warn.push(`${x.name}: พิกัด ${x.lat}, ${x.lng} ห่างจากแหล่งอื่น ${Math.round(line(c, x))} กม.${fix ? ` (อาจเป็น ${fix}, ${x.lng})` : ''} — ไม่นำเข้าพิกัด แก้ในไฟล์หรือในเว็บภายหลัง`);
      x.lat = ''; x.lng = '';
    });
  }
  return { list: out, warn };
}

export async function importDialog(file, redraw) {
  let parsed;
  try { await loadXLSX(); parsed = parseSourceBook(XLSX.read(await file.arrayBuffer(), { type: 'array' })); }
  catch (e) { return toast('อ่านไฟล์ไม่ได้: ' + e.message, 'err'); }
  const { list, warn } = parsed;
  if (!list.length) return toast('ไม่พบแหล่งวัสดุในไฟล์ — ต้องเป็นแบบฟอร์ม "ข้อมูลราคาและแหล่งวัสดุ" (ชีต หิน / ดินถม,ลูกรัง / ทราย / โรงท่อ)', 'err');
  const old = sources(), isNew = (x) => !old.some((s) => s.kind === x.kind && s.name === x.name);
  const by = KINDS.map((k) => [k, list.filter((x) => x.kind === k)]).filter((x) => x[1].length);
  modal(`${modalHead('นำเข้าแหล่งวัสดุ', file.name)}
    <div class="row wrap" style="gap:6px">${by.map(([k, l]) => `<span class="tag">${esc(KIND_LABEL[k])} ${l.length}</span>`).join('')}<span class="tag green">ใหม่ ${list.filter(isNew).length}</span><span class="tag">แก้ทับของเดิม ${list.filter((x) => !isNew(x)).length}</span></div>
    ${warn.length ? `<div class="note"><b>ตรวจก่อนนำเข้า (${warn.length})</b><br>${warn.map(esc).join('<br>')}</div>` : ''}
    <div class="fgrid"><label class="f">ราคา ณ วันที่<input class="inp" type="date" id="im-d" value="${esc(iso(today()))}"></label>
      <label class="row small" style="gap:6px;align-self:end;padding-bottom:10px;cursor:pointer"><input type="checkbox" id="im-keepll" checked> แหล่งที่ไฟล์ไม่มีพิกัด ใช้พิกัดเดิมในระบบ</label></div>
    <div class="scroll-x" style="max-height:44vh;overflow-y:auto"><table class="tbl"><thead><tr><th>แหล่ง</th><th>แขวง / จังหวัด</th><th>พิกัด</th><th>ราคา</th></tr></thead><tbody>
      ${list.map((x) => `<tr><td style="min-width:200px"><b>${esc(x.name)}</b> ${isNew(x) ? '<span class="tag green">ใหม่</span>' : ''}${x.active ? '' : ' <span class="tag">ปิด</span>'}<br><span class="faint small">${esc(KIND_LABEL[x.kind])}${x.note ? ' • ' + esc(x.note) : ''}</span></td><td>${esc([x.area, x.province].filter(Boolean).join(' • '))}</td><td class="small">${x.lat !== '' ? `${x.lat}, ${x.lng}` : '<span class="tag red">ไม่มี</span>'}</td><td class="small">${x.prices.map((p) => `${esc(p.item)} ${f2(p.price)}`).join(' • ') || '<span class="faint">—</span>'}</td></tr>`).join('')}
    </tbody></table></div>
    <span class="err" id="im-err"></span>
    <div class="dlg-foot"><button class="btn" data-dismiss>ยกเลิก</button><button class="btn pri" id="im-ok">นำเข้า ${list.length} แหล่ง</button></div>`, {
    wide: true,
    onMount: (dlg) => {
      $('#im-ok', dlg).onclick = async (e) => {
        const pd = $('#im-d', dlg).value, keep = $('#im-keepll', dlg).checked;
        const rows = list.map(({ _sheet, _row, ...x }) => { const o = { ...x, price_date: pd }; if (keep && o.lat === '') { delete o.lat; delete o.lng; } return o; });
        busy(e.currentTarget);
        try {
          for (let i = 0; i < rows.length; i += 40) { const r = await call('saveMatSources', { sources: rows.slice(i, i + 40) }); merge(r.sources, r.items); }
          closeModal(); toast(`นำเข้า ${rows.length} แหล่งแล้ว`); ui.man = true; redraw();
        } catch (x) { $('#im-err', dlg).textContent = x.message; busy(e.currentTarget, false); }
      };
    }
  });
}

async function exportSources(all, cat) {
  try { await loadXLSX(); } catch (e) { return toast(e.message, 'err'); }
  const aoa = [['ประเภท', 'ชื่อแหล่ง', 'แขวง', 'จังหวัด', 'ที่ตั้ง', 'ที่อยู่', 'ละติจูด', 'ลองจิจูด', 'ราคา (บาท ไม่รวม VAT)', 'ราคา ณ วันที่', 'ผูกราคากับ', 'หมายเหตุ', 'สถานะ']];
  if (ui.o) aoa[0].push(`ระยะทางจาก ${ui.label || okey(ui.o)} (กม.)`);
  all.forEach((s) => { const k = kmOf(s.source_id); aoa.push([KIND_LABEL[s.kind] || s.kind, s.name, s.area, s.province, s.location, s.address, s.lat, s.lng, entriesOf(s, cat).map((e) => `${e.item} ${e.price}/${e.unit}`).join(' • '), s.price_date, s.link, s.note, s.active === false ? 'ปิด' : 'เปิด'].concat(ui.o ? [k ? k.km : ''] : [])); });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'แหล่งวัสดุ'); XLSX.writeFile(wb, 'แหล่งวัสดุพร้อมพิกัด.xlsx');
}
