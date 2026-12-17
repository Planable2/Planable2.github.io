// ===== ราคาวัสดุ › ราคาสืบจากแหล่ง: ราคาดิบที่สืบจากโรงโม่ / บ่อดิน / ท่าทราย / โรงท่อ (ตาราง mat_sources) =====
// แยกจาก "วัสดุจากแหล่ง" (ราคามติที่ประชุม) • แถวสีเหลือง = ราคามติของจังหวัดนั้น ไว้เทียบ
import { S, canPrice } from '../store.js';
import { call } from '../api.js';
import { esc, $, $$, on, num, iso, today, thDate, uniq, loadXLSX } from '../util.js';
import { toast, icon, empty, modal, modalHead, closeModal, busy, stamp, hint } from '../ui.js';
import { SRC_KINDS, srcItems, srcPrices, meetLink, meetNames, meetingPrices, srcProvince, materialCatalog } from './prices.js';
import { KIND_LABEL, sourceForm, importDialog } from './srccmp.js';

const ui = S.ui.survey || (S.ui.survey = {});
const f2 = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const hasLL = (s) => num(s.lat) && num(s.lng) && s.lat !== '' && s.lng !== '';
const UNIT = (k) => (k === 'ท่อ คสล.' ? 'ม.' : 'ลบ.ม.');
/** หัวคอลัมน์ 2 ชั้น: "ทรายถมคันทาง (รวมค่าขุด)" → [ทรายถมคันทาง, รวมค่าขุด] • "ท่อ คสล. ชั้น 2 Ø0.30 ม." → [ท่อ คสล. ชั้น 2, Ø 0.30] */
function split(name) {
  let m = /^(.*?)\s*\(((?:ไม่)?รวมค่าขุด)\)$/.exec(name); if (m) return [m[1], m[2]];
  m = /^(ท่อ คสล\. ชั้น \d)\s+Ø\s*([\d.]+)\s*ม\.?$/.exec(name); if (m) return [m[1], 'Ø ' + m[2]];
  return [name, ''];
}
const groupKey = (s) => s.area || srcProvince(s) || 'ไม่ระบุแขวง';
const groupLabel = (k, list) => (list[0].area ? 'แขวงทางหลวง' + k : srcProvince(list[0]) ? 'จ.' + k : k);

