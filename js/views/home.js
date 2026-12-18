// ===== หน้าแรก / Dashboard =====
import { S, plans, planYears, defaultYear, units, offices, statuses, procStatuses, planStatuses, PLAN_GROUPS, isGuest, myOpenOrders, attendeesOf, currentFY, orderDone, assigneesOf, isKh, myUnit, syncAt } from '../store.js';
import { esc, $, on, mil, money, thDate, toDate, today, daysBetween, TH_DOW, loadXLSX, truthy } from '../util.js';
/** ชื่อเล่น/ชื่อต้นสำหรับคำทักทาย (ตัดคำนำหน้า) • ชื่อในวงเล็บเหลี่ยมของบัญชีสาธิตใช้ทั้งชื่อ */
const firstName = (n) => { const s = String(n || '').trim().replace(/^(นาย|นางสาว|นาง|น\.ส\.)\s*/, ''); return s.startsWith('[') ? s.replace(/[\[\]]/g, '') : s.split(/\s+/)[0]; };
import { chart } from '../charts.js';
import { officeHTML, summaryHTML, heatHTML, pendingHTML, imageDialog, uLabel, MODES, progOptions, defaultProg, seriesFor, codeFor, progOf, tally, colsFor } from '../report.js';
import { modal, modalHead, avatarStack, icon, toast, stamp } from '../ui.js';

