// ===== ค้นหารวมทั้งเว็บ (ปุ่มแว่นขยายบนเมนู • กด / หรือ Ctrl+K) =====
// ค้นจากข้อมูลที่โหลดไว้แล้วในเครื่อง ไม่เรียกหลังบ้าน: แผน • หน้าเมนู • บุคลากร • ประชุม • งานสั่งการ • เอกสาร
import { S, plans, isKh } from './store.js';
import { esc, $, $$, thDate } from './util.js';
import { icon, modal, closeModal } from './ui.js';

const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
/** ทุกคำที่พิมพ์ (คั่นด้วยเว้นวรรค) ต้องเจอใน text */
const hit = (text, words) => { const t = norm(text); return words.every((w) => t.includes(w)); };
const MAX = 8;

function groups(q) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const out = [];
  const add = (title, rows) => { if (rows.length) out.push({ title, rows: rows.slice(0, MAX), more: Math.max(0, rows.length - MAX) }); };

  // หน้าในเมนู (อ่านจากเมนูบนที่สร้างไว้แล้ว — ตรงกับสิทธิ์ของผู้ใช้เสมอ)
  const seen = new Set();
  add('หน้าในเว็บ', $$('#topnav .tn-link, #topnav .fly a').map((a) => ({ label: a.textContent.replace(/\d+$/, '').trim(), href: a.getAttribute('href') }))
    .filter((x) => x.label && !seen.has(x.href) && seen.add(x.href) && hit(x.label, words))
    .map((x) => ({ href: x.href, ic: 'menu', main: x.label, sub: '' })));

  // ตรงทั้งวลี (เช่น "แขวง 2") ขึ้นก่อน แล้วปีงบใหม่ก่อน
  const phrase = norm(q), ptext = (p) => [p.id_code, p.work_code, p.plan_id, p.work_name, p.activity, p.unit, p.office, p.fiscal_year, p.segs.map((s) => [s.road, s.control, s.section].join(' ')).join(' ')].join(' ');
  // มีชื่อหน่วยงานในคำค้น (เช่น "แขวง 2 ทล.101") → เฉพาะแผนของหน่วยงานนั้น แล้วค้นคำที่เหลือ
  const un = ((S.cfg && S.cfg.cfg_Units) || []).map((u) => u.name).filter(Boolean).sort((a, b) => b.length - a.length).find((n) => phrase.includes(norm(n)));
  const pw = un ? norm(phrase.replace(norm(un), ' ')).split(' ').filter(Boolean) : words;
  const ps = plans().filter((p) => !un || p.unit === un).map((p) => ({ p, t: ptext(p) })).filter((x) => hit(x.t, pw))
    .map((x) => ({ p: x.p, s: (norm(x.t).includes(phrase) ? 2 : 0) + ([x.p.id_code, x.p.work_code].some((c) => norm(c) === phrase) ? 4 : 0) }))
    .sort((a, b) => b.s - a.s || b.p.fiscal_year - a.p.fiscal_year).map((x) => x.p);
  add('แผนงาน', ps.map((p) => ({ href: '#/plan/' + p.plan_id, ic: 'list', main: [p.id_code, p.work_code].filter(Boolean).join(' / ') + ' ' + (p.activity || p.work_name || ''), sub: `${p.unit} • ${p.office} • ปีงบ ${p.fiscal_year} • ${p.st.name || p.status}` })));

  add('บุคลากร', (S.db.Users || []).filter((u) => u.status !== 'locked' && hit([u.full_name, u.nickname, u.position, u.phone, u.unit].join(' '), words))
    .map((u) => ({ href: isKh() ? '' : '#/people' + (u.user_id && /^K/.test(u.user_id) ? '/khwaeng' : ''), ic: 'user', main: u.full_name + (u.nickname ? ` (${u.nickname})` : ''), sub: [u.position, u.unit, u.phone].filter(Boolean).join(' • ') })));

  add('ประชุม / อบรม', (S.db.Meetings || []).filter((m) => hit([m.title, m.place, m.date].join(' '), words)).sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((m) => ({ href: '#/meetings/' + m.meeting_id, ic: 'cal', main: m.title, sub: `${thDate(m.date)}${m.start ? ' ' + m.start + ' น.' : ''}${m.place ? ' • ' + m.place : ''}${m.status === 'cancelled' ? ' • ยกเลิก' : ''}` })));

  add('งานสั่งการ', (S.db.Orders || []).filter((o) => hit([o.title, o.detail, o.order_id].join(' '), words))
    .map((o) => ({ href: '#/orders', ic: 'task', main: o.title, sub: [o.due_date ? 'กำหนด ' + thDate(o.due_date) : '', o.status].filter(Boolean).join(' • ') })));

  add('เอกสาร', (S.db.Files || []).filter((f) => hit([f.file_name, f.title, f.kind, f.note].join(' '), words)).map((f) => ({ href: f.drive_url || '#/files/all', ext: !!f.drive_url, ic: 'file', main: f.title || f.file_name, sub: [f.kind || 'รอจัดหมวด', f.sent_at ? thDate(f.sent_at) : ''].filter(Boolean).join(' • ') }))
    .concat((S.db.RefDocs || []).filter((d) => hit([d.title, d.category, d.note].join(' '), words)).map((d) => ({ href: d.url || '#/files/ref', ext: !!d.url, ic: 'file', main: d.title, sub: 'เอกสารอ้างอิง • ' + (d.category || '') }))));
  return out;
}

