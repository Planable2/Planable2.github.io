// ===== เข้าสู่ระบบ: LINE (LIFF) / ชื่อผู้ใช้ + รหัสผ่าน / ลงทะเบียนครั้งแรก =====
import { CONFIG } from '../config.js';
import { call, DEMO } from '../api.js';
import { esc, $, on } from '../util.js';
import { icon, busy, toast } from '../ui.js';

let liffReady = null;
export async function initLiff() {
  if (!CONFIG.LIFF_ID || !window.liff) return false;
  if (!liffReady) liffReady = liff.init({ liffId: CONFIG.LIFF_ID }).then(() => true).catch((e) => { console.warn(e); return false; });
  return liffReady;
}

const tokenFresh = () => { try { const t = liff.getDecodedIDToken(); return !t || t.exp * 1000 > Date.now() + 60000; } catch (e) { return true; } };

/** ID token ที่ยังไม่หมดอายุ — ถ้าไม่มี/หมดอายุ จะพาไปหน้า LINE Login แล้วกลับมาทำต่อ (คืน null ระหว่างนั้น) */
export async function lineToken(resumeFlag) {
  if (!(await initLiff())) throw new Error('เชื่อมต่อ LINE ไม่ได้ — ตรวจ LIFF ID ในไฟล์ config.js');
  if (liff.isInClient() || (liff.isLoggedIn() && tokenFresh())) return liff.getIDToken();
  if (liff.isLoggedIn()) liff.logout();
  sessionStorage.setItem(resumeFlag, '1');
  liff.login({ redirectUri: location.origin + location.pathname });
  return null;
}

/** ผู้ใช้ที่เข้าระบบอยู่แล้ว: ผูกบัญชี LINE + ใช้รูปโปรไฟล์จาก LINE */
export async function linkLineFlow(onLinked) {
  try {
    const idToken = await lineToken('pa-link');
    if (idToken) onLinked((await call('linkLine', { idToken })).user);
  } catch (x) { toast(x.message, 'err'); }
}