export function surveyView(main, head) {
  const all = S.db.MatSources || [], edit = canPrice();
  const cnt = (k) => all.filter((s) => s.kind === k).length;
  if (!SRC_KINDS.includes(ui.kind)) ui.kind = SRC_KINDS.find(cnt) || 'หิน';
  const kind = ui.kind, ofKind = all.filter((s) => s.kind === kind);
  const areas = uniq(ofKind.map(groupKey));
  if (ui.area && !areas.includes(ui.area)) ui.area = '';
  const ql = (ui.q || '').trim().toLowerCase();
  const list = ofKind.filter((s) => (ui.all || s.active !== false) && (!ui.area || groupKey(s) === ui.area) && (!ql || [s.name, s.area, s.province, s.location, s.address].join(' ').toLowerCase().includes(ql)));
  const its = srcItems(kind).filter((i) => i.active);
  const P = new Map(list.map((s) => [s.source_id, Object.fromEntries(srcPrices(s).map((p) => [p.item, p.price]))]));
  // แสดงเฉพาะคอลัมน์ที่มีราคา (โหมดแก้ไขแสดงทุกรายการที่เปิดใช้)
  const cols = its.filter((i) => ui.edit || list.some((s) => num(P.get(s.source_id)[i.name])));
  const parts = cols.map((c) => split(c.name)), two = parts.some((p) => p[1]);
  const MP = kind === 'ท่อ คสล.' ? {} : meetingPrices();
  const links = cols.map((c) => meetLink(c));
  const dates = uniq(list.map((s) => s.price_date).filter(Boolean)).sort();
  const last = ofKind.filter((s) => s.updated_at).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))[0];   // แก้ราคาล่าสุดเมื่อ
  const groups = uniq(list.map(groupKey)).map((k) => ({ k, list: list.filter((s) => groupKey(s) === k) }));

  // หัวตาราง
  let top = '', sub = '';
  for (let i = 0; i < cols.length;) {
    let j = i + 1; while (two && j < cols.length && parts[j][0] === parts[i][0] && parts[i][1]) j++;
    const sep = i ? ' gsep' : '';
    if (two && parts[i][1]) { top += `<th class="c${sep}" colspan="${j - i}">${esc(parts[i][0])}</th>`; for (let k = i; k < j; k++) sub += `<th class="r${k === i ? sep : ''}">${esc(parts[k][1])}${links[k] ? ' <span class="sv-l" title="เทียบกับราคามติ: ' + esc(links[k]) + '">มติ</span>' : ''}</th>`; }
    else { top += `<th class="r${sep}" ${two ? 'rowspan="2"' : ''}>${esc(cols[i].name)}${links[i] ? `<br><span class="sv-l" title="เทียบกับราคามติ: ${esc(links[i])}">มติ: ${esc(links[i])}</span>` : ''}</th>`; }
    i = j;
  }
  const headRows = `<tr><th class="sv-first" ${two ? 'rowspan="2"' : ''}>แหล่งวัสดุ <span class="faint">(บาท/${UNIT(kind)})</span></th>${top}</tr>${two ? `<tr>${sub}</tr>` : ''}`;
  const sepOf = (i) => (i && (!two || !parts[i][1] || parts[i][0] !== parts[i - 1][0]) ? ' gsep' : '');

  const body = groups.map(({ k, list: gl }) => {
    const prov = srcProvince(gl[0]);
    const lows = cols.map((c) => { const v = gl.filter((s) => s.active !== false).map((s) => P.get(s.source_id)[c.name]).filter(num).map(Number); return v.length > 1 ? Math.min(...v) : null; });
    const mv = cols.map((c, i) => { const o = links[i] && meetOf(MP, links[i]); return o && o[prov] ? o[prov] : null; });
    const meetRow = mv.some(Boolean) ? `<tr class="sv-meet"><td class="sv-first">ราคามติ จ.${esc(prov)} <span class="small">(${esc(uniq(mv.filter(Boolean).map((m) => m.src + ' ' + thDate(m.date))).join(', '))})</span></td>${mv.map((m, i) => `<td class="r num${sepOf(i)}">${m ? f2(m.price) : ''}</td>`).join('')}</tr>` : '';
    const row = (s) => {
      const p = P.get(s.source_id), warn = /ปิด|ไม่ผลิต|ไม่มี|ไม่ให้|รอ|เลิก/.test(s.note || '');
      return `<tr class="${s.active === false ? 'sv-closed' : ''}"><td class="sv-first">
        ${edit ? `<button class="sv-nm" data-src="${esc(s.source_id)}" title="แก้ไขแหล่ง / พิกัด">${esc(s.name)}</button>` : `<b>${esc(s.name)}</b>`}${s.active === false ? ' <span class="tag">ปิด</span>' : ''}
        <span class="faint small" style="display:block">${hasLL(s) ? `<a href="https://www.google.com/maps/search/?api=1&query=${Number(s.lat)},${Number(s.lng)}" target="_blank" rel="noopener" title="เปิดพิกัดใน Google Maps">${icon('pin', 12)}</a> ` : '<span class="tag red" style="height:18px;font-size:10px">ไม่มีพิกัด</span> '}${esc(s.location || s.address || '')}${s.price_date && dates.length > 1 ? ' • ราคา ' + thDate(s.price_date) : ''}</span>
        ${s.note ? `<span class="small" style="display:block;${warn ? 'color:#B25000' : 'color:var(--faint)'}">${esc(s.note)}</span>` : ''}</td>
        ${cols.map((c, i) => {
          const v = p[c.name], m = mv[i];
          if (ui.edit) return `<td class="r${sepOf(i)}"><input class="inp num" data-s="${esc(s.source_id)}" data-i="${esc(c.name)}" value="${esc(num(v) ? v : '')}" inputmode="decimal"></td>`;
          const low = lows[i] !== null && num(v) && Number(v) === lows[i];
          const tip = num(v) && m ? `ราคามติ ${f2(m.price)} • ต่าง ${Number(v) - m.price >= 0 ? '+' : ''}${f2(Number(v) - m.price)}` : '';
          return `<td class="r num${sepOf(i)}" style="${low ? 'color:#0058B0;font-weight:700' : ''}" ${tip ? `title="${esc(tip)}"` : ''}>${num(v) ? f2(v) : '<span class="faint">—</span>'}</td>`;
        }).join('')}</tr>`;
    };
    return `<tr class="sv-grp"><td class="sv-first">${esc(groupLabel(k, gl))} <span class="faint small">${gl.length} แหล่ง</span></td><td colspan="${cols.length}"></td></tr>${meetRow}${gl.map(row).join('')}`;
  }).join('');

  main.innerHTML = `${head}
  <div class="page-head"><div class="t"><h1>ราคาสืบจากแหล่ง <span class="h-sub">${esc(KIND_LABEL[kind])}</span></h1><span class="muted small">ราคาที่ไปสืบจากแหล่งวัสดุจริง${dates.length ? ` ณ ${dates.length > 1 ? thDate(dates[0]) + ' – ' + thDate(dates[dates.length - 1]) : thDate(dates[0])}` : ''}</span>
      ${hint(['ราคาไม่รวม VAT และค่าขนส่ง', 'เป็นคนละชุดกับหน้า "วัสดุจากแหล่ง" ซึ่งเป็นราคาตามมติที่ประชุม', 'ตัวเลข<b style="color:#0058B0">สีน้ำเงิน</b>คือราคาที่ถูกที่สุดในแขวง', '<span style="background:var(--gold-soft);color:var(--gold-ink);padding:0 4px;border-radius:4px">แถวสีเหลือง</span>คือราคามติของจังหวัดนั้น ชี้ที่ราคาเพื่อดูส่วนต่าง'])}</div>
    <a class="btn" href="#/check/source">${icon('pin', 16)}เทียบระยะทาง</a></div>
  <div class="row wrap stamps">${last ? stamp(last.updated_at, { by: last.updated_by }) : stamp('')}</div>
  <div class="row wrap" style="gap:8px;align-items:center">
    <div class="seg-ctl" id="sv-kind">${SRC_KINDS.map((k) => `<button data-k="${esc(k)}" class="${k === kind ? 'on' : ''}">${esc(KIND_LABEL[k])} ${cnt(k)}</button>`).join('')}</div>
    <span class="grow"></span>
    ${edit && !ui.edit ? `<button class="btn sm pri" id="sv-edit">แก้ไขราคาในตาราง</button><label class="btn sm">${icon('up', 14)}นำเข้าจาก Excel<input type="file" id="sv-imp" accept=".xlsx,.xls" hidden></label><button class="btn sm" id="sv-add">${icon('plus', 14)}เพิ่มแหล่ง</button>` : ''}
    ${!ui.edit ? `<button class="btn sm" id="sv-items">รายการวัสดุ</button><button class="btn sm" id="sv-x">${icon('download', 14)}ส่งออก Excel</button>` : ''}
  </div>
  ${ui.edit ? `<div class="note row wrap" style="gap:10px;align-items:flex-end;margin:0"><span class="grow"><b>โหมดแก้ไขราคา</b> — แก้ตัวเลขในช่องได้เลย (ช่องว่าง = ไม่มีราคา) แล้วกดบันทึก • แหล่งที่แก้จะใช้วันที่ด้านขวาเป็น "ราคา ณ วันที่"</span>
      <label class="f" style="flex:0 0 160px">ราคา ณ วันที่<input class="inp" type="date" id="sv-d" value="${esc(iso(today()))}"></label>
      <button class="btn" id="sv-cancel">ยกเลิก</button><button class="btn pri" id="sv-save">บันทึกราคา</button></div>` : ''}
  <div class="row wrap" style="gap:6px;align-items:center">
    <button class="chip ${!ui.area ? 'on' : ''}" data-ar="">ทุกแขวง</button>${areas.map((a) => `<button class="chip ${ui.area === a ? 'on' : ''}" data-ar="${esc(a)}">${esc(a)}</button>`).join('')}
    <input class="inp" id="sv-q" value="${esc(ui.q || '')}" placeholder="ค้นชื่อแหล่ง / ที่ตั้ง" style="flex:0 1 220px;height:34px;margin-left:auto">
    <label class="row small" style="gap:6px;cursor:pointer"><input type="checkbox" id="sv-all" ${ui.all ? 'checked' : ''}> รวมแหล่งที่ปิด</label>
  </div>
  ${!ofKind.length ? empty(edit ? `ยังไม่มี${KIND_LABEL[kind]} — กด "นำเข้าจาก Excel" (ตารางสรุปแหล่งวัสดุ สทล.2) หรือ "เพิ่มแหล่ง"` : `ยังไม่มีข้อมูล${KIND_LABEL[kind]}`)
    : !list.length ? empty('ไม่พบแหล่งตามที่กรอง')
    : !cols.length ? empty('แหล่งเหล่านี้ยังไม่มีราคา' + (edit ? ' — กด "แก้ไขราคาในตาราง"' : ''))
    : `<section class="card flush scroll-x"><table class="tbl svtbl"><thead>${headRows}</thead><tbody>${body}</tbody></table></section>`}
  ${edit && srcItems(kind).some((i) => i.extra) ? `<div class="note grey">${srcItems(kind).every((i) => i.extra) ? 'ยังไม่มีบัญชีรายการวัสดุของหมวดนี้ — กด "รายการวัสดุ" แล้วกดบันทึก เพื่อสร้างจากหัวตารางที่มีอยู่ (จัดลำดับ / ผูกราคามติได้ในหน้าเดียวกัน)' : `มีชื่อรายการที่ยังไม่อยู่ในบัญชีรายการวัสดุ: ${srcItems(kind).filter((i) => i.extra).map((i) => esc(i.name)).join(', ')} — กด "รายการวัสดุ" เพื่อเพิ่มเข้าบัญชี หรือเปลี่ยนชื่อให้ตรงกับรายการเดิม`}</div>` : ''}`;

  const redraw = () => surveyView(main, head);
  on(main, '#sv-kind button', 'click', (e, b) => { if (ui.edit) return toast('บันทึกหรือยกเลิกการแก้ไขก่อนเปลี่ยนหมวด', 'err'); ui.kind = b.dataset.k; ui.area = ''; redraw(); });
  on(main, '[data-ar]', 'click', (e, b) => { ui.area = b.dataset.ar; redraw(); });
  $('#sv-q').onchange = (e) => { ui.q = e.target.value; redraw(); };
  $('#sv-all').onchange = (e) => { ui.all = e.target.checked; redraw(); };
  const cat = () => materialCatalog();
  on(main, '[data-src]', 'click', (e, b) => sourceForm(all.find((s) => s.source_id === b.dataset.src), cat(), redraw));
  if ($('#sv-add')) $('#sv-add').onclick = () => { S.ui.src = S.ui.src || {}; S.ui.src.kind = kind; sourceForm(null, cat(), redraw); };
  if ($('#sv-imp')) $('#sv-imp').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importDialog(f, redraw); };
  if ($('#sv-items')) $('#sv-items').onclick = () => itemsDialog(kind, redraw);
  if ($('#sv-x')) $('#sv-x').onclick = () => exportBook();
  if ($('#sv-edit')) $('#sv-edit').onclick = () => { ui.edit = true; redraw(); };
  if ($('#sv-cancel')) $('#sv-cancel').onclick = () => { ui.edit = false; redraw(); };
  if ($('#sv-save')) $('#sv-save').onclick = async (e) => {
    const pd = $('#sv-d').value, ch = new Map();
    for (const el of $$('[data-s]', main)) {
      const v = el.value.trim().replace(/,/g, ''), old = P.get(el.dataset.s)[el.dataset.i];
      if (v && !(num(v) && Number(v) >= 0)) { el.focus(); return toast(`ราคา "${el.value}" ไม่ใช่ตัวเลข`, 'err'); }
      if ((v === '' ? '' : Number(v)) === (num(old) ? Number(old) : '')) continue;
      const m = ch.get(el.dataset.s) || ch.set(el.dataset.s, {}).get(el.dataset.s); m[el.dataset.i] = v === '' ? null : Number(v);
    }
    if (!ch.size) { ui.edit = false; return redraw(); }
    const rows = [...ch].map(([sid, m]) => {
      const s = all.find((x) => x.source_id === sid), cur = srcPrices(s).filter((p) => !(p.item in m));
      Object.keys(m).forEach((it) => { if (m[it] !== null) cur.push({ item: it, price: m[it], unit: (srcItems(kind).find((i) => i.name === it) || {}).unit || UNIT(kind) }); });
      const order = srcItems(kind).map((i) => i.name); cur.sort((a, b) => order.indexOf(a.item) - order.indexOf(b.item));
      return { source_id: sid, kind: s.kind, name: s.name, prices: cur, price_date: pd || s.price_date || '' };
    });
    busy(e.currentTarget);
    try {
      for (let i = 0; i < rows.length; i += 40) { const r = await call('saveMatSources', { sources: rows.slice(i, i + 40) }); mergeSources(r.sources, r.items); }
      ui.edit = false; toast(`บันทึกราคา ${rows.length} แหล่งแล้ว`); redraw();
    } catch (x) { toast(x.message, 'err'); busy(e.currentTarget, false); }
  };
}
/** ราคามติของรายการ (เทียบชื่อแบบเดียวกับ prices.js: ไม่สนช่องว่าง / เครื่องหมายคำพูด) */
function meetOf(MP, name) {
  const k = String(name ?? '').replace(/ํา/g, 'ำ').replace(/[″”“'`]/g, '"').replace(/\s+/g, '').toLowerCase();
  return MP[k] || null;
}
function mergeSources(list, items) {
  if (items) S.db.MatSourceItems = items;
  const ids = new Set((list || []).map((x) => x.source_id));
  S.db.MatSources = (S.db.MatSources || []).filter((x) => !ids.has(x.source_id)).concat(list || []);
}

/* ---------- บัญชีรายการวัสดุ: เพิ่ม / เปลี่ยนชื่อ / หน่วย / ลำดับ / เทียบราคามติ / ปิดใช้ ---------- */
function itemsDialog(kind, redraw) {
  const edit = canPrice();
  const used = (name) => (S.db.MatSources || []).filter((s) => s.kind === kind && srcPrices(s).some((p) => p.item === name)).length;
  const fresh = () => srcItems(kind).map((i) => ({ ...i, orig: i.name }));
  let rows = fresh();
  const mn = kind === 'ท่อ คสล.' ? [] : meetNames();
  const draw = (dlg) => {
    const box = $('#it-body', dlg);
    box.innerHTML = `<table class="tbl"><thead><tr><th></th><th>ชื่อรายการ</th><th>หน่วย</th>${mn.length ? '<th>เทียบกับราคามติ</th>' : ''}<th class="c">เปิดใช้</th><th class="r">มีราคา</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>
      ${rows.map((r, i) => `<tr${r.active ? '' : ' style="opacity:.55"'}>
        <td style="white-space:nowrap">${edit ? `<button class="icon-btn sm" data-up="${i}" ${i ? '' : 'disabled'} aria-label="เลื่อนขึ้น">▲</button><button class="icon-btn sm" data-dn="${i}" ${i < rows.length - 1 ? '' : 'disabled'} aria-label="เลื่อนลง">▼</button>` : i + 1}</td>
        <td>${edit ? `<input class="inp" data-f="name" data-r="${i}" value="${esc(r.name)}" style="min-width:220px;height:34px">` : esc(r.name)}${r.extra ? ' <span class="tag gold">ยังไม่อยู่ในบัญชี</span>' : ''}${r.orig && r.name.trim() !== r.orig ? `<br><span class="faint small">เดิม: ${esc(r.orig)} — ราคาทุกแหล่งจะเปลี่ยนชื่อตาม</span>` : ''}</td>
        <td>${edit ? `<input class="inp" data-f="unit" data-r="${i}" value="${esc(r.unit || '')}" style="width:70px;height:34px">` : esc(r.unit || '')}</td>
        ${mn.length ? `<td>${edit ? `<select class="inp" data-f="link" data-r="${i}" style="height:34px;min-width:180px"><option value="" ${!r.link ? 'selected' : ''}>อัตโนมัติ${meetLink({ ...r, link: '' }, true) ? ' (' + esc(meetLink({ ...r, link: '' }, true)) + ')' : ' (ไม่เทียบ)'}</option>${mn.map((n) => `<option ${r.link === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="-" ${r.link === '-' ? 'selected' : ''}>ไม่เทียบ</option></select>` : esc(meetLink(r) || '—')}</td>` : ''}
        <td class="c"><input type="checkbox" data-f="active" data-r="${i}" ${r.active ? 'checked' : ''} ${edit ? '' : 'disabled'}></td>
        <td class="r num">${r.orig ? used(r.orig) : ''}</td>
        ${edit ? `<td>${r.orig ? `<button class="icon-btn sm" data-del="${i}" aria-label="ลบรายการ">${icon('x', 14)}</button>` : `<button class="icon-btn sm" data-rm="${i}" aria-label="ลบแถว">${icon('x', 14)}</button>`}</td>` : ''}</tr>`).join('')}
    </tbody></table>`;
    $$('[data-f]', box).forEach((el) => (el.onchange = () => { const r = rows[el.dataset.r]; r[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; if (el.dataset.f === 'name') draw(dlg); }));
    $$('[data-up],[data-dn]', box).forEach((b) => (b.onclick = () => { const i = Number(b.dataset.up ?? b.dataset.dn), j = b.dataset.up !== undefined ? i - 1 : i + 1; [rows[i], rows[j]] = [rows[j], rows[i]]; draw(dlg); }));
    $$('[data-rm]', box).forEach((b) => (b.onclick = () => { rows.splice(Number(b.dataset.rm), 1); draw(dlg); }));
    $$('[data-del]', box).forEach((b) => (b.onclick = async () => {
      const r = rows[Number(b.dataset.del)], n = used(r.orig);
      if (!r.item_id) {   // ยังไม่อยู่ในบัญชี: ลบ = ลบราคานี้ออกจากทุกแหล่ง
        if (!confirm(`ลบราคา "${r.orig}" ออกจาก ${n} แหล่ง?`)) return;
        const list = (S.db.MatSources || []).filter((s) => s.kind === kind && srcPrices(s).some((p) => p.item === r.orig)).map((s) => ({ source_id: s.source_id, kind: s.kind, name: s.name, prices: srcPrices(s).filter((p) => p.item !== r.orig) }));
        try { const x = await call('saveMatSources', { sources: list }); mergeSources(x.sources, x.items); rows.splice(Number(b.dataset.del), 1); draw(dlg); redraw(); } catch (x) { toast(x.message, 'err'); }
        return;
      }
      if (!confirm(n ? `"${r.orig}" มีราคาอยู่ใน ${n} แหล่ง\nลบรายการนี้และลบราคานี้ออกจากทุกแหล่ง?\n(ถ้าแค่ไม่อยากแสดง ให้เอาเครื่องหมาย "เปิดใช้" ออกแทน)` : `ลบรายการ "${r.orig}"?`)) return;
      try {
        const x = await call('deleteMatSourceItem', { item_id: r.item_id, purge: n > 0 });
        S.db.MatSourceItems = (S.db.MatSourceItems || []).filter((i) => i.item_id !== r.item_id); mergeSources(x.sources);
        rows.splice(Number(b.dataset.del), 1); draw(dlg); redraw();
      } catch (x) { toast(x.message, 'err'); }
    }));
  };
  modal(`${modalHead('รายการวัสดุ • ' + KIND_LABEL[kind], 'ลำดับ = ลำดับคอลัมน์ในตาราง • เปลี่ยนชื่อ = ชื่อในราคาทุกแหล่งเปลี่ยนตาม • ปิดใช้ = ซ่อนคอลัมน์ (ราคายังอยู่) • นำเข้า Excel ที่มีชื่อใหม่ ระบบเพิ่มต่อท้ายให้เอง')}
    <div id="it-body" class="scroll-x" style="max-height:56vh;overflow-y:auto"></div>
    ${edit ? `<button class="btn sm" id="it-add" style="align-self:flex-start">${icon('plus', 14)}เพิ่มรายการ</button>` : ''}
    <span class="err" id="it-err"></span>
    <div class="dlg-foot"><button class="btn" data-dismiss>${edit ? 'ยกเลิก' : 'ปิด'}</button>${edit ? '<button class="btn pri" id="it-save">บันทึก</button>' : ''}</div>`, {
    wide: true,
    onMount: (dlg) => {
      draw(dlg);
      if (!edit) return;
      $('#it-add', dlg).onclick = () => { rows.push({ kind, name: '', unit: UNIT(kind), link: '', active: true, orig: '' }); draw(dlg); $$('[data-f="name"]', dlg).pop().focus(); };
      $('#it-save', dlg).onclick = async (e) => {
        const err = (m) => ($('#it-err', dlg).textContent = m);
        const clean = rows.map((r) => ({ ...r, name: String(r.name || '').replace(/\s+/g, ' ').trim() })).filter((r) => r.name || r.item_id);
        const empty_ = clean.find((r) => !r.name); if (empty_) return err('ชื่อรายการว่าง: ' + (empty_.orig || ''));
        const dup = clean.find((r, i) => clean.findIndex((x) => x.name === r.name) !== i); if (dup) return err(`ชื่อ "${dup.name}" ซ้ำ`);
        const items = clean.map((r, i) => {
          const o = { kind, name: r.name, unit: String(r.unit || '').trim(), link: r.link || '', sort: i + 1, active: !!r.active };
          if (r.item_id) o.item_id = r.item_id;
          return o;
        });
        busy(e.currentTarget);
        try {
          // รายการที่ยังไม่อยู่ในบัญชีแต่ถูกเปลี่ยนชื่อ: เปลี่ยนชื่อในราคาของแหล่งก่อน (รายการในบัญชี เซิร์ฟเวอร์เปลี่ยนให้เอง)
          const ren = new Map(clean.filter((r) => !r.item_id && r.orig && r.orig !== r.name).map((r) => [r.orig, r.name]));
          if (ren.size) {
            const list = (S.db.MatSources || []).filter((s) => s.kind === kind && srcPrices(s).some((p) => ren.has(p.item)))
              .map((s) => ({ source_id: s.source_id, kind: s.kind, name: s.name, prices: srcPrices(s).map((p) => (ren.has(p.item) ? { ...p, item: ren.get(p.item) } : p)) }));
            if (list.length) mergeSources((await call('saveMatSources', { sources: list })).sources);
          }
          const x = await call('saveMatSourceItems', { items });
          S.db.MatSourceItems = x.items; mergeSources(x.sources);
          closeModal(); toast('บันทึกรายการวัสดุแล้ว'); redraw();
        } catch (x) { err(x.message); busy(e.currentTarget, false); }
      };
    }
  });
}

/* ---------- ส่งออกเป็น Excel แบบตาราง สทล.2 (ชีตละหมวด) ---------- */
async function exportBook() {
  try { await loadXLSX(); } catch (e) { return toast(e.message, 'err'); }
  const wb = XLSX.utils.book_new();
  SRC_KINDS.forEach((k) => {
    const ss = (S.db.MatSources || []).filter((s) => s.kind === k); if (!ss.length) return;
    const its = srcItems(k).filter((i) => i.active);
    const aoa = [['แขวง', 'ชื่อแหล่งวัสดุ', 'ที่ตั้ง', 'ที่อยู่', 'ละติจูด', 'ลองจิจูด'].concat(its.map((i) => i.name), ['ราคา ณ วันที่', 'หมายเหตุ', 'สถานะ'])];
    ss.forEach((s) => { const p = Object.fromEntries(srcPrices(s).map((x) => [x.item, x.price])); aoa.push([groupKey(s), s.name, s.location, s.address, s.lat, s.lng].concat(its.map((i) => (num(p[i.name]) ? Number(p[i.name]) : '')), [s.price_date, s.note, s.active === false ? 'ปิด' : 'เปิด'])); });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), KIND_LABEL[k].replace(/[\\/?*[\]:]/g, '-').slice(0, 31));
  });
  XLSX.writeFile(wb, `ราคาสืบจากแหล่ง ${iso(today())}.xlsx`);
}