export function openSearch() {
  if ($('#gs-q')) { $('#gs-q').focus(); return; }
  modal(`<div class="gs">
    <label class="search gs-box">${icon('search', 18)}<input id="gs-q" type="search" placeholder="ค้นหา ID CODE, ชื่องาน, ทางหลวง, ชื่อคน, ประชุม, เอกสาร…" autocomplete="off" aria-label="ค้นหาทั้งเว็บ"><button class="icon-btn sm" id="gs-x" aria-label="ปิด">${icon('x', 16)}</button></label>
    <div id="gs-out" class="gs-out" role="listbox" aria-label="ผลการค้นหา"><p class="faint small gs-tip">พิมพ์อย่างน้อย 2 ตัวอักษร • พิมพ์หลายคำเว้นวรรคเพื่อค้นให้แคบลง • ↑↓ เลือก • Enter เปิด</p></div></div>`, {
    onMount: (box) => {
      const q = $('#gs-q', box), outBox = $('#gs-out', box);
      let sel = 0, timer = null;
      const items = () => $$('.gs-item', outBox);
      const mark = () => items().forEach((a, i) => { a.classList.toggle('on', i === sel); a.setAttribute('aria-selected', i === sel); if (i === sel) a.scrollIntoView({ block: 'nearest' }); });
      const draw = () => {
        const v = q.value.trim();
        if (v.length < 2) { outBox.innerHTML = '<p class="faint small gs-tip">พิมพ์อย่างน้อย 2 ตัวอักษร • พิมพ์หลายคำเว้นวรรคเพื่อค้นให้แคบลง • ↑↓ เลือก • Enter เปิด</p>'; return; }
        const gs = groups(v);
        outBox.innerHTML = gs.length ? gs.map((g) => `<div class="gs-g"><div class="gs-h">${esc(g.title)}</div>${g.rows.map((r) => `<a class="gs-item" role="option" href="${esc(r.href || '#')}" ${r.ext ? 'target="_blank" rel="noopener"' : ''} ${r.href ? '' : 'data-nolink="1"'}><span class="gs-ic">${icon(r.ic, 16)}</span><span class="gs-t"><b>${esc(r.main)}</b>${r.sub ? `<span class="faint small">${esc(r.sub)}</span>` : ''}</span></a>`).join('')}${g.more ? `<div class="faint small gs-more">และอีก ${g.more} รายการ — พิมพ์เพิ่มเพื่อค้นให้แคบลง</div>` : ''}</div>`).join('')
          : `<p class="muted gs-tip">ไม่พบ “${esc(v)}”</p>`;
        sel = 0; mark();
      };
      q.oninput = () => { clearTimeout(timer); timer = setTimeout(draw, 120); };
      q.onkeydown = (e) => {
        const n = items().length;
        if (e.key === 'ArrowDown' && n) { e.preventDefault(); sel = (sel + 1) % n; mark(); }
        else if (e.key === 'ArrowUp' && n) { e.preventDefault(); sel = (sel - 1 + n) % n; mark(); }
        else if (e.key === 'Enter' && n) { e.preventDefault(); items()[sel].click(); }
      };
      outBox.addEventListener('click', (e) => { const a = e.target.closest('.gs-item'); if (!a) return; if (a.dataset.nolink) { e.preventDefault(); return; } if (a.target !== '_blank') closeModal(); });
      $('#gs-x', box).onclick = () => closeModal();
      setTimeout(() => q.focus(), 30);
    }
  });
}

/** ปุ่มลัด: / หรือ Ctrl+K (⌘K) เปิดช่องค้นหา — ไม่ทำงานตอนกำลังพิมพ์ในช่องอื่น */
export function bindSearchKeys() {
  document.addEventListener('keydown', (e) => {
    if (!S.user) return;
    const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
    if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openSearch(); }
    else if (e.key === '/' && !typing && !document.querySelector('#modal-root .overlay')) { e.preventDefault(); openSearch(); }
  });
}