export function loginView(root, onDone) {
  const hasLine = DEMO || !!CONFIG.LIFF_ID;
  root.innerHTML = `
  <div class="login">
    <section class="hero">
      <div class="row"><img class="logo" src="icons/logo-tile.png" alt="${esc(CONFIG.ORG_NAME)}" width="52" height="52"></div>
      <div class="col" style="gap:14px">
        <h1>${esc(CONFIG.APP_NAME)}</h1>
        <p style="margin:0;color:rgba(255,255,255,.72);line-height:1.7">ที่ทำงานออนไลน์ของส่วนแผนงาน ติดตามแผนของทุกแขวง นัดประชุม และหาเอกสารได้ในที่เดียว</p>
      </div>
      <span style="font-size:12px;color:rgba(255,255,255,.72)">${DEMO ? 'โหมดสาธิต: ข้อมูลตัวอย่างเก็บในเครื่องนี้เท่านั้น' : 'เชื่อมต่อฐานข้อมูลแล้ว'}</span>
    </section>
    <section class="box"><div id="lg">
      <div class="seg-ctl" role="tablist" style="align-self:flex-start"><button class="on" data-tab="staff">ส่วนแผนงาน</button><button data-tab="kh">แขวงในสังกัด</button><button data-tab="guest">ผู้เยี่ยมชม</button></div>
      <h2 style="font-size:24px">เข้าสู่ระบบ</h2>
      ${hasLine ? `<button class="btn line block" id="b-line">เข้าสู่ระบบด้วย LINE</button><div class="row faint"><span class="grow" style="height:1px;background:var(--line)"></span>หรือใช้ชื่อผู้ใช้<span class="grow" style="height:1px;background:var(--line)"></span></div>` : ''}
      <form id="f-pw" class="col" style="gap:12px">
        <label class="f">ชื่อผู้ใช้<input class="inp" name="username" autocomplete="username" required></label>
        <label class="f">รหัสผ่าน<input class="inp" name="password" type="password" autocomplete="current-password" required></label>
        <span class="err" id="lg-err"></span>
        <button class="btn pri block" type="submit" id="b-pw">เข้าสู่ระบบ</button>
      </form>
      <button class="btn sm" id="b-setup" style="display:none;align-self:flex-start">${icon('gear', 15)}ติดตั้งครั้งแรก: ตั้งรหัสผู้ดูแลระบบ</button>
      <p class="faint" id="lg-hint">บุคลากรส่วนแผนงาน: ลงทะเบียนครั้งแรกด้วย LINE แล้วตั้งรหัสผ่านไว้ใช้บนคอมพิวเตอร์</p>
      <button class="btn soft block" id="b-khreg" hidden>${icon('plus', 16)}สมัครสมาชิกแขวง (ครั้งแรก)</button>
      ${DEMO ? `<div class="card" style="background:var(--soft2);display:flex;flex-direction:column;gap:8px"><b class="small">ทดลองเข้า (โหมดสาธิต • รหัสผ่าน demo1234)</b><div class="row wrap">
        <button class="chip" data-demo="admin.plan">วิศวกร ก (แอดมิน)</button><button class="chip" data-demo="ann.s">ธุรการ</button><button class="chip" data-demo="head01">หัวหน้า</button><button class="chip" data-demo="ton.k">นายช่าง ก</button><button class="chip" data-demo="khwaeng1">สมาชิกแขวง 1</button><button class="chip" data-demo="guest.region">ผู้เยี่ยมชม</button></div>
        <button class="btn sm" id="b-reset" style="align-self:flex-start">ล้างข้อมูลสาธิตกลับค่าเริ่มต้น</button></div>` : ''}
    </div></section>
  </div>`;
  const err = (m) => ($('#lg-err').textContent = m || '');
  on(root, '[data-tab]', 'click', (e, b) => {
    root.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
    const g = b.dataset.tab === 'guest', kh = b.dataset.tab === 'kh';
    const line = $('#b-line'); if (line) { line.style.display = g ? 'none' : ''; line.nextElementSibling.style.display = g ? 'none' : ''; }
    $('#b-khreg').hidden = !kh;
    $('#lg-hint').textContent = g ? 'บัญชีผู้เยี่ยมชมดูได้เฉพาะ Dashboard — ขอบัญชีได้จากผู้ดูแลระบบ'
      : kh ? 'เจ้าหน้าที่แขวงในสังกัด: สมัครครั้งแรกด้วยปุ่มด้านล่าง (หรือเข้าด้วย LINE แล้วเลือก "ฉันเป็นเจ้าหน้าที่แขวง") • ใช้ได้ หน้าแรก • ทะเบียนแผน • ตรวจแผน • ราคาวัสดุ'
        : 'บุคลากรส่วนแผนงาน: ลงทะเบียนครั้งแรกด้วย LINE แล้วตั้งรหัสผ่านไว้ใช้บนคอมพิวเตอร์';
  });
  $('#b-khreg').onclick = () => khRegisterView(root, '', '');
  $('#f-pw').onsubmit = async (e) => {
    e.preventDefault(); err('');
    const fd = new FormData(e.target), b = $('#b-pw'); busy(b);
    try { onDone(await call('login', { username: fd.get('username'), password: fd.get('password') })); }
    catch (x) { err(x.message); busy(b, false); }
  };
  on(root, '[data-demo]', 'click', async (e, b) => { busy(b); try { onDone(await call('login', { username: b.dataset.demo, password: 'demo1234' })); } catch (x) { err(x.message); busy(b, false); } });
  const rs = $('#b-reset'); if (rs) rs.onclick = async () => { (await import('../demo.js')).resetDemo(); toast('ล้างข้อมูลสาธิตแล้ว'); };
  const lb = $('#b-line');
  if (lb) lb.onclick = () => lineFlow(root, onDone, err);
  // ติดตั้งครั้งแรก: ยังไม่มีผู้ดูแลระบบที่ตั้งรหัสผ่าน → แสดงปุ่มตั้งค่า
  if (!DEMO) call('ping').then((r) => { const b = $('#b-setup'); if (r && r.needsSetup && b) { b.style.display = ''; b.onclick = () => setupView(root, onDone); } }).catch(() => {});
  // เข้าอัตโนมัติเฉพาะเมื่อเปิดในแอป LINE หรือเพิ่งกลับจากหน้า LINE Login — นอกนั้นให้ผู้ใช้เลือกเอง
  const back = sessionStorage.getItem('pa-line'); sessionStorage.removeItem('pa-line');
  if (!DEMO && CONFIG.LIFF_ID) initLiff().then((ok) => { if (ok && (liff.isInClient() || (back && liff.isLoggedIn()))) lineFlow(root, onDone, err); });
}

