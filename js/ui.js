// ===== ส่วนประกอบหน้าจอที่ใช้ซ้ำ =====
import { esc, initials, $, thDateTime } from './util.js';
import { statusOf, userOf } from './store.js';

/** ป้ายวัน-เวลาอัปเดตราคา: kind 'sync' = ดึงจากเว็บส่วนกลาง • 'edit' = กรอกเอง (by = รหัสผู้แก้) */
export function stamp(at, { kind = 'edit', by = '', label = '' } = {}) {
  if (!at) return `<span class="stamp none">${icon('clock', 13)}${esc(label || (kind === 'sync' ? 'ยังไม่มีบันทึกเวลาดึงข้อมูล' : 'ยังไม่มีบันทึกเวลาอัปเดต'))}</span>`;
  const who = by && by !== 'auto' ? (userOf(by) || {}).full_name || by : '';
  return `<span class="stamp ${kind}" title="${kind === 'sync' ? 'เวลาที่ระบบดึงข้อมูลจากเว็บส่วนกลางล่าสุด' : 'เวลาที่แก้ไขราคาล่าสุด'}">${icon('clock', 13)}${esc(label || (kind === 'sync' ? 'ดึงข้อมูลเมื่อ' : 'อัปเดตเมื่อ'))} ${esc(thDateTime(at))} น.${who ? ' • ' + esc(who) : ''}</span>`;
}

let toastTimer;
export function toast(msg, kind = 'ok') {
  const el = $('#toast');
  el.className = 'toast show ' + kind;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), kind === 'err' ? 5200 : 3200);
}

/* หน้าต่างที่เปิดจากลิงก์ (เช่น #/orders/new): ปิดแล้วคืนลิงก์เป็น #/orders — ไม่งั้นกดเมนูเดิมซ้ำจะไม่เปิดอีก */
let routeModal = null, escKey = null;
export const markRouteModal = (hash, base) => { routeModal = { hash, base }; };

/** หน้าต่างลอย: คอมพิวเตอร์ = กลางจอ, มือถือ = เลื่อนขึ้นจากล่าง */
export function modal(html, { wide = false, onMount } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay" data-close="1"><div class="dialog ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const ov = root.firstElementChild;
  requestAnimationFrame(() => ov.classList.add('in'));
  ov.addEventListener('click', (e) => { if (e.target.dataset.close === '1' || e.target.closest('[data-dismiss]')) closeModal(); });
  // Esc ปิดได้เสมอ (เดิมใช้ once → กดปุ่มอื่นก่อน เช่น พิมพ์ในช่อง แล้ว Esc ใช้ไม่ได้)
  if (escKey) document.removeEventListener('keydown', escKey);
  escKey = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', escKey);
  const dlg = ov.querySelector('.dialog');
  if (onMount) onMount(dlg);
  const first = dlg.querySelector('input,select,textarea,button:not([data-dismiss])');
  if (first && window.innerWidth > 860) first.focus();
  return dlg;
}
export function closeModal() {
  if (escKey) { document.removeEventListener('keydown', escKey); escKey = null; }
  if (routeModal) { if (location.hash === routeModal.hash) history.replaceState(null, '', routeModal.base); routeModal = null; }
  const ov = $('#modal-root .overlay');
  if (!ov) return;
  ov.classList.remove('in');
  // ลบเฉพาะหน้าต่างที่ปิด — เดิมล้างทั้ง #modal-root ทำให้หน้าต่างใหม่ที่เพิ่งเปิดต่อกันหายไปด้วย
  setTimeout(() => ov.remove(), 220);
}

export const modalHead = (title, sub = '') => `<div class="dlg-head"><div><h2>${esc(title)}</h2>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}</div><button class="icon-btn" data-dismiss aria-label="ปิด">${icon('x')}</button></div>`;

export function avatar(userOrId, size = 32, extra = '') {
  const u = typeof userOrId === 'string' ? userOf(userOrId) : userOrId;
  if (!u) return `<span class="av" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px" ${extra}>?</span>`;
  const name = esc(u.full_name || u.name || '');
  const pic = u.line_picture_url;
  return `<span class="av" title="${name}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px" ${extra}>${pic ? `<img src="${esc(pic)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${esc(initials(u.full_name))}</b></span>`;
}
export const avatarStack = (ids, size = 28, max = 5) =>
  `<span class="av-stack">${ids.slice(0, max).map((id) => avatar(id, size)).join('')}${ids.length > max ? `<span class="av more" style="width:${size}px;height:${size}px">+${ids.length - max}</span>` : ''}</span>`;

export function statusPill(code) {
  const s = statusOf(code);
  return `<span class="pill" style="--c:${esc(s.color)}">${esc(s.name)}</span>`;
}

/** ปุ่มสลับในแท็บปฏิทิน: ประชุม/อบรม | วันลา | ไปราชการ */
export const calTabs = (cur) => `<div class="seg-ctl" role="tablist" style="align-self:flex-start">${[['meetings', 'ประชุม/อบรม'], ['leaves', 'วันลา'], ['trips', 'ไปราชการ']].map(([k, l]) => `<a href="#/${k}" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}">${l}</a>`).join('')}</div>`;

export const empty = (msg) => `<div class="empty"><span class="empty-ic">${icon('leaf', 22)}</span><span>${esc(msg)}</span></div>`;

export function busy(btn, on = true) {
  if (!btn) return;
  btn.disabled = on;
  if (on) { btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="spin"></span>'; }
  else if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
}

/** ไอคอนเส้น (ไม่ใช้ฟอนต์ไอคอน) */
const P = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  task: '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2"/><path d="M9 13l2 2 4-4"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', up: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>', down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  out: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.4 19.6l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.5 14H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.4-2.6l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 3.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.6 1.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  warn: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', menu: '<path d="M4 8h16M4 16h16"/>', leaf: '<path d="M5 19C5 10 11 4 20 4c0 9-6 15-15 15z"/><path d="M5 19c4-4 7-7 10-10"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  ruler: '<path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', cols: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v3M8 18h.01M12 18h.01"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'
};
/** คำอธิบายเพิ่มเติมแบบพับได้ (แทนตัวหนังสือเทายาวใต้หัวข้อ) • items = ข้อความ HTML ที่เชื่อถือได้ ทีละข้อ */
export const hint = (items, label = 'วิธีอ่านหน้านี้') => `<details class="hint"><summary>${icon('info', 15)}${esc(label)}</summary><ul>${items.filter(Boolean).map((x) => `<li>${x}</li>`).join('')}</ul></details>`;
export const icon = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
