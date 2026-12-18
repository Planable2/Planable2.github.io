// ===== จุดเริ่มแอป: เข้าสู่ระบบ, เมนู, เปลี่ยนหน้า =====
import { CONFIG } from './config.js';
import { call, token, DEMO, regionPick, bindRgPick } from './api.js';
import { S, load, isGuest, isAdmin, isKh, myUnit, region, regions, rgPick, can, myOpenOrders, pendingFiles, pendingUsers, invalidate, badgeInfo, canAddPlan, setting, syncAt } from './store.js';
import { esc, $, $$, on, uniq, thDate, thDateTime } from './util.js';
import { icon, avatar, toast, closeModal, markRouteModal } from './ui.js';
import { loginView, linkLineFlow } from './views/login.js';
import * as Home from './views/home.js';
import * as Plans from './views/plans.js';
import * as Meetings from './views/meetings.js';
import * as Leaves from './views/leaves.js';
import * as Trips from './views/trips.js';
import * as Orders from './views/orders.js';
import * as Files from './views/files.js';
import * as People from './views/people.js';
import * as Settings from './views/settings.js';
import * as Misc from './views/misc.js';
import * as Prices from './views/prices.js';
import * as Check from './views/check.js';
import { openSearch, bindSearchKeys } from './search.js';

// ของตกแต่งตามฤดู (หิมะ ไฟประดับ ป้ายทักทาย): เปิดเองช่วง 1 ธ.ค. – 10 ม.ค. • ผู้ใช้กดปุ่มเกล็ดหิมะเพื่อปิด/เปิด (จำในเครื่อง)
const inSeason = () => { const d = new Date(); return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 10); };
const decoOn = () => { const v = localStorage.getItem('deco'); return v ? v === 'on' : inSeason(); };
const applyDeco = () => document.documentElement.classList.toggle('xmas', decoOn());
applyDeco();

const ROUTES = {
  home: { mod: Home, title: 'หน้าแรก', nav: 'home', guest: true },
  dash: { mod: Home, fn: 'dashboard', title: 'ตารางสรุปสถานะ', nav: 'plans', guest: true },
  plans: { mod: Plans, title: 'ทะเบียนแผน', nav: 'plans' },
  plan: { mod: Plans, fn: 'detail', title: 'รายละเอียดแผน', nav: 'plans' },
  check: { mod: Check, title: 'ตรวจแผน', nav: 'check' },
  meetings: { mod: Meetings, title: 'ปฏิทินประชุม/อบรม', nav: 'meetings' },
  trips: { mod: Trips, title: 'ปฏิทินไปราชการ', nav: 'meetings' },
  leaves: { mod: Leaves, title: 'ปฏิทินวันลา', nav: 'meetings' },
  orders: { mod: Orders, title: 'งานสั่งการ', nav: 'orders' },
  files: { mod: Files, title: 'คลังเอกสาร', nav: 'files' },
  prices: { mod: Prices, title: 'ราคาวัสดุ', nav: 'prices' },
  fuel: { mod: Prices, fn: 'fuelRoute', title: 'ราคาวัสดุ', nav: 'prices' },
  people: { mod: People, title: 'บุคลากร', nav: 'people' },
  profile: { mod: People, fn: 'profile', title: 'โปรไฟล์ของฉัน', nav: 'profile' },
  settings: { mod: Settings, title: 'ตั้งค่าระบบ', nav: 'settings', admin: true },
  more: { mod: Misc, fn: 'more', title: 'เพิ่มเติม', nav: 'more' }
};
/** สมาชิกแขวงเปิดได้เฉพาะหน้าเหล่านี้ (ราคาวัสดุอ่านอย่างเดียว) */
const KH_ROUTES = ['home', 'dash', 'plans', 'plan', 'check', 'prices', 'fuel', 'profile', 'more'];