async function lineFlow(root, onDone, err) {
  try {
    const idToken = DEMO ? 'demo' : await lineToken('pa-line');
    if (!idToken) return;
    const res = await call('lineLogin', { idToken });
    if (res.token) return onDone(res);
    if (res.pending) return pendingView(root, res.user && res.user.full_name);
    if (res.needRegister) return registerView(root, idToken, res, onDone);
  } catch (x) { err(x.message); }
}

function pendingView(root, name) {
  $('#lg', root).innerHTML = `<div class="col center" style="gap:12px;align-items:center"><div style="font-size:40px">⏳</div><h2>รอผู้ดูแลระบบยืนยันตัวตน</h2>
    <p class="muted" style="margin:0;line-height:1.7">${name ? 'คุณเลือกชื่อ <b>' + esc(name) + '</b><br>' : ''}เมื่อยืนยันแล้วจะเข้าใช้งานได้ทันที</p><button class="btn" onclick="location.reload()">ตรวจสอบอีกครั้ง</button></div>`;
}

function registerView(root, idToken, res, onDone) {
  let pick = '';
  const box = $('#lg', root);
  box.innerHTML = `<h2 style="font-size:22px">ลงทะเบียนครั้งแรก</h2>
    <p class="muted" style="margin:0">สวัสดี ${esc(res.lineName || '')} — เลือกชื่อของคุณจากรายชื่อที่ผู้ดูแลระบบเพิ่มไว้</p>
    <div class="note grey small">มีชื่อผู้ใช้/รหัสผ่านอยู่แล้ว? ไม่ต้องลงทะเบียนใหม่ — เข้าด้วยชื่อผู้ใช้ แล้วกด "เชื่อมบัญชี LINE" ที่หน้าโปรไฟล์</div>
    <button class="btn soft block" id="r-kh">ไม่มีชื่อในรายการ? ฉันเป็นเจ้าหน้าที่แขวง → สมัครสมาชิกแขวง</button>
    ${(res.regions || []).length > 1 ? `<label class="f">เขตที่สังกัด<select class="inp" id="r-rg"><option value="">— เลือกเขต —</option>${res.regions.map((r) => `<option value="${esc(r.region_id)}">${esc(r.name)}</option>`).join('')}</select></label>` : ''}
    <div class="col" id="cands" style="gap:6px"></div>
    <label class="f">ตั้งชื่อผู้ใช้ (ใช้บนคอมพิวเตอร์)<input class="inp" id="r-u" placeholder="ภาษาอังกฤษ/ตัวเลข อย่างน้อย 4 ตัว" autocomplete="username"></label>
    <label class="f">ตั้งรหัสผ่าน<input class="inp" id="r-p" type="password" placeholder="อย่างน้อย 8 ตัวอักษร" autocomplete="new-password"></label>
    <label class="f">ยืนยันรหัสผ่าน<input class="inp" id="r-p2" type="password" autocomplete="new-password"></label>
    <span class="err" id="r-err"></span>
    <button class="btn pri block" id="r-go">ส่งให้ผู้ดูแลระบบยืนยัน</button>`;
  $('#r-kh').onclick = () => khRegisterView(root, idToken, res.lineName || '');
  // หลายเขต: เลือกเขตก่อน แล้วแสดงรายชื่อของเขตนั้น
  const drawCands = () => {
    const rg = $('#r-rg') ? $('#r-rg').value : '';
    const list = res.candidates.filter((c) => !$('#r-rg') || c.region_id === rg);
    pick = '';
    $('#cands').innerHTML = $('#r-rg') && !rg ? '<div class="faint small">เลือกเขตเพื่อดูรายชื่อ</div>'
      : list.length ? list.map((c) => `<button class="person" data-u="${esc(c.user_id)}" style="border:1.5px solid var(--line)"><span class="grow"><b>${esc(c.full_name)}</b><br><span class="faint">${esc(c.position)} • ${esc(c.role)}</span></span></button>`).join('') : '<div class="empty">ไม่มีรายชื่อว่าง — แจ้งผู้ดูแลระบบให้เพิ่มชื่อของคุณก่อน</div>';
  };
  drawCands();
  if ($('#r-rg')) $('#r-rg').onchange = drawCands;
  on(box, '[data-u]', 'click', (e, b) => { pick = b.dataset.u; box.querySelectorAll('[data-u]').forEach((x) => (x.style.borderColor = x === b ? 'var(--accent)' : 'var(--line)')); });
  $('#r-go').onclick = async () => {
    const e = $('#r-err'), u = $('#r-u').value.trim(), p = $('#r-p').value, p2 = $('#r-p2').value;
    if (!pick) return (e.textContent = 'กรุณาเลือกชื่อของคุณ');
    if (p !== p2) return (e.textContent = 'รหัสผ่านไม่ตรงกัน');
    const b = $('#r-go'); busy(b);
    try { await call('lineRegister', { idToken, user_id: pick, username: u, password: p }); pendingView(root, (res.candidates.find((c) => c.user_id === pick) || {}).full_name); }
    catch (x) { e.textContent = x.message; busy(b, false); }
  };
}

