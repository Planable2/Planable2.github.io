// ===== เรียก API (Supabase Edge Function "api") หรือโหมดสาธิต =====
import { CONFIG } from './config.js';

export const DEMO = !CONFIG.API_URL;
const KEY = 'plan-app-token';
export const token = { get: () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }, set: (t) => { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch (e) {} } };

/** เขตที่ผู้ดูแลระบบเลือกดู (หลายเขต 2026-12-18) — ส่งไปกับทุกคำสั่ง เซิร์ฟเวอร์ใช้เฉพาะเมื่อเป็นผู้ดูแลระบบ */
const RG = 'plan-region';
export const regionPick = { get: () => { try { return localStorage.getItem(RG) || ''; } catch (e) { return ''; } }, set: (r) => { try { r ? localStorage.setItem(RG, r) : localStorage.removeItem(RG); } catch (e) {} } };

/** ตัวเลือกเขต: เปลี่ยนแล้วโหลดหน้าใหม่ทั้งหน้า (ค่าที่จำไว้ เช่น ตัวกรองหน่วยงาน เป็นของเขตเดิม) */
export const bindRgPick = (sel) => { if (sel) sel.onchange = () => { regionPick.set(sel.value); sel.disabled = true; location.reload(); }; };

export async function call(action, payload = {}) {
  const rg = regionPick.get();
  const body = Object.assign({ action, token: token.get() }, rg ? { region: rg } : {}, payload);
  if (DEMO) {
    await new Promise((r) => setTimeout(r, 120));
    const { demoCall } = await import('./demo.js');   // โหลดไฟล์โหมดสาธิตเฉพาะตอนเป็นโหมดสาธิต (เว็บจริงไม่ต้องดาวน์โหลด 79 KB นี้)
    return demoCall(body);
  }
  let res;
  try {
    // text/plain = ไม่ต้อง preflight (CORS) — Edge Function อ่าน body เป็น JSON เอง
    res = await fetch(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  } catch (e) {
    throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — ตรวจอินเทอร์เน็ต');
  }
  const j = await res.json().catch(() => ({ ok: false, error: 'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง' }));
  if (!j.ok) { const err = new Error(j.error || 'เกิดข้อผิดพลาด'); err.auth = !!j.auth; throw err; }
  return j.data;
}