export const app = {
  go: (h) => { if (location.hash === '#/' + h) render(); else location.hash = '#/' + h; },
  refresh: () => { invalidate(); render(); },
  async reload() { const d = await call('bootstrap'); load(d); invalidate(); render(); },
  logout,
  linkLine: () => linkLineFlow((u) => {
    Object.assign(S.user, u);
    const i = S.db.Users.findIndex((x) => x.user_id === u.user_id);
    if (i >= 0) S.db.Users[i] = Object.assign({}, S.db.Users[i], u);
    toast('เชื่อมบัญชี LINE แล้ว • ใช้รูปโปรไฟล์จาก LINE');
    app.refresh();
  })
};

async function boot() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // มีเวอร์ชันใหม่ (sw.js เปลี่ยน VERSION) → โหลดหน้าใหม่ 1 ครั้ง ถ้าไม่ได้เปิดฟอร์มค้างอยู่ (ไม่ทำตอนเปิดครั้งแรก)
    const hadCtrl = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloaded && !$('#modal-root .overlay')) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('hashchange', () => { closeModal(); render(); });
  setupTip(); bindSearchKeys();
  if (token.get()) {
    try {
      load(await call('bootstrap'));
      if (sessionStorage.getItem('pa-link')) {   // กลับมาจากหน้า LINE Login ระหว่างเชื่อมบัญชี
        sessionStorage.removeItem('pa-link');
        history.replaceState(null, '', '#/profile');
        render();
        return app.linkLine();
      }
      return render();
    } catch (e) { if (!e.auth) { showFatal(e); return; } token.set(''); }
  }
  showLogin();
}

function showLogin() {
  shellKey = '';
  $('#app').innerHTML = '';
  loginView($('#app'), async (res) => { token.set(res.token); load(await call('bootstrap')); location.hash = '#/home'; render(); });
}

async function logout() {
  try { await call('logout'); } catch (e) {}
  token.set(''); regionPick.set(''); S.user = null;
  try { if (window.liff && CONFIG.LIFF_ID && liff.isLoggedIn && liff.isLoggedIn()) liff.logout(); } catch (e) {}
  location.hash = '';
  showLogin();
}

function showFatal(e) {
  $('#app').innerHTML = `<div class="loading"><div class="col center"><b>เชื่อมต่อไม่สำเร็จ</b><span class="muted">${esc(e.message)}</span><button class="btn" onclick="location.reload()">ลองใหม่</button></div></div>`;
}

function parseHash() {
  const parts = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  return { name: parts[0], arg: decodeURIComponent(parts[1] || '') };
}

function render() {
  if (!S.user) return showLogin();
  let { name, arg } = parseHash();
  let r = ROUTES[name] || ROUTES.home;
  if ((isGuest() && !r.guest) || (r.admin && !isAdmin()) || (isKh() && !KH_ROUTES.includes(name))) { r = ROUTES.home; name = 'home'; }
  shell(r);
  const main = $('#view');
  main.innerHTML = '';
  main.classList.toggle('wide', name === 'plans' || (name === 'prices' && arg === 'asphalt-km'));   // ทะเบียนแผน / เทียบระยะทางยาง ใช้ความกว้างเต็มจอ (คอลัมน์เยอะ)
  main.style.animation = 'none'; void main.offsetWidth; main.style.animation = '';
  window.scrollTo({ top: 0 });
  const before = $('#modal-root').firstElementChild;
  try { (r.fn ? r.mod[r.fn] : r.mod.view)(main, arg, app); }
  catch (e) { console.error(e); main.innerHTML = `<div class="empty">เกิดข้อผิดพลาดในการแสดงหน้า: ${esc(e.message)}</div>`; }
  const opened = $('#modal-root').firstElementChild;
  if (arg && opened && opened !== before) markRouteModal(location.hash, '#/' + name);
}