/** สมัครสมาชิกแขวง: เลือกแขวง + ชื่อ + ตั้งชื่อผู้ใช้/รหัสผ่าน → รอผู้ดูแลระบบยืนยัน (idToken = มาจาก LINE จะผูก LINE ให้ด้วย) */
async function khRegisterView(root, idToken, lineName) {
  const box = $('#lg', root);
  box.innerHTML = `<div class="loading" style="min-height:120px"><span class="spin"></span>กำลังโหลดรายชื่อแขวง…</div>`;
  let units = [], uReg = {}, regs = [];
  try { const r = await call('ping'); units = r.units || []; uReg = r.unitRegion || {}; regs = r.regions || []; } catch (e) {}
  // หลายเขต: แขวงจัดกลุ่มตามเขต
  const unitOpts = regs.length > 1
    ? regs.map((g) => { const l = units.filter((u) => uReg[u] === g.region_id); return l.length ? `<optgroup label="${esc(g.name)}">${l.map((u) => `<option>${esc(u)}</option>`).join('')}</optgroup>` : ''; }).join('')
    : units.map((u) => `<option>${esc(u)}</option>`).join('');
  box.innerHTML = `<h2 style="font-size:22px">สมัครสมาชิกแขวง</h2>
    <p class="muted" style="margin:0;line-height:1.6">${lineName ? 'สวัสดี ' + esc(lineName) + ' — ' : ''}สำหรับเจ้าหน้าที่แขวงในสังกัด • แยกจากบุคลากรส่วนแผนงาน • ใช้ได้ หน้าแรก / ทะเบียนแผน / ตรวจแผน / ราคาวัสดุ (อ่านอย่างเดียว)</p>
    <label class="f">แขวงที่สังกัด *${units.length ? `<select class="inp" id="k-unit"><option value="">— เลือกแขวง —</option>${unitOpts}</select>` : '<input class="inp" id="k-unit" placeholder="ชื่อแขวงตามที่ผู้ดูแลระบบตั้งไว้">'}</label>
    <div class="fgrid"><label class="f">ชื่อ-สกุล *<input class="inp" id="k-name" autocomplete="name"></label><label class="f">ตำแหน่ง<input class="inp" id="k-pos" placeholder="เช่น นายช่างโยธา"></label></div>
    <label class="f">เบอร์ติดต่อ (ให้ผู้ดูแลระบบยืนยันตัวตน)<input class="inp" id="k-phone" inputmode="tel" placeholder="08x-xxx-xxxx"></label>
    <label class="f">ตั้งชื่อผู้ใช้<input class="inp" id="k-u" placeholder="ภาษาอังกฤษ/ตัวเลข อย่างน้อย 4 ตัว" autocomplete="username"></label>
    <div class="fgrid"><label class="f">ตั้งรหัสผ่าน<input class="inp" id="k-p" type="password" placeholder="อย่างน้อย 8 ตัวอักษร" autocomplete="new-password"></label><label class="f">ยืนยันรหัสผ่าน<input class="inp" id="k-p2" type="password" autocomplete="new-password"></label></div>
    <span class="err" id="k-err"></span>
    <button class="btn pri block" id="k-go">ส่งใบสมัครให้ผู้ดูแลระบบยืนยัน</button>
    <button class="btn block" onclick="location.reload()">ยกเลิก</button>`;
  $('#k-go').onclick = async () => {
    const e = $('#k-err'), p = $('#k-p').value;
    if (!$('#k-unit').value.trim()) return (e.textContent = 'กรุณาเลือกแขวงที่สังกัด');
    if (p !== $('#k-p2').value) return (e.textContent = 'รหัสผ่านไม่ตรงกัน');
    const b = $('#k-go'); busy(b);
    try {
      await call('registerKhwaeng', { unit: $('#k-unit').value.trim(), full_name: $('#k-name').value, position: $('#k-pos').value, phone: $('#k-phone').value, username: $('#k-u').value.trim(), password: p, idToken: idToken && idToken !== 'demo' ? idToken : '' });
      pendingView(root, $('#k-name').value.trim() + ' • ' + $('#k-unit').value.trim());
    } catch (x) { e.textContent = x.message; busy(b, false); }
  };
}