const ui = { year: null, type: 'office', mode: 'plan', measure: 'count', prog: '', unit: 'all', office: 'all', cb: null };
// จำมุมมองล่าสุดของหน้าแรก (ตาราง/กราฟ • แสดงสถานะแบบไหน • นับจำนวน/งบ • ความก้าวหน้านับจาก)
const VIEW_KEY = 'home-view';
try { const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null'); if (v) ['type', 'mode', 'measure', 'prog'].forEach((k) => { if (typeof v[k] === 'string' && v[k]) ui[k] = v[k]; }); } catch (e) {}
const saveView = () => { try { localStorage.setItem(VIEW_KEY, JSON.stringify({ type: ui.type, mode: ui.mode, measure: ui.measure, prog: ui.prog })); } catch (e) {} };
// มุมมองสถานะแผน: ตาราง (รายงาน) + กราฟ
const VIEWS_T = [['office', 'ตารางแยกสำนัก'], ['sum', 'ตารางสรุป'], ['heat', 'ตารางสี'], ['pending', 'แผนค้าง']];
const VIEWS_C = [['stack', 'แท่งแนวนอน'], ['col', 'แท่งแนวตั้ง'], ['donut', 'วงกลม'], ['prog', '% ส่งแล้ว']];
const cbDefault = () => ({ metric: 'budget', group: 'unit', split: 'year', type: 'col', years: Object.fromEntries(planYears().map((y) => [y, true])), unit: 'all', office: 'all', status: 'all' });

/** Dashboard แผนงาน (เดิมคือหน้าแรก): KPI + รายงานสถานะ (ตาราง/กราฟ) + สร้างกราฟเอง */
export function dashboard(main, arg, app) {
  if (!ui.year || !planYears().includes(ui.year)) ui.year = defaultYear();
  if (!ui.cb) ui.cb = cbDefault();
  if (!VIEWS_T.concat(VIEWS_C).some((v) => v[0] === ui.type)) ui.type = 'office';
  const years = planYears(), fy = currentFY();
  const all = plans(), yearPlans = all.filter((p) => p.fiscal_year === ui.year);
  const set = yearPlans.filter((p) => (ui.unit === 'all' || p.unit === ui.unit) && (ui.office === 'all' || p.office === ui.office));
  const ST = statuses(), money_ = ui.measure === 'budget';
  const sum = (l, f) => l.reduce((a, p) => a + f(p), 0);
  const grp = (g) => set.filter((p) => p.pg === g);
  if (!progOptions(ui.mode).some((c) => c.k === ui.prog)) ui.prog = defaultProg(ui.mode);
  const PS = procStatuses(), lastProc = PS[PS.length - 1], inProc = set.filter((p) => p.proc), signed = lastProc ? set.filter((p) => p.status === lastProc.status_code) : [];
  const late = yearPlans.filter((p) => p.late);
  const lateBy = {}; late.forEach((p) => (lateBy[p.unit] = (lateBy[p.unit] || 0) + 1));

  const mobile = window.innerWidth <= 860, isTable = VIEWS_T.some((t) => t[0] === ui.type);
  main.innerHTML = `
  <div class="page-head home-head">
    <div class="t"><h1>Dashboard แผนงาน <span class="h-sub">ปีงบ ${ui.year}</span></h1><span class="muted small">สถานะแผนของทุกแขวงและเขต ดูเป็นตารางหรือกราฟ และสร้างกราฟเปรียบเทียบเองได้</span></div>
    <label class="row small muted" style="background:var(--card);border:1px solid var(--line);border-radius:10px;padding:0 4px 0 12px;height:36px">ปีงบประมาณ
      <select id="h-year" class="inp" style="height:28px;width:auto;border:0;border-radius:7px;background:var(--accent-soft);color:var(--accent-ink);font-weight:600">${years.length ? years.map((y) => `<option value="${y}" ${y === ui.year ? 'selected' : ''}>${y}${y === fy ? ' (ปัจจุบัน)' : ''}</option>`).join('') : `<option>${fy}</option>`}</select></label>
    <button class="btn" id="h-img" title="ส่งออกสถานะเป็นภาพ" aria-label="ส่งออกสถานะเป็นภาพ">${icon('image', 16)}ส่งออกเป็นภาพ</button>
    <button class="btn" id="h-export" title="ส่งออก Excel" aria-label="ส่งออก Excel">${icon('download', 16)}ส่งออก Excel</button>
  </div>
  ${ui.year < fy ? `<div class="note grey">ปีงบ ${ui.year} ปิดแล้ว — ดูและส่งออกได้ แก้ไขได้เฉพาะผู้ดูแลระบบ</div>` : ''}
  ${!years.length ? `<div class="empty">ยังไม่มีแผนในทะเบียน — เริ่มจากหน้าทะเบียนแผน (ลงทะเบียน หรือ นำเข้าจาก Excel)</div>` : ''}
  <section class="kpis">
    ${kpi('แผนทั้งหมด', set.length, mil(sum(set, (p) => p.budget)) + ' ลบ.', 'var(--card)', 'var(--ink)')}
    ${kpi('ยังไม่ส่ง', grp('ยังไม่ส่ง').length, mil(sum(grp('ยังไม่ส่ง'), (p) => p.budget)) + ' ลบ.', 'var(--card)', '#6E6E73')}
    ${kpi('ส่งแล้ว', set.filter((p) => p.sent).length, 'จาก ' + set.length + ' แผน', 'var(--card)', '#0058B0')}
    ${kpi('ส่งกรมแล้ว', grp('ส่งกรมแล้ว').length + grp('กรมเห็นชอบ').length, mil(sum(grp('ส่งกรมแล้ว').concat(grp('กรมเห็นชอบ')), (p) => p.budget)) + ' ลบ.', 'var(--card)', '#0E7490')}
    ${kpi('กรมเห็นชอบ', grp('กรมเห็นชอบ').length, mil(sum(grp('กรมเห็นชอบ'), (p) => p.budget)) + ' ลบ.', 'var(--card)', '#1F7A3A')}
    ${PS.length ? kpi('จัดซื้อจัดจ้าง', inProc.length, (lastProc ? lastProc.name + ' ' + signed.length : '') + ' • ' + mil(sum(signed, (p) => p.budget)) + ' ลบ.', 'var(--card)', '#6E3FA3') : ''}
  </section>
  <section class="card col" style="gap:12px" id="h-main">
    <div class="row wrap"><h2 class="grow" style="margin:0">สถานะแผน<span class="muted" style="font-weight:400"> ${esc(ui.unit === 'all' ? 'ทั้งเขต' : uLabel(ui.unit))}${ui.office === 'all' ? '' : ' · ' + esc(ui.office)}</span></h2>
      <button class="btn sm" id="h-img2">${icon('image', 14)}ส่งออกเป็นภาพ</button></div>
    ${PS.length ? `<div class="row wrap small"><span class="muted">แสดง</span><div class="seg-ctl" id="h-mode">${Object.entries(MODES).map(([k, l]) => `<button data-v="${k}" class="${ui.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>` : ''}
    <label class="row small h-views"><span class="muted">มุมมอง</span><select class="inp" id="h-type" style="height:34px;width:auto"><optgroup label="ตาราง">${VIEWS_T.map((t) => `<option value="${t[0]}" ${ui.type === t[0] ? 'selected' : ''}>${t[1]}</option>`).join('')}</optgroup><optgroup label="กราฟ">${VIEWS_C.map((t) => `<option value="${t[0]}" ${ui.type === t[0] ? 'selected' : ''}>กราฟ${t[0] === 'prog' ? ' ' : ''}${t[1]}</option>`).join('')}</optgroup></select></label>
    <div class="row wrap small h-filt">
      <label class="row muted">หน่วยงาน <select class="inp" id="h-unit" style="height:38px;width:auto"><option value="all">ทั้งเขต</option>${units().map((u) => `<option value="${esc(u.name)}" ${u.name === ui.unit ? 'selected' : ''}>${esc(uLabel(u.name))}</option>`).join('')}</select></label>
      <label class="row muted">สำนัก <select class="inp" id="h-office" style="height:38px;width:auto"><option value="all">ทุกสำนัก</option>${offices().map((o) => `<option ${o.short === ui.office ? 'selected' : ''}>${esc(o.short)}</option>`).join('')}</select></label>
      ${isTable || ui.type === 'prog' ? `<label class="row muted right">ความก้าวหน้านับจาก <select class="inp" id="h-prog" style="height:38px;width:auto">${progOptions(ui.mode).map((c) => `<option value="${c.k}" ${c.k === ui.prog ? 'selected' : ''}>${esc(c.l)}</option>`).join('')}</select></label>`
        : `<div class="seg-ctl right" id="h-measure">${[['count', 'จำนวนแผน'], ['budget', 'งบประมาณ']].map((t) => `<button data-v="${t[0]}" class="${ui.measure === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>`}
    </div>
    <div id="h-chart"></div>
    <span class="faint">${isTable ? 'ตัวเลขสะสม: แผนที่ส่งกรมแล้วนับรวมใน "ส่งแผนแล้ว" ด้วย • คลิกแถวหน่วยงานเพื่อดูแยกสำนัก' : 'ชี้/แตะที่กราฟเพื่อดูตัวเลข • คลิกหน่วยงานเพื่อดูกราฟย่อยแยกสำนัก • แผนของเขตนับ "ส่งแล้ว" เมื่อส่งกรม'}</span>
  </section>
  ${mobile ? `<details class="card" id="h-bd" ${ui.bopen ? 'open' : ''}><summary class="hb-sum"><b>เปรียบเทียบทั้งเขต • สร้างกราฟเอง</b><span class="faint">แตะเพื่อเปิด</span></summary><section class="col" style="gap:14px;margin-top:12px" id="h-builder"></section></details>`
    : '<section class="card col" style="gap:14px" id="h-builder"></section>'}`;
  if ($('#h-bd')) $('#h-bd').ontoggle = () => (ui.bopen = $('#h-bd').open);

  // ----- กราฟหลัก -----
  const byUnit = ui.unit === 'all';
  const keys = byUnit ? units().map((u) => u.name) : offices().map((o) => o.short);
  const SR = seriesFor(ui.mode);
  const cats = keys.map((k) => {
    const l = set.filter((p) => (byUnit ? p.unit === k : p.office === k));
    if (!l.length) return null;
    const vals = SR.map((s) => { const x = l.filter((p) => codeFor(p, ui.mode) === s.code); return money_ ? sum(x, (p) => p.budget) / 1e6 : x.length; });
    const pr = progOf(l, ui);
    return { key: k, label: byUnit ? uLabel(k) : k, values: ui.type === 'prog' ? [(pr.v / l.length) * 100] : vals, sub: pr.v + '/' + l.length + ' แผน',
      tips: ui.type === 'prog' ? [pr.label + ' ' + pr.v + ' จาก ' + l.length + ' แผน'] : SR.map((s) => { const x = l.filter((p) => codeFor(p, ui.mode) === s.code); return `${x.length} แผน • ${mil(sum(x, (p) => p.budget))} ลบ.`; }) };
  }).filter(Boolean);
  const type = ui.type === 'stack' ? 'hbar' : ui.type;
  if (isTable) $('#h-chart').innerHTML = (ui.type === 'office' ? officeHTML : ui.type === 'sum' ? summaryHTML : ui.type === 'heat' ? heatHTML : pendingHTML)(set, ui);
  else if (ui.type === 'donut') {
    const dcats = SR.map((s) => { const x = set.filter((p) => codeFor(p, ui.mode) === s.code); return { key: s.code, label: s.name, color: s.color, values: [money_ ? sum(x, (p) => p.budget) / 1e6 : x.length] }; }).filter((c) => c.values[0] > 0);
    $('#h-chart').innerHTML = chart({ cats: dcats, series: [{ label: '', color: '' }], type: 'donut', fmt: (v) => (money_ ? v.toFixed(1) : String(Math.round(v))), unit: money_ ? 'ลบ.' : 'แผน' });
  } else {
    $('#h-chart').innerHTML = chart({ cats, series: ui.type === 'prog' ? [{ label: '% ' + progOf([], ui).label, color: '#0071E3' }] : SR.map((s) => ({ label: s.name, color: s.color })), type, unit: ui.type === 'prog' ? '%' : money_ ? 'ลบ.' : 'แผน', fmt: (v) => (money_ ? v.toFixed(1) : String(Math.round(v))), onCat: byUnit });
  }
  on(main, '#h-chart [data-cat]', 'click', (e, el) => drill(el.dataset.cat, yearPlans));

  builder($('#h-builder'), all, app);

  $('#h-year').onchange = (e) => { ui.year = Number(e.target.value); dashboard(main, arg, app); };
  $('#h-unit').onchange = (e) => { ui.unit = e.target.value; dashboard(main, arg, app); };
  $('#h-office').onchange = (e) => { ui.office = e.target.value; dashboard(main, arg, app); };
  $('#h-type').onchange = (e) => { ui.type = e.target.value; saveView(); dashboard(main, arg, app); };
  on(main, '#h-measure button', 'click', (e, b) => { ui.measure = b.dataset.v; saveView(); dashboard(main, arg, app); });
  on(main, '#h-mode button', 'click', (e, b) => { ui.mode = b.dataset.v; ui.prog = defaultProg(ui.mode); saveView(); dashboard(main, arg, app); });
  if ($('#h-prog')) $('#h-prog').onchange = (e) => { ui.prog = e.target.value; saveView(); dashboard(main, arg, app); };
  $('#h-export').onclick = () => exportYear(yearPlans);
  const img = () => imageDialog(set, { year: ui.year, filter: [ui.unit === 'all' ? '' : uLabel(ui.unit), ui.office === 'all' ? '' : ui.office].filter(Boolean).join(' • '), kind: { sum: 'summary', heat: 'heat', stack: 'bars', col: 'bars', donut: 'donut', prog: 'brief' }[ui.type] || 'office', mode: ui.mode, prog: ui.prog, measure: ui.measure });
  $('#h-img').onclick = img; $('#h-img2').onclick = img;
}

/** การ์ดส่วนตัวบนหน้าแรก: แผนเลยกำหนด • งานสั่งการ • ประชุม • ราคาน้ำมัน (สมาชิกแขวง = แผนของแขวงตัวเอง) */
function personal(side, yearPlans) {
  if (isKh()) {
    // สมาชิกแขวง: สรุปแผนของแขวงตัวเอง (ปีที่เลือก) + ราคาน้ำมัน — ไม่มีงานสั่งการ/ประชุม
    const mu = myUnit(), my = yearPlans.filter((p) => p.unit === mu), myLate = my.filter((p) => p.late).length;
    const fix = my.filter((p) => p.st && truthy(p.st.need_reason)).length, todo = my.filter((p) => p.pg === 'ยังไม่ส่ง').length;
    side.innerHTML = `
      <a class="card row" href="#/plans" style="color:var(--ink)"><span class="kpi" style="padding:0;background:none"><span class="v" style="color:var(--accent-ink)">${my.length}</span></span><span class="grow"><b>แผนของ${esc(uLabel(mu))} • ปีงบ ${ui.year}</b><br><span class="muted small">ยังไม่ส่ง ${todo}${fix ? ' • ต้องแก้ไข ' + fix : ''}${myLate ? ' • เลยกำหนด ' + myLate : ''} • ส่งแล้ว ${my.filter((p) => p.sent).length}</span></span>${icon('chev', 16)}</a>
      ${fix ? `<a class="note red" href="#/plans">${icon('warn')}<span class="grow"><b>มีแผนถูกส่งกลับให้แก้ไข ${fix} แผน</b><br>ดูเหตุผลได้ที่หน้ารายละเอียดแผนในทะเบียนแผน</span>${icon('chev', 16)}</a>` : ''}
      ${fuelCard()}`;
  }
  else {
    const mine = myOpenOrders(), t0 = today();
    const lateO = mine.filter((o) => toDate(o.due_date) < t0).length, nearO = mine.filter((o) => { const d = daysBetween(t0, o.due_date); return d >= 0 && d <= 3; }).length;
    const ups = S.db.Meetings.filter((m) => m.status !== 'cancelled' && toDate(m.date) >= t0).sort((a, b) => (a.date + a.start > b.date + b.start ? 1 : -1)).slice(0, 4);
    side.innerHTML = `
      <a class="card row" href="#/orders" style="color:var(--ink)"><span class="kpi" style="padding:0;background:none"><span class="v" style="color:var(--gold-ink)">${mine.length}</span></span><span class="grow"><b>งานสั่งการของคุณ</b><br><span class="muted small">ค้าง ${mine.length} งาน${lateO ? ' • เลยกำหนด ' + lateO : ''}${nearO ? ' • ใกล้กำหนด ' + nearO : ''}</span></span>${icon('chev', 16)}</a>
      <section class="card col" style="gap:8px"><div class="row"><h3 class="grow">ประชุมที่กำลังจะมาถึง</h3><a href="#/meetings" class="small">ดูปฏิทิน</a></div>
        ${ups.length ? ups.map((m) => { const d = toDate(m.date), mineM = attendeesOf(m.meeting_id).includes(S.user.user_id); return `<a href="#/meetings/${esc(m.meeting_id)}" class="row" style="color:var(--ink);padding:8px 0;border-top:1px solid var(--line2);align-items:flex-start"><span style="width:50px;border-radius:16px;background:${daysBetween(t0, d) === 0 ? 'var(--accent)' : 'var(--soft2)'};color:${daysBetween(t0, d) === 0 ? '#fff' : 'var(--ink)'};display:flex;flex-direction:column;align-items:center;padding:5px 0;flex-shrink:0"><span style="font-size:11px">${TH_DOW[d.getDay()].slice(0, 2)}.</span><b style="font-family:var(--head);font-size:19px;font-weight:500">${d.getDate()}</b></span><span class="col grow" style="gap:3px"><b class="small">${esc(m.title)}</b><span class="faint">${esc(m.start || '')} น. • ${esc(m.place || '')}</span>${avatarStack(attendeesOf(m.meeting_id), 24, 6)}${mineM ? '<span class="tag gold" style="align-self:flex-start">คุณต้องเข้า</span>' : ''}</span></a>`; }).join('') : '<span class="faint">ไม่มีประชุมที่กำลังจะมาถึง</span>'}
      </section>
      ${fuelCard()}`;
  }
}

/* ---------- หน้าแรก (2026-12-18, owner: กราฟสรุปสวย ๆ แบบเว็บ Apple • รายงานเต็มย้ายไป Dashboard) ---------- */
const RING_FALLBACK = { 'แขวงส่งแล้ว': '#0071E3', 'ส่งกรมแล้ว': '#30B0C7', 'กรมเห็นชอบ': '#34C759', 'ยังไม่ส่ง': '#C7C7CC' };
/** สีของกลุ่มสถานะ = สีสถานะแรกของกลุ่มนั้นในตั้งค่า (ชุดเดียวกับกราฟใน Dashboard) */
const gColor = (g) => (planStatuses().find((s) => s.dash_group === g) || {}).color || RING_FALLBACK[g] || '#8E8E93';
/** "เขต (3), แขวง 1 (2)" จากรายการแผน */
const uniqUnits = (l) => { const c = {}; l.forEach((p) => (c[p.unit] = (c[p.unit] || 0) + 1)); return Object.keys(c).map((k) => uLabel(k) + ' (' + c[k] + ')').join(', '); };
const pctOf = (v, n) => (n ? Math.round((v / n) * 100) : 0);
/* ---------- 2 ชุดซ้าย-ขวา: สถานะแผน | การจัดซื้อจัดจ้าง (owner 2026-12-18) • เลือกกราฟ โดนัท/แท่ง/วงแหวน • เลือก % ของขั้นไหน • นับแผน/งบ ---------- */
const SET_KEY = 'home-sets';
const setUi = { plan: { t: 'donut', k: '', m: 'count' }, proc: { t: 'donut', k: '', m: 'count' } };
try { const v = JSON.parse(localStorage.getItem(SET_KEY) || 'null'); if (v) ['plan', 'proc'].forEach((s) => v[s] && ['t', 'k', 'm'].forEach((k) => { if (typeof v[s][k] === 'string' && v[s][k]) setUi[s][k] = v[s][k]; })); } catch (e) {}
const saveSets = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(setUi)); } catch (e) {} };
const CHARTS = [['donut', 'โดนัท'], ['bar', 'แท่ง'], ['ring', 'วงแหวน']];

/** ข้อมูลของแต่ละชุด: segs = แบ่งตามสถานะล่าสุด (ใช้กับโดนัท) • cum = ถึงขั้นนี้แล้ว (สะสม ใช้กับแท่ง/วงแหวนและตัวเลข %) */
function setModel(kind, yearPlans) {
  if (kind === 'plan') {
    const G = { sent: 'แขวงส่งแล้ว', dept: 'ส่งกรมแล้ว', ok: 'กรมเห็นชอบ' };
    return { title: 'สถานะแผน', base: yearPlans, baseTxt: 'ทุกแผนในปีงบ', def: 'dept',
      segs: PLAN_GROUPS.map((g) => ({ name: g, color: gColor(g), list: yearPlans.filter((p) => p.pg === g) })),
      cum: colsFor('plan').filter((c) => G[c.k]).map((c) => ({ k: c.k, l: c.l, color: gColor(G[c.k]), f: c.f })) };
  }
  const base = yearPlans.filter((p) => p.pg === 'กรมเห็นชอบ'), PS = procStatuses();
  const cum = colsFor('proc').filter((c) => c.k.indexOf('p_') === 0).map((c) => ({ k: c.k, l: c.l, color: c.color, f: c.f }));
  return { title: 'การจัดซื้อจัดจ้าง', base, baseTxt: 'นับจากแผนที่กรมเห็นชอบแล้ว', def: cum.length ? cum[cum.length - 1].k : '',
    segs: [{ name: 'รอเริ่มจัดซื้อ', color: '#C7C7CC', list: base.filter((p) => !p.proc) }].concat(PS.map((s) => ({ name: s.name, color: s.color, list: base.filter((p) => p.status === s.status_code) }))), cum };
}

/** โดนัท: ชิ้น = สถานะล่าสุด • ชิ้นที่นับเข้า % ที่เลือกเป็นสีเต็ม ที่เหลือจาง */
function donutSVG(parts, tot, center, sub) {
  const R = 72, W = 26, C = 2 * Math.PI * R, shown = parts.filter((x) => x.v > 0), gap = shown.length > 1 ? 2.5 : 0;
  let acc = 0;
  const arcs = shown.map((x) => { const len = (x.v / tot) * C, dash = Math.max(0.6, len - gap), s = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${esc(x.color)}" stroke-width="${W}" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 100 100)" opacity="${x.on ? 1 : 0.28}" data-tip="${esc(x.tip)}"/>`; acc += len; return s; }).join('');
  return `<svg class="hx-donut" viewBox="0 0 200 200" role="img" aria-label="${esc(shown.map((x) => x.name + ' ' + x.txt).join(', '))}"><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--soft2)" stroke-width="${W}"/>${arcs}<text x="100" y="98" text-anchor="middle" class="hx-dc">${esc(center)}</text><text x="100" y="120" text-anchor="middle" class="hx-ds">${esc(sub)}</text></svg>`;
}
/** วงแหวนซ้อน (สะสม) • วงที่เลือกเป็นสีเต็ม */
function rings(items, sel) {
  const n = items.length, W = n <= 3 ? 15 : n <= 4 ? 13 : 10, step = W + (n <= 3 ? 5 : 4);
  return `<svg class="hx-rings" viewBox="0 0 200 200" role="img" aria-label="${esc(items.map((it) => it.l + ' ' + it.p + '%').join(', '))}">${items.map((it, i) => {
    const r = 90 - W / 2 - i * step, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, it.p) / 100), op = it.k === sel ? 1 : 0.5;
    return `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${esc(it.color)}" stroke-opacity=".14" stroke-width="${W}"/>
      <circle class="hx-arc" cx="100" cy="100" r="${r}" fill="none" stroke="${esc(it.color)}" stroke-width="${W}" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray="${c.toFixed(1)}" opacity="${op}" style="--c:${c.toFixed(1)};--o:${off.toFixed(1)};stroke-dashoffset:${off.toFixed(1)};animation-delay:${i * 100}ms" data-tip="${esc(it.l + '|' + it.txt)}" data-pick="${esc(it.k)}"/>`;
  }).join('')}</svg>`;
}

function drawSet(el, kind, yearPlans) {
  const M = setModel(kind, yearPlans), u = setUi[kind];
  if (!M.cum.some((c) => c.k === u.k)) u.k = M.def;
  const byB = u.m === 'budget', val = (l) => (byB ? l.reduce((a, p) => a + p.budget, 0) / 1e6 : l.length);
  const fmtV = (v) => (byB ? v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : String(Math.round(v)));
  const unitTxt = byB ? 'ล้านบาท' : 'แผน', tot = val(M.base), sel = M.cum.find((c) => c.k === u.k) || M.cum[0];
  const cum = M.cum.map((c) => { const l = M.base.filter(c.f), v = val(l), p = tot ? Math.round((v / tot) * 100) : 0; return { ...c, v, p, n: l.length, txt: `${fmtV(v)} จาก ${fmtV(tot)} ${unitTxt} (${p}%)` }; });
  const S_ = cum.find((c) => c.k === (sel && sel.k)) || { v: 0, p: 0, l: '' };
  const segs = M.segs.map((s) => { const v = val(s.list), p = tot ? Math.round((v / tot) * 100) : 0; return { ...s, v, p, on: !!sel && s.list.length > 0 && s.list.every(sel.f), txt: `${fmtV(v)} ${unitTxt} · ${p}%`, tip: `${s.name}|${s.list.length} แผน • ${mil(s.list.reduce((a, x) => a + x.budget, 0))} ลบ. (${p}%)` }; });
  let chartH = '';
  if (!M.base.length) chartH = `<div class="faint hx-set-empty">${kind === 'proc' ? 'ยังไม่มีแผนที่กรมเห็นชอบในปีงบนี้' : 'ยังไม่มีแผนในปีงบนี้'}</div>`;
  else if (u.t === 'bar') chartH = `<div class="hx-cbars">${cum.map((c, i) => `<button class="hx-cbar${c.k === S_.k ? ' on' : ''}" data-pick="${esc(c.k)}" data-tip="${esc(c.l + ' (ถึงขั้นนี้แล้ว)|' + c.txt)}"><span class="small hx-fname"><i style="background:${esc(c.color)}"></i>${esc(c.l)}</span><span class="hx-ftrack"><i style="width:${Math.max(c.v ? 1.5 : 0, tot ? (c.v / tot) * 100 : 0).toFixed(1)}%;background:${esc(c.color)};animation-delay:${i * 60}ms"></i></span><b class="num">${fmtV(c.v)}<small> · ${c.p}%</small></b></button>`).join('')}</div><span class="faint small">แถบ = ผ่านถึงขั้นนั้นแล้ว (นับรวมที่ไปขั้นถัดไป) • แตะแถบเพื่อเลือกเป็นตัวเลข %</span>`;
  else if (u.t === 'ring') chartH = `<div class="hx-donutbox">${rings(cum, S_.k)}<ul class="hx-dleg">${cum.map((c) => `<li class="${c.k === S_.k ? '' : 'off'}" data-pick="${esc(c.k)}"><i style="background:${esc(c.color)}"></i><span class="grow">${esc(c.l)}</span><b>${c.p}%</b><span class="faint">${fmtV(c.v)}</span></li>`).join('')}</ul></div><span class="faint small">วงแหวน = ผ่านถึงขั้นนั้นแล้ว (สะสม) • แตะเพื่อเลือกเป็นตัวเลข %</span>`;
  else chartH = `<div class="hx-donutbox">${donutSVG(segs, tot, fmtV(tot), unitTxt)}<ul class="hx-dleg">${segs.map((s) => `<li class="${s.on ? '' : 'off'}" data-tip="${esc(s.tip)}"><i style="background:${esc(s.color)}"></i><span class="grow">${esc(s.name)}</span><b>${fmtV(s.v)}</b><span class="faint">${s.p}%</span></li>`).join('')}</ul></div><span class="faint small">โดนัท = สถานะล่าสุดของแต่ละแผน • สีเข้ม = ชิ้นที่นับรวมใน "${esc(S_.l)}"</span>`;
  el.innerHTML = `
    <div class="hx-set-head"><div class="col grow" style="gap:1px"><h2>${M.title}</h2><span class="faint small">${M.baseTxt} ${M.base.length} แผน</span></div>
      <div class="seg-ctl" data-t>${CHARTS.map(([k, l]) => `<button data-v="${k}" class="${u.t === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="hx-set-kpi"><b class="hx-big${kind === 'proc' ? ' hx-big2' : ''}">${S_.p}%</b><span class="col" style="gap:0"><span>${kind === 'proc' ? 'ผ่านขั้น ' : ''}${esc(S_.l)}</span><span class="faint small">${fmtV(S_.v)} จาก ${fmtV(tot)} ${unitTxt}</span></span></div>
    <div class="row wrap small hx-set-ctl"><label class="row muted" style="gap:6px">แสดง % ของ<select class="inp" data-k aria-label="เลือกตัวเลข %">${M.cum.map((c) => `<option value="${esc(c.k)}" ${c.k === S_.k ? 'selected' : ''}>${esc(c.l)}</option>`).join('')}</select></label>
      <div class="seg-ctl" data-m>${[['count', 'นับแผน'], ['budget', 'นับงบ']].map(([k, l]) => `<button data-v="${k}" class="${u.m === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="hx-set-chart">${chartH}</div>`;
  const redraw = () => { saveSets(); drawSet(el, kind, yearPlans); };
  el.querySelectorAll('[data-t] button').forEach((b) => (b.onclick = () => { u.t = b.dataset.v; redraw(); }));
  el.querySelectorAll('[data-m] button').forEach((b) => (b.onclick = () => { u.m = b.dataset.v; redraw(); }));
  el.querySelector('[data-k]').onchange = (e) => { u.k = e.target.value; redraw(); };
  el.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { u.k = b.dataset.pick; redraw(); }));
}
export function view(main, arg, app) {
  if (!ui.year || !planYears().includes(ui.year)) ui.year = defaultYear();
  const years = planYears(), fy = currentFY();
  const yearPlans = plans().filter((p) => p.fiscal_year === ui.year);
  const sum = (l) => l.reduce((a, p) => a + p.budget, 0);
  const t = tally(yearPlans, colsFor('plan')), n = t.n || 0;
  const groups = PLAN_GROUPS.map((g) => { const l = yearPlans.filter((p) => p.pg === g); return { g, n: l.length, b: sum(l), color: gColor(g) }; });
  const PS = procStatuses();
  const us = units().filter((u) => yearPlans.some((p) => p.unit === u.name));
  const offs = offices().map((o) => { const l = yearPlans.filter((p) => p.office === o.short); return { o: o.short, n: l.length, b: sum(l) }; }).filter((x) => x.n).sort((a, b) => b.b - a.b);
  const maxB = Math.max(1, ...offs.map((x) => x.b));
  const fixL = yearPlans.filter((p) => p.st && truthy(p.st.need_reason)).sort((a, b) => b.rounds - a.rounds), lateL = yearPlans.filter((p) => p.late);
  const hello = isGuest() ? 'ยินดีต้อนรับ (ผู้เยี่ยมชม)' : 'สวัสดีคุณ' + esc(firstName(S.user.full_name)) + (isKh() ? ' จาก' + esc(uLabel(myUnit())) : '');
  const bar = (l) => { const tot = l.length; return `<span class="hx-mini">${PLAN_GROUPS.map((g) => { const k = l.filter((p) => p.pg === g).length; return k ? `<i style="flex:${k};background:${esc(gColor(g))}" data-tip="${esc(g + '|' + k + ' แผน (' + pctOf(k, tot) + '%)')}"></i>` : ''; }).join('')}</span>`; };

  main.innerHTML = `
  <section class="hx-hero">
    <div class="hx-copy">
      <span class="muted small row wrap" style="gap:4px 10px"><span>${hello} · วัน${TH_DOW[new Date().getDay()]}ที่ ${thDate(new Date())}</span><span class="season">${icon('snow', 13)}สุขสันต์วันคริสต์มาสและเทศกาลปีใหม่</span></span>
      <label class="hx-eye">แผนงานปีงบประมาณ <select id="hx-year" aria-label="ปีงบประมาณ">${years.length ? years.map((y) => `<option value="${y}" ${y === ui.year ? 'selected' : ''}>${y}${y === fy ? ' (ปัจจุบัน)' : ''}</option>`).join('') : `<option>${fy}</option>`}</select></label>
      <h1 class="hx-title">ภาพรวมแผนงาน <span class="hx-big">${n}</span> <span class="hx-unit-t">แผน</span></h1>
      <p class="hx-lead">งบประมาณรวม ${mil(sum(yearPlans))} ล้านบาท · ส่งกรมแล้ว ${pctOf(t.dept || 0, n)}%${PS.length ? ` · ${esc(PS[PS.length - 1].name)}แล้ว ${pctOf(yearPlans.filter((p) => p.status === PS[PS.length - 1].status_code).length, yearPlans.filter((p) => p.pg === 'กรมเห็นชอบ').length)}% ของแผนที่เห็นชอบ` : ''}${ui.year < fy ? ' · ปีงบนี้ปิดแล้ว' : ''}</p>
      <div class="row wrap" style="gap:8px"><a class="btn pri" href="#/dash">${icon('chart', 16)}เปิด Dashboard</a>${isGuest() ? '' : `<a class="btn" href="#/plans">${icon('list', 16)}ทะเบียนแผน</a>`}</div>
    </div>
  </section>
  ${!years.length ? `<div class="empty">ยังไม่มีแผนในทะเบียน — เริ่มจากหน้าทะเบียนแผน (ลงทะเบียน หรือ นำเข้าจาก Excel)</div>` : `
  <div class="hx-sets${PS.length ? '' : ' one'}"><section class="card hx-set" id="hs-plan"></section>${PS.length ? '<section class="card hx-set" id="hs-proc"></section>' : ''}</div>
  <section class="col" style="gap:10px">
    <div class="row wrap"><h2 class="grow">ความก้าวหน้ารายหน่วยงาน</h2><span class="faint small">ตัวเลขใหญ่ = % ส่งกรมแล้ว • แตะเพื่อดูใน Dashboard</span></div>
    <div class="hx-units">${us.map((u) => { const l = yearPlans.filter((p) => p.unit === u.name), tu = tally(l, colsFor('plan')), lt = l.filter((p) => p.late).length, fx = l.filter((p) => p.st && truthy(p.st.need_reason)).length;
      return `<button class="card hx-unit" data-unit="${esc(u.name)}"><span class="muted small">${esc(uLabel(u.name))}</span><b class="hx-pct">${pctOf(tu.dept, tu.n)}<small>%</small></b>${bar(l)}<span class="faint">${tu.n} แผน · ${mil(sum(l))} ลบ.</span>${PS.length && tu.ok ? `<span class="small hx-uproc" data-tip="${esc('จัดซื้อจัดจ้าง ' + uLabel(u.name) + '|' + PS.map((s) => s.name + ' ' + l.filter((p) => p.status === s.status_code).length).join(' • ') + ' • รอเริ่ม ' + l.filter((p) => p.pg === 'กรมเห็นชอบ' && !p.proc).length)}"><i style="background:${esc(PS[PS.length - 1].color)}"></i>${esc(PS[PS.length - 1].name)} <b>${l.filter((p) => p.status === PS[PS.length - 1].status_code).length}/${tu.ok}</b></span>` : ''}${lt || fx ? `<span class="row wrap" style="gap:4px">${lt ? `<span class="tag red">เลยกำหนด ${lt}</span>` : ''}${fx ? `<span class="tag gold">แก้ไข ${fx}</span>` : ''}</span>` : ''}</button>`; }).join('')}</div>
  </section>
  <div class="hx-two">
    <section class="card col" style="gap:10px"><div class="row"><h2 class="grow">งบประมาณแยกสำนัก</h2><span class="faint small">ล้านบาท</span></div>
      ${offs.map((x, i) => `<div class="hx-obar" data-tip="${esc(x.o + '|' + mil(x.b) + ' ลบ. • ' + x.n + ' แผน')}"><span class="small">${esc(x.o)}</span><span class="hx-track"><i style="width:${Math.max(1.5, (x.b / maxB) * 100).toFixed(1)}%;animation-delay:${i * 60}ms"></i></span><b class="small num">${mil(x.b)}</b></div>`).join('') || '<span class="faint">ยังไม่มีข้อมูล</span>'}
    </section>
    <section class="card col" style="gap:8px"><h2>ต้องติดตาม</h2>
      <div class="hx-watch">
        <a href="${isGuest() ? '#/dash' : '#/plans'}" data-tip="${esc('เลยกำหนดรอบส่ง|' + (uniqUnits(lateL) || 'ไม่มี'))}"><b style="color:var(--red)">${lateL.length}</b><span class="small muted">เลยกำหนดรอบส่ง</span></a>
        <a href="${isGuest() ? '#/dash' : '#/plans'}"><b style="color:#B25E00">${fixL.length}</b><span class="small muted">ถูกส่งกลับแก้ไข</span></a>
        <a href="${isGuest() ? '#/dash' : '#/plans'}"><b>${groups[0].n}</b><span class="small muted">ยังไม่ส่ง</span></a>
        ${PS.length ? `<a href="${isGuest() ? '#/dash' : '#/plans'}"><b style="color:#6E3FA3">${yearPlans.filter((p) => p.pg === 'กรมเห็นชอบ' && !p.proc).length}</b><span class="small muted">เห็นชอบแล้ว รอเริ่มจัดซื้อ</span></a>` : ''}
      </div>
      ${fixL.length && !isGuest() ? fixL.slice(0, 4).map((p) => `<a class="hx-fix" href="#/plan/${esc(p.plan_id)}"><span class="grow ell"><b class="small">${esc(p.work_name || p.id_code || p.plan_id)}</b><br><span class="faint">${esc(uLabel(p.unit))} · ${esc(p.office)}</span></span><span class="tag gold">รอบ ${p.rounds}</span></a>`).join('') : `<span class="faint small">${fixL.length ? '' : 'ไม่มีแผนที่ถูกส่งกลับแก้ไขในตอนนี้'}</span>`}
    </section>
  </div>`}
  ${isGuest() ? '' : '<div class="hx-personal" id="h-side"></div>'}`;

  if ($('#hs-plan')) drawSet($('#hs-plan'), 'plan', yearPlans);
  if ($('#hs-proc')) drawSet($('#hs-proc'), 'proc', yearPlans);
  if ($('#h-side')) personal($('#h-side'), yearPlans);
  $('#hx-year').onchange = (e) => { ui.year = Number(e.target.value); view(main, arg, app); };
  on(main, '[data-unit]', 'click', (e, b) => { ui.unit = b.dataset.unit; ui.office = 'all'; location.hash = '#/dash'; });
}

function kpi(l, v, s, bg, ink) { return `<a class="kpi" href="${isGuest() ? '#/home' : '#/plans'}" style="background:${bg};color:${ink}"><span class="l">${esc(l)}</span><span class="v">${esc(v)}</span><span class="s">${esc(s)}</span></a>`; }

function fuelCard() {
  const rows = S.db.Fuel || [];
  if (!rows.length) return '';
  const last = rows.reduce((m, r) => (r.date > m ? r.date : m), '');
  const p = rows.filter((r) => r.date === last && r.province === (rows[0].province));
  return `<a class="card row" href="#/prices/fuel" style="color:var(--ink)"><span class="grow"><span class="faint">ราคาน้ำมัน ${esc(p[0] ? p[0].province : '')} • ${thDate(last)}</span><br>${p.map((x) => `${esc(x.fuel)} <b style="font-family:var(--head);font-size:18px;font-weight:500">${Number(x.price).toFixed(2)}</b>`).join(' • ')}<br>${stamp(syncAt('fuel'), { kind: 'sync' })}</span>${icon('chev', 16)}</a>`;
}

function drill(unit, yearPlans) {
  const l = yearPlans.filter((p) => p.unit === unit), ST = statuses();
  const cats = offices().map((o) => { const x = l.filter((p) => p.office === o.short); return x.length ? { key: o.short, label: o.short, values: ST.map((s) => x.filter((p) => p.status === s.status_code).length) } : null; }).filter(Boolean);
  const sent = l.filter((p) => p.sent).length;
  modal(`${modalHead(uLabel(unit) + ' • ' + l.length + ' แผน', 'งบประมาณ ' + mil(l.reduce((a, p) => a + p.budget, 0)) + ' ลบ. • ส่งแล้ว ' + sent + '/' + l.length)}
    ${chart({ cats, series: ST.map((s) => ({ label: s.name, color: s.color })), type: 'hbar', unit: 'แผน' })}
    <div class="dlg-foot"><button class="btn" data-dismiss>ปิด</button>${isGuest() ? '' : `<a class="btn pri" href="#/plans" data-dismiss onclick="sessionStorage.setItem('plan-unit',${esc(JSON.stringify(unit))})">เปิดทะเบียนแผนของ ${esc(unit)}</a>`}</div>`, { wide: true });
}

async function exportYear(rows) {
  try { await loadXLSX(); } catch (e) { return toast(e.message, 'err'); }
  const data = rows.map((p) => ({ ปีงบ: p.fiscal_year, หน่วยงาน: p.unit, สำนัก: p.office, 'ID CODE': p.id_code || '', รหัสงาน: p.work_code || '', ชื่องาน: p.work_name, สายทาง: p.segs.map((s) => s.road).join(', '), 'งบที่ได้รับ': p.budget, สถานะ: p.st.name, 'ส่งกลับแก้ (รอบ)': p.rounds, เลยกำหนด: p.late ? 'ใช่' : '' }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'สถานะแผน');
  XLSX.writeFile(wb, `สถานะแผน_ปีงบ${rows[0] ? rows[0].fiscal_year : ''}.xlsx`);
}

/* ---------- กราฟสร้างเอง ---------- */
function builder(box, all, app) {
  const cb = ui.cb, ST = statuses(), years = planYears().slice().sort();
  const METRICS = [['count', 'จำนวนแผน', 'แผน', 1], ['budget', 'งบประมาณที่ได้รับ', 'ลบ.', 1], ['avg', 'งบประมาณเฉลี่ยต่อแผน', 'ลบ.', 0], ['segs', 'จำนวนช่วงสายทาง', 'ช่วง', 1], ['length', 'ระยะทางรวม', 'กม.', 1], ['rounds', 'รอบส่งกลับแก้ไข', 'รอบ', 1], ['pctSent', '% ส่งแล้ว', '%', 0], ['pctOk', '% กรมเห็นชอบ', '%', 0]];
  const DIMS = [['year', 'ปีงบประมาณ'], ['unit', 'หน่วยงาน'], ['office', 'สำนัก'], ['status', 'สถานะ']];
  const M = METRICS.find((m) => m[0] === cb.metric) || METRICS[0];
  const pool = all.filter((p) => cb.years[p.fiscal_year] && (cb.unit === 'all' || p.unit === cb.unit) && (cb.office === 'all' || p.office === cb.office) && (cb.status === 'all' || p.status === cb.status));
  const keys = (d) => d === 'year' ? years.filter((y) => cb.years[y]).map((y) => ({ k: y, label: 'ปีงบ ' + y })) : d === 'unit' ? units().map((u) => ({ k: u.name, label: uLabel(u.name) })) : d === 'office' ? offices().map((o) => ({ k: o.short, label: o.short })) : d === 'status' ? ST.map((s) => ({ k: s.status_code, label: s.name, color: s.color })) : [{ k: '*', label: M[1] }];
  const val = (p, d) => d === 'year' ? p.fiscal_year : d === 'unit' ? p.unit : d === 'office' ? p.office : d === 'status' ? p.status : '*';
  const meas = (l) => {
    if (!l.length) return 0;
    switch (cb.metric) {
      case 'count': return l.length; case 'budget': return l.reduce((a, p) => a + p.budget, 0) / 1e6; 
      case 'avg': return l.reduce((a, p) => a + p.budget, 0) / 1e6 / l.length;
      case 'segs': return l.reduce((a, p) => a + p.segs.length, 0); case 'length': return l.reduce((a, p) => a + p.length_km, 0); case 'rounds': return l.reduce((a, p) => a + p.rounds, 0);
      case 'pctSent': return (l.filter((p) => p.sent).length / l.length) * 100; case 'pctOk': return (l.filter((p) => p.pg === 'กรมเห็นชอบ').length / l.length) * 100;
    }
    return 0;
  };
  const fmt = (v) => (['แผน', 'ช่วง', 'รอบ'].includes(M[2]) ? Math.round(v).toLocaleString() : M[2] === '%' ? v.toFixed(0) + '%' : v.toFixed(1));
  const split = cb.split === cb.group ? 'none' : cb.split;
  const PAL = ['#0071E3', '#007AFF', '#FF9F0A', '#AF52DE', '#30B0C7', '#FF3B30', '#8E8E93'], YP = ['#C7C7CC', '#A8C7FA', '#0071E3', '#00428A', '#FF9F0A', '#007AFF'];
  const sers = keys(split).map((s, i) => ({ k: s.k, label: s.label, color: split === 'none' ? '#0071E3' : split === 'status' ? s.color : split === 'year' ? YP[i % 6] : PAL[i % 7] }));
  const cats = keys(cb.group).map((c, ci) => {
    const inC = pool.filter((p) => val(p, cb.group) === c.k);
    if (!inC.length) return null;
    const parts = sers.map((s) => inC.filter((p) => split === 'none' || val(p, split) === s.k));
    return { key: c.k, label: c.label, color: c.color || (cb.group === 'year' ? YP[ci % 6] : PAL[ci % 7]), values: parts.map(meas), tips: parts.map((x) => `${M[1]} ${fmt(meas(x))}${M[2] === '%' ? '' : ' ' + M[2]} • ${x.length} แผน`) };
  }).filter(Boolean);
  const sel = (id, opts, v) => `<select class="inp" id="${id}" style="height:40px">${opts.map((o) => `<option value="${esc(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  box.innerHTML = `
    <div class="row wrap"><div class="grow"><h2 style="margin:0">สร้างกราฟเปรียบเทียบเอง</h2><span class="muted small">${esc(M[1])} แบ่งตาม${esc(DIMS.find((d) => d[0] === cb.group)[1])}${split !== 'none' ? ' แยกสีตาม' + esc(DIMS.find((d) => d[0] === split)[1]) : ''}</span></div>
      <button class="btn sm" id="cb-reset">ค่าเริ่มต้น</button></div>
    <div class="fgrid" style="background:var(--soft);border-radius:12px;padding:14px">
      <label class="f">ค่าที่วัด (แกน Y)${sel('cb-metric', METRICS.map((m) => [m[0], m[1] + ' (' + m[2] + ')']), cb.metric)}</label>
      <label class="f">แบ่งตาม (แกน X)${sel('cb-group', DIMS, cb.group)}</label>
      <label class="f">แยกสีตาม${sel('cb-split', [['none', 'ไม่แยก']].concat(DIMS), cb.split)}</label>
      <div class="f" style="grid-column:span 2">รูปแบบกราฟ<div class="seg-ctl" id="cb-type" style="align-self:flex-start">${[['col', 'แท่งแนวตั้ง'], ['stack', 'แท่งซ้อน'], ['hbar', 'แท่งแนวนอน'], ['line', 'เส้น'], ['donut', 'วงกลม'], ['table', 'ตาราง']].map((t) => `<button data-v="${t[0]}" class="${cb.type === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div></div>
    </div>
    <div class="row wrap small">
      <span class="muted">ปีงบ</span>${years.map((y) => `<button class="chip ${cb.years[y] ? 'on' : ''}" data-y="${y}">${y}</button>`).join('')}
      <label class="row muted">หน่วยงาน ${sel('cb-unit', [['all', 'ทั้งเขต']].concat(units().map((u) => [u.name, uLabel(u.name)])), cb.unit)}</label>
      <label class="row muted">สำนัก ${sel('cb-office', [['all', 'ทุกสำนัก']].concat(offices().map((o) => [o.short, o.short])), cb.office)}</label>
      <label class="row muted">สถานะ ${sel('cb-status', [['all', 'ทุกสถานะ']].concat(ST.map((s) => [s.status_code, s.name])), cb.status)}</label>
    </div>
    <div id="cb-chart"></div>
    <span class="faint">${!M[3] && (cb.type === 'stack' || cb.type === 'donut') ? '"' + esc(M[1]) + '" รวมกันไม่ได้ จึงแสดงเป็นแท่งเปรียบเทียบ • ' : ''}${pool.length} แผนจากทะเบียนแผน • ข้อมูลชุดเดียวกับทุกหน้า</span>`;
  $('#cb-chart', box).innerHTML = chart({ cats: cb.type === 'donut' ? cats.map((c) => ({ ...c, values: [c.values.reduce((a, b) => a + b, 0)] })) : cats, series: sers, type: cb.type, fmt, additive: !!M[3], unit: M[2] });
  const rerender = () => builder(box, all, app);
  ['metric', 'group', 'split', 'unit', 'office', 'status'].forEach((k) => ($('#cb-' + k, box).onchange = (e) => { cb[k] = e.target.value; rerender(); }));
  on(box, '#cb-type button', 'click', (e, b) => { cb.type = b.dataset.v; rerender(); });
  on(box, '[data-y]', 'click', (e, b) => { cb.years[b.dataset.y] = !cb.years[b.dataset.y]; rerender(); });
  $('#cb-reset', box).onclick = () => { ui.cb = cbDefault(); builder(box, all, app); };
}
// ใช้ในหน้าอื่น
export { orderDone, assigneesOf, money };