const PRICE_MENU = [['น้ำมัน', 'prices/fuel'], ['ยางแอสฟัลต์', 'prices/asphalt'], ['วัสดุจากแหล่ง', 'prices/quarry'], ['คอนกรีต / ปูนซีเมนต์', 'prices/concrete'], ['เหล็กเส้น', 'prices/steel'], ['ท่อ คสล.', 'prices/pipe']];
const CHECK_MENU = [['คำนวณ Factor F', 'check/factor'], ['ค่าดำเนินการและค่าเสื่อมราคา', 'check/op'], ['ค่าขนส่ง', 'check/transport'], ['เทียบแหล่งวัสดุ', 'check/source']];
function menu() {
  // ตารางสรุปสถานะ (route dash) = แท็บที่ 2 ของทะเบียนแผน → ใช้ k 'plans' ให้แท็บทะเบียนแผนติดสี • ผู้เยี่ยมชมไม่มีทะเบียนแผน จึงเห็นเป็นเมนู "ตารางสรุป"
  if (isGuest()) return [{ k: 'home', label: 'หน้าแรก', href: 'home', cols: [] }, { k: 'plans', label: 'ตารางสรุป', href: 'dash', cols: [] }];
  if (isKh()) return [   // สมาชิกแขวง: 4 เมนู
    { k: 'home', label: 'หน้าแรก', href: 'home', cols: [] },
    { k: 'plans', label: 'ทะเบียนแผน', href: 'plans', cols: [['ทะเบียนแผน', 'big', [['ดูทะเบียนแผน', 'plans'], ['ตารางสรุปสถานะ', 'dash'], ...(canAddPlan() ? [['ลงทะเบียนแผนใหม่ (' + myUnit() + ')', 'plans/new']] : [])]]] },
    { k: 'check', label: 'ตรวจแผน', href: 'check', cols: [['ตรวจแผน', 'big', CHECK_MENU]] },
    { k: 'prices', label: 'ราคาวัสดุ', href: 'prices', cols: [['ราคาวัสดุ (อ่านอย่างเดียว)', 'big', PRICE_MENU]] }
  ];
  const o = myOpenOrders().length, f = can('classify_file') ? pendingFiles().length : 0, pu = isAdmin() ? pendingUsers().length : 0;
  const m = [
    { k: 'home', label: 'หน้าแรก', href: 'home', cols: [['สำรวจ', 'big', [['ภาพรวมแผนทั้งเขต', 'home'], ['ตารางสรุปสถานะ', 'dash']]], ['ทางลัด', 'sm', [['งานสั่งการของฉัน', 'orders'], ['ประชุมที่กำลังจะมาถึง', 'meetings']]]] },
    { k: 'plans', label: 'ทะเบียนแผน', href: 'plans', cols: [['ทะเบียนแผนงาน', 'big', [['ดูทะเบียนแผน', 'plans'], ['ตารางสรุปสถานะ', 'dash'], ...(canAddPlan() ? [['ลงทะเบียนแผนใหม่', 'plans/new'], ['นำเข้าจาก Excel', 'plans/import']] : [])]]] },
    { k: 'check', label: 'ตรวจแผน', href: 'check', cols: [['ตรวจแผน', 'big', CHECK_MENU]] },
    { k: 'prices', label: 'ราคาวัสดุ', href: 'prices', cols: [['ราคาวัสดุ', 'big', PRICE_MENU]] },
    { k: 'orders', label: 'งานสั่งการ', href: 'orders', badge: o, cols: [['งานสั่งการ', 'big', [['งานของฉัน', 'orders'], ...(can('record_order') ? [['บันทึกงานสั่งการ', 'orders/new']] : [])]]] },
    { k: 'meetings', label: 'ปฏิทิน', href: 'meetings', badge: calBadge(), cols: [['ปฏิทิน', 'big', [['ประชุม/อบรม', 'meetings'], ['วันลา', 'leaves'], ['ไปราชการ', 'trips']]], ['ทางลัด', 'sm', [...(can('manage_meeting') ? [['เพิ่มประชุม/อบรม', 'meetings/new']] : []), ['ลงวันลา', 'leaves/new'], ['ลงไปราชการ', 'trips/new']]]] },
    { k: 'files', label: 'คลังเอกสาร', href: 'files', badge: f, cols: [['ไฟล์จากกลุ่ม LINE', 'big', [['รอจัดหมวด', 'files'], ['เอกสารทั้งหมด', 'files/all']]], ['อ้างอิง', 'sm', [['เอกสารอ้างอิง / คู่มือ', 'files/ref']]]] },
    { k: 'people', label: 'บุคลากร', href: 'people', badge: pu, cols: [['บุคลากร', 'big', [['โครงสร้างส่วน', 'people'], ['โปรไฟล์ของฉัน', 'profile']]]] }
  ];
  if (isAdmin()) m.push({ k: 'settings', label: 'ตั้งค่า', href: 'settings', cols: [] });
  return m;
}