function setupView(root, onDone) {
  const box = $('#lg', root);
  box.innerHTML = `<h2 style="font-size:22px">ติดตั้งครั้งแรก</h2>
    <p class="muted" style="margin:0;line-height:1.7">ตั้งชื่อผู้ใช้และรหัสผ่านให้ผู้ดูแลระบบ (คนที่ตั้ง is_admin ไว้ในตาราง app_users) • ทำได้ครั้งเดียว</p>
    <label class="f">รหัสติดตั้ง (ADMIN_SETUP_KEY)<input class="inp" id="s-k" type="password" autocomplete="off"></label>
    <label class="f">ชื่อผู้ใช้ผู้ดูแลระบบ<input class="inp" id="s-u" placeholder="ภาษาอังกฤษ/ตัวเลข อย่างน้อย 4 ตัว" autocomplete="username"></label>
    <label class="f">รหัสผ่าน<input class="inp" id="s-p" type="password" placeholder="อย่างน้อย 8 ตัวอักษร" autocomplete="new-password"></label>
    <label class="f">ยืนยันรหัสผ่าน<input class="inp" id="s-p2" type="password" autocomplete="new-password"></label>
    <span class="err" id="s-err"></span>
    <button class="btn pri block" id="s-go">บันทึกและเข้าสู่ระบบ</button>
    <button class="btn block" onclick="location.reload()">ยกเลิก</button>`;
  $('#s-go').onclick = async () => {
    const e = $('#s-err'), p = $('#s-p').value;
    if (p !== $('#s-p2').value) return (e.textContent = 'รหัสผ่านไม่ตรงกัน');
    const b = $('#s-go'); busy(b);
    try { onDone(await call('setupAdmin', { key: $('#s-k').value, username: $('#s-u').value.trim(), password: p })); }
    catch (x) { e.textContent = x.message; busy(b, false); }
  };
}