/** ตัวเลขบนแท็บปฏิทิน: ประชุมที่ต้องเข้า หรือวันออกนอกสถานที่ (ตามบทบาท) — บทบาทนับเอกสารใช้ตัวเลขของคลังเอกสารอยู่แล้ว */
const calBadge = () => { if (isGuest()) return 0; const b = badgeInfo(); return b.mode === 'meetings' || b.mode === 'trips' ? b.n : 0; };
/** ตัวเลขบนไอคอนแอป (PWA ที่ติดตั้งแล้ว • Windows/macOS/ChromeOS และ iPhone ที่อนุญาตการแจ้งเตือน) */
let lastBadge = -1;
function appBadge(n) {
  if (n === lastBadge || !('setAppBadge' in navigator)) return;
  lastBadge = n;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

const TOP_KEYS = ['home', 'meetings', 'prices', 'files', 'more'];
const MORE_KEYS = ['dash', 'plans', 'check', 'orders', 'people', 'profile', 'settings', 'more'];
const logo = (s) => `<img class="logo" src="icons/logo-tile.png" alt="" width="${s}" height="${s}">`;
let shellKey = '', fly = { close() {} }, fuelFI = null;

/** เมนูสร้างครั้งเดียวแล้วคงอยู่ข้ามหน้า (สร้างใหม่เฉพาะเมื่อรายการ/ป้ายตัวเลขเปลี่ยน) — เปลี่ยนหน้าแล้วเมนูไม่กระพริบ */
function shell(r) {
  const items = menu(), me = S.user;
  const bn = isGuest() ? [] : isKh()
    ? [['home', 'หน้าแรก', 'home', 'home'], ['plans', 'ทะเบียนแผน', 'list', 'plans'], ['check', 'ตรวจแผน', 'calc', 'check'], ['prices', 'ราคาวัสดุ', 'fuel', 'prices'], ['more', 'เพิ่มเติม', 'more', 'more']]
    : [['home', 'หน้าแรก', 'home', 'home'], ['meetings', 'ปฏิทิน', 'cal', 'meetings'], ['prices', 'ราคาวัสดุ', 'fuel', 'prices'], ['files', 'คลังเอกสาร', 'file', 'files'], ['more', 'เพิ่มเติม', 'more', 'more']];
  // ป้ายตัวเลขเมนูล่าง: คลังเอกสาร = ไฟล์รอจัดหมวด • เพิ่มเติม = งานสั่งการค้าง + ผู้ใช้รอยืนยัน
  const o = isGuest() || isKh() ? 0 : can('classify_file') ? pendingFiles().length : 0, more = isGuest() || isKh() ? 0 : myOpenOrders().length + (isAdmin() ? pendingUsers().length : 0);
  appBadge(isGuest() ? 0 : badgeInfo().n);
  fuelFI = fuelInfo(); const tk = fuelNav(fuelFI);
  const key = JSON.stringify([items, bn, o, more, me.user_id, me.full_name, me.line_picture_url, isGuest(), tk, (region() || {}).region_id, regions().length]);
  if (key !== shellKey || !$('#topnav')) { shellKey = key; build(items, bn, o, more, me, tk); }
  sync(r);
}

/* ---------- ราคาน้ำมันในเมนูบน (owner 2026-12-17 เลิกแถบวิ่ง): ป้ายเล็กมุมขวา = จังหวัดแรก/น้ำมันชนิดแรกในตั้งค่า • ชี้ค้าง = ตารางทุกจังหวัด • แตะ = หน้าราคาน้ำมัน ---------- */
function fuelInfo() {
  const rows = S.db.Fuel || [];
  if (isGuest() || !rows.length) return null;
  const provs = setting('fuel_provinces', '').split(',').map((x) => x.trim()).filter(Boolean);
  const types = setting('fuel_types', '').split(',').map((x) => x.trim()).filter(Boolean);
  const allP = uniq(rows.map((r) => r.province)), allF = uniq(rows.map((r) => r.fuel));
  const P = (provs.filter((p) => allP.includes(p)).length ? provs.filter((p) => allP.includes(p)) : allP);
  const F = (types.filter((f) => allF.includes(f)).length ? types.filter((f) => allF.includes(f)) : allF.slice(0, 2));
  // ราคาล่าสุด + ส่วนต่างจากราคาก่อนเปลี่ยนครั้งล่าสุด ของแต่ละจังหวัด/ชนิด
  const by = {};
  rows.forEach((r) => { if (P.includes(r.province) && F.includes(r.fuel)) (by[r.province + '|' + r.fuel] = by[r.province + '|' + r.fuel] || []).push(r); });
  const get = (p, f) => {
    const l = (by[p + '|' + f] || []).sort((a, b) => (a.date > b.date ? 1 : -1)); if (!l.length) return null;
    const cur = Number(l[l.length - 1].price), prv = l.length > 1 ? Number(l[l.length - 2].price) : null;
    return { cur, d: prv === null ? 0 : +(cur - prv).toFixed(2) };
  };
  const first = P.map((p) => ({ p, f: F[0], v: get(p, F[0]) })).find((x) => x.v);
  if (!first) return null;
  return { P, F, get, first, last: rows.reduce((m, r) => (r.date > m ? r.date : m), ''), at: syncAt('fuel') };
}
const chg = (d) => (d ? `<i class="${d > 0 ? 'fu-up' : 'fu-dn'}">${d > 0 ? '▲' : '▼'}${Math.abs(d).toFixed(2)}</i>` : '');
function fuelNav(fi) {
  if (!fi) return '';
  const { P, F, get, first, last, at } = fi;
  const rows = P.map((p) => `<tr><td>${esc(p)}</td>${F.map((f) => { const v = get(p, f); return `<td>${v ? `<b>${v.cur.toFixed(2)}</b> ${chg(v.d)}` : '<span class="faint">—</span>'}</td>`; }).join('')}</tr>`).join('');
  return `<div class="fuel-nav">
    <a class="fuel-chip" href="#/prices/fuel" title="ราคาน้ำมันวันนี้ — ชี้ค้างเพื่อดูทุกจังหวัด แตะเพื่อเปิดหน้าราคาน้ำมัน">${icon('fuel', 15)}<span class="fl">${esc(first.f)} ${esc(first.p)}</span><b>${first.v.cur.toFixed(2)}</b>${chg(first.v.d)}</a>
    <div class="fuel-pop" role="tooltip"><table><thead><tr><th>ราคาน้ำมัน (บาท/ลิตร)</th>${F.map((f) => `<th>${esc(f)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      <div class="fp-foot"><span>ราคา ณ ${esc(thDate(last))}${at ? ` · ดึงเมื่อ ${esc(thDateTime(at))} น.` : ''}</span><a href="#/prices/fuel">ดูกราฟและทุกชนิด ›</a></div></div>
  </div>`;
}
const mFuel = (fi) => (fi ? `<a class="mfuel" href="#/prices/fuel" aria-label="ราคา${esc(fi.first.f)} ${esc(fi.first.p)} ${fi.first.v.cur.toFixed(2)} บาท">${icon('fuel', 14)}<b>${fi.first.v.cur.toFixed(2)}</b></a>` : '');
function build(items, bn, o, more, me, tk) {
  $('#app').innerHTML = `
  <header class="topnav" id="topnav">
    <div class="bar"><div class="inner">
      <a class="brand" href="#/home">${logo(28)}<span>${esc(CONFIG.ORG_NAME)}</span></a>
      <nav class="tn-links" aria-label="เมนูหลัก">${items.map((m) => `<a class="tn-link" href="#/${m.href}" data-k="${m.k}">${esc(m.label)}${m.badge ? `<span class="badge">${m.badge}</span>` : ''}</a>`).join('')}</nav>
      ${tk}
      ${isGuest() ? '' : `<button class="icon-btn" id="btn-search" title="ค้นหาทั้งเว็บ (กด / หรือ Ctrl+K)" aria-label="ค้นหาทั้งเว็บ">${icon('search', 18)}</button>`}
      ${rgPick('rg-pick')}
      ${DEMO ? '<span class="tag gold">โหมดสาธิต</span>' : ''}
      ${isKh() ? `<span class="tag green" title="บัญชีสมาชิกแขวง">${esc(myUnit())}</span>` : ''}
      ${isGuest() ? '<span class="tag gold">ผู้เยี่ยมชม</span>' : `<a href="#/profile" class="icon-btn" title="โปรไฟล์ของฉัน">${avatar(me, 28)}</a>`}
      <button class="icon-btn deco-btn" id="btn-deco" title="ของตกแต่งเทศกาล (เปิด/ปิด)" aria-label="ของตกแต่งเทศกาล" aria-pressed="${decoOn()}">${icon('snow', 17)}</button>
      <button class="icon-btn" id="btn-logout" title="ออกจากระบบ" aria-label="ออกจากระบบ">${icon('out', 18)}</button>
    </div></div>
    <div class="fly">${items.filter((m) => m.cols.length).map((m) => `<div class="panel" data-p="${m.k}">${m.cols.map((c, ci) => `<div class="c ${c[1]}"><span class="colh">${esc(c[0])}</span>${c[2].map((l, li) => `<a href="#/${l[1]}" style="animation-delay:${ci * 60 + 30 + li * 22}ms">${esc(l[0])}</a>`).join('')}</div>`).join('')}</div>`).join('')}</div>
  </header>
  <div class="dim" id="dim"></div>
  <div class="mhead" id="mhead"></div>
  <main class="page" id="view"></main>
  ${bn.length ? `<nav class="bottomnav" aria-label="เมนูล่าง">${bn.map((b) => { const badge = b[0] === 'files' ? o : b[0] === 'more' ? more : b[0] === 'meetings' ? calBadge() : 0; return `<a href="#/${b[3]}" data-k="${b[0]}"><span class="pillbg">${icon(b[2])}</span>${b[1]}${badge ? `<span class="badge">${badge}</span>` : ''}</a>`; }).join('')}</nav>` : ''}`;
  const tn = $('#topnav'), box = $('.fly', tn);
  let t = null, cur = null;
  const panelOf = (k) => $(`.fly .panel[data-p="${k}"]`, tn);
  const show = (k) => {
    clearTimeout(t);
    const p = k ? panelOf(k) : null;
    $$('.fly .panel', tn).forEach((x) => x.classList.toggle('on', x === p));
    tn.classList.toggle('open', !!p);
    box.style.height = p ? p.offsetHeight + 'px' : '0px';
    cur = p ? k : null;
  };
  // แบบ apple.com (owner 2026-12-17): ต้องชี้ค้างที่แท็บครู่หนึ่งเมนูถึงจะเปิด — เลื่อนเมาส์ผ่านเฉย ๆ ไม่เปิด
  // ยังไม่เปิด = รอ 380 ms และยกเลิกถ้าเมาส์ออกจากแท็บก่อน • เปิดอยู่แล้ว = สลับแท็บหลังพัก 150 ms (กันกระพริบตอนลากเฉียงลงเมนู)
  const OPEN_MS = 380, SWITCH_MS = 150;
  const enter = (k) => {
    clearTimeout(t);
    const p = panelOf(k);
    if (cur === k) return;
    if (cur) t = setTimeout(() => show(p ? k : null), p ? SWITCH_MS : 220);
    else if (p) t = setTimeout(() => show(k), OPEN_MS);
  };
  on(tn, '.tn-link', 'mouseenter', (e, el) => enter(el.dataset.k));
  on(tn, '.tn-link', 'mouseleave', () => { if (!cur) clearTimeout(t); });
  on(tn, '.fuel-nav', 'mouseenter', () => enter('fuel'));   // ไปชี้ราคาน้ำมัน = ปิดเมนูย่อยที่เปิดค้าง (ไม่ซ้อนกัน)
  on(tn, '.tn-link', 'focus', (e, el) => show(el.dataset.k));
  tn.addEventListener('mouseleave', () => { clearTimeout(t); t = setTimeout(() => show(null), 140); });
  box.addEventListener('mouseenter', () => clearTimeout(t));
  $('#dim').addEventListener('mouseenter', () => show(null));
  $$('.fly a', tn).forEach((a) => a.addEventListener('click', () => show(null)));
  $('#btn-logout').onclick = () => logout();
  bindRgPick($('#rg-pick'));
  if ($('#btn-search')) $('#btn-search').onclick = () => openSearch();
  $('#btn-deco').onclick = (e) => { localStorage.setItem('deco', decoOn() ? 'off' : 'on'); applyDeco(); e.currentTarget.setAttribute('aria-pressed', decoOn()); toast(decoOn() ? 'เปิดของตกแต่งเทศกาลแล้ว' : 'ปิดของตกแต่งเทศกาลแล้ว'); };
  fly ={ close: () => show(null) };
}

function sync(r) {
  const k = r.nav;
  $$('#topnav .tn-link').forEach((a) => a.classList.toggle('on', a.dataset.k === k));
  const kh = isKh(), tops = kh ? ['home', 'plans', 'check', 'prices', 'more'] : TOP_KEYS;
  $$('.bottomnav a').forEach((a) => {
    const onk = a.dataset.k === k || (a.dataset.k === 'more' && !tops.includes(k) && (kh || MORE_KEYS.includes(k)));
    a.classList.toggle('on', onk);
    if (onk) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#mhead').innerHTML = `${tops.includes(k) || isGuest() ? logo(30) : `<a class="icon-btn" href="#/more" aria-label="กลับ">${icon('back')}</a>`}<h1 class="grow">${esc(r.title)}</h1>${isGuest() ? '' : `<button class="icon-btn" id="btn-search-m" aria-label="ค้นหาทั้งเว็บ">${icon('search', 19)}</button>`}${mFuel(fuelFI)}${DEMO ? '<span class="tag gold">สาธิต</span>' : ''}${isGuest() ? `<button class="icon-btn" id="btn-logout-m" aria-label="ออกจากระบบ">${icon('out', 18)}</button>` : `<a href="#/profile">${avatar(S.user, 30)}</a>`}`;
  const bm = $('#btn-logout-m'); if (bm) bm.onclick = () => logout();
  const sm = $('#btn-search-m'); if (sm) sm.onclick = () => openSearch();
  fly.close();
}

/* ทูลทิปของกราฟ: data-tip="หัวเรื่อง|บรรทัด|บรรทัด" */
function setupTip() {
  const tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
  const show = (e, el) => {
    const p = el.getAttribute('data-tip').split('|');
    tip.innerHTML = `<b>${esc(p[0])}</b>${p.slice(1).map((x) => `<div>${esc(x)}</div>`).join('')}`;
    const x = Math.min(e.clientX + 14, window.innerWidth - 270), y = Math.min(e.clientY + 14, window.innerHeight - 100);
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.classList.add('show');
  };
  document.addEventListener('mousemove', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(e, el); else tip.classList.remove('show'); });
  document.addEventListener('touchstart', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(e.touches[0], el); else tip.classList.remove('show'); }, { passive: true });
}

window.addEventListener('unhandledrejection', (e) => {
  const err = e.reason;
  if (err && err.auth) { toast('หมดเวลาเข้าสู่ระบบ — กรุณาเข้าใหม่', 'err'); token.set(''); S.user = null; showLogin(); return; }
  if (err && err.message) toast(err.message, 'err');
});

boot();
