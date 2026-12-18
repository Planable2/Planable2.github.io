// ===== โหมดสาธิต: เลียนแบบ API ของ Apps Script ด้วยข้อมูลตัวอย่างในเครื่อง (localStorage) =====
// โครงตาราง/ชื่อคอลัมน์ตรงกับไฟล์ ฐานข้อมูล_ระบบงานฝ่ายแผนงาน.xlsx ทุกตัว
const KEY = 'plan-app-demo-v7';
const pad = (n, l = 4) => String(n).padStart(l, '0');
const nowIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}T${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:00`; };
const T = (v) => v === true || v === 'TRUE';

function seed() {
  const UNITS = ['เขต', 'แขวง 1', 'แขวง 2', 'แขวง 3', 'แขวง 4', 'แขวง 5', 'แขวง 6'];
  const OFF = ['สผ.', 'สร.', 'สร. (งานอาคาร)', 'สป.', 'สบ.', 'จังหวัด', 'กลุ่มจังหวัด'];
  const REV = { 'เขต': '', 'แขวง 1': 'P02', 'แขวง 2': 'P02', 'แขวง 3': 'P03', 'แขวง 4': 'P03', 'แขวง 5': 'P04', 'แขวง 6': 'P04' };
  const cfg = {
    cfg_Units: UNITS.map((n, i) => ({ unit_id: 'U0' + (i + 1), name: n, short: i ? 'ข.' + i : 'เขต', kind: i ? 'แขวง' : 'เขต', province: ['แพร่', 'แพร่', 'แพร่', 'น่าน', 'น่าน', 'พะเยา', 'เชียงราย'][i], reviewer_id: REV[n], sort: i + 1, active: true })),
    cfg_Offices: OFF.map((n, i) => ({ office_id: 'O0' + (i + 1), short: n, full: n, scope: n === 'สร. (งานอาคาร)' ? 'เขต และแขวง' : 'เฉพาะแขวง', has_round: i < 5, sort: i + 1, active: true })),
    cfg_Rounds: [['สผ.', '2026-10-10'], ['สร.', '2026-10-31'], ['สร. (งานอาคาร)', '2026-10-31'], ['สป.', '2026-10-20'], ['สบ.', '2026-10-25']].map((r, i) => ({ round_id: 'R0' + (i + 1), fiscal_year: 2570, office: r[0], name: 'รอบ 1', due_date: r[1], remind_days: 3, active: true })),
    cfg_Status: [['s0', 'อยู่ระหว่างจัดทำ', '#C7C7CC', 'ยังไม่ส่ง', 'ธุรการ', 'แผนของเขต', false], ['s1', 'รอแขวงส่ง', '#C7C7CC', 'ยังไม่ส่ง', 'ธุรการ', 'แผนของแขวง', false], ['s2', 'แขวงส่งแล้ว', '#007AFF', 'แขวงส่งแล้ว', 'ผู้ตรวจ', 'ทั้งหมด', false], ['s3', 'ระหว่างแก้ไข', '#FF9F0A', 'แขวงส่งแล้ว', 'ผู้ตรวจ', 'ทั้งหมด', true], ['s4', 'ส่งกรมแล้ว', '#30B0C7', 'ส่งกรมแล้ว', 'ผู้ตรวจ', 'ทั้งหมด', false], ['s5', 'กรมเห็นชอบ', '#30A14E', 'กรมเห็นชอบ', 'ผู้ตรวจ', 'ทั้งหมด', false],
      // สถานะจัดซื้อจัดจ้าง (dash_group อื่นนอกจาก 4 กลุ่มสถานะแผน)
      ['s6', 'ร่าง TOR', '#A2845E', 'ร่าง TOR', '', '', false], ['s7', 'ออกประกาศ', '#AF52DE', 'ออกประกาศ', '', '', false], ['s8', 'ได้ตัวผู้รับจ้าง', '#5856D6', 'ได้ตัวผู้รับจ้าง', '', '', false], ['s9', 'อนุมัติเงินงวด', '#32ADE6', 'อนุมัติเงินงวด', '', '', false], ['s10', 'ลงนามสัญญา', '#1F7A3A', 'ลงนามสัญญา', '', '', false]]
      .map((r, i) => ({ status_code: r[0], name: r[1], color: r[2], dash_group: r[3], who: r[4], scope: r[5], need_reason: r[6], sort: i })),
    cfg_MeetKinds: [['meet', 'ประชุม', '#007AFF', false, false, false], ['online', 'ประชุมออนไลน์', '#30B0C7', true, false, false], ['field', 'กิจกรรม / ลงพื้นที่', '#FF9F0A', false, false, true], ['inspect', 'ตรวจรับงาน', '#AF52DE', false, true, true]]
      .map((r) => ({ kind_id: r[0], name: r[1], color: r[2], has_link: r[3], link_plan: r[4], offsite: r[5], active: true })),
    cfg_OrderStatus: [{ code: 'ack', name: 'รับทราบ', color: '#007AFF', is_done: false, sort: 1 }, { code: 'doing', name: 'กำลังทำ', color: '#FF9F0A', is_done: false, sort: 2 }, { code: 'done', name: 'เสร็จ', color: '#30A14E', is_done: true, sort: 3 }],
    cfg_DocKinds: [['D01', 'หนังสือประชุม', 'ประชุม/{ปี}/{เดือน}', 'ประชุม'], ['D02', 'แผนงาน', 'แผนงาน/{ปีงบ}/{หน่วยงาน}', 'แผนงาน'], ['D03', 'ราคาสืบ', 'ราคาสืบ/{ปี}/{เดือน}', 'ไม่ผูก'], ['D04', 'งานสั่งการ', 'งานสั่งการ/{ปี}', 'งานสั่งการ'], ['D05', 'เอกสารทั่วไป', 'ทั่วไป/{ปี}', 'ไม่ผูก']]
      .map((r) => ({ kind_id: r[0], name: r[1], drive_folder: r[2], link_to: r[3], active: true })),
    cfg_Roles: [['หัวหน้า', 1, 0, 1, 1, 1, 1, 1], ['ธุรการ', 1, 1, 0, 1, 1, 1, 1], ['วิศวกร', 1, 1, 1, 0, 0, 1, 1], ['นายช่าง', 1, 1, 1, 0, 0, 1, 0], ['เจ้าหน้าที่', 1, 0, 0, 0, 0, 0, 0],
      ['พนักงานบริการ', 1, 0, 0, 0, 0, 1, 0, 'files'], ['ลูกจ้างชั่วคราว (พขร.)', 1, 0, 0, 0, 0, 0, 0, 'trips'], ['ผู้เยี่ยมชม', 0, 0, 0, 0, 0, 0, 0, 'none'], ['สมาชิกแขวง', 0, 0, 0, 0, 0, 0, 0, 'none']]
      .map((r) => ({ role: r[0], view_internal: !!r[1], edit_plan: !!r[2], update_status: !!r[3], manage_meeting: !!r[4], record_order: !!r[5], classify_file: !!r[6], edit_price: !!r[7], badge: r[8] || 'meetings' })),
    cfg_MatItems: [
      ['A01', 'AC 60/70', '1505010101500000'], ['A02', 'AC 40/50', '1505010101600000'], ['A03', 'PARA AC', ''], ['A04', 'MC-70', '1505010300400000'], ['A05', 'PMA', '1505010400400000'],
      ['A06', 'CSS-1', '1505010200700000'], ['A07', 'CRS-2', '1505010200400000'], ['A08', 'CMS-2h', '1505010200600000'], ['A09', 'CSS-1h', '1505010200800000'], ['A10', 'CSS-1h (EMA)', '1505010200900000'],
      ['A11', 'EAP', '1505010200500000'], ['A12', 'CRS-1P', '']
    ].map((r, i) => ({ item_id: r[0], kind: 'asphalt', name: r[1], unit: 'บาท/ตัน', tpso_code: r[2], sort: i + 1, active: true }))
      .concat(['หินคลุก', 'หินฝุ่น', 'หิน 3/8"', 'หิน 1/2"', 'หิน 3/4"', 'หิน 1"', 'หินผสมคอนกรีต', 'หินใหญ่', 'ทรายผสมคอนกรีต', 'ทรายถม', 'ดินถม', 'วัสดุคัดเลือก "ก"', 'วัสดุลูกรัง']
        .map((n, i) => ({ item_id: 'Q' + pad(i + 1, 2), kind: 'quarry', name: n, unit: 'บาท/ลบ.ม.', tpso_code: '', sort: i + 1, active: true }))),
    cfg_Notify: [{ key: 'meet_new', name: 'ประชุมใหม่ / เลื่อน / ยกเลิก', value: 'ทันที', active: true }, { key: 'meet_morning', name: 'สรุปประชุมประจำวัน', value: '07:30', active: true }, { key: 'meet_before', name: 'เตือนก่อนประชุม', value: '30 นาที', active: true }, { key: 'file_reply', name: 'ตอบกลับเมื่อมีไฟล์ในกลุ่ม', value: 'ลิงก์ Drive + ลิงก์เว็บ', active: true }, { key: 'orders', name: 'งานสั่งการ', value: 'ไม่แจ้งใน LINE', active: false }],
    cfg_Settings: [{ key: 'current_fiscal_year', value: 'auto', note: 'auto = คำนวณจากวันที่' }, { key: 'fiscal_start', value: '01-10', note: '' }, { key: 'lock_closed_years', value: 'TRUE', note: '' }, { key: 'fuel_provinces', value: 'แพร่, น่าน, พะเยา, เชียงราย, กรุงเทพฯ', note: '' }, { key: 'fuel_types', value: 'ดีเซล, แก๊สโซฮอล์ 95', note: '' }],
    cfg_LeaveKinds: [['sick', 'ลาป่วย', '#FF3B30'], ['personal', 'ลากิจส่วนตัว', '#FF9F0A'], ['vacation', 'ลาพักผ่อน', '#30B0C7'], ['maternity', 'ลาคลอดบุตร', '#AF52DE'], ['ordain', 'ลาอุปสมบท', '#007AFF'], ['other', 'อื่นๆ', '#8E8E93']]
      .map((r) => ({ kind_id: r[0], name: r[1], color: r[2], active: true }))
  };
  const av = (k) => 'icons/avatars/av-' + k + '.svg';
  const Users = [
    ['P01', '[หัวหน้าส่วน]', 'พี่ใหญ่', 'หัวหน้าส่วนแผนงาน', 'หัวหน้า', av('h'), 'head01', '081-111-2200', '1200', 'head.plan@doh.go.th', false],
    ['P02', '[วิศวกร ก]', 'ชัย', 'วิศวกรโยธาชำนาญการ', 'วิศวกร', av('e1'), 'admin.plan', '081-234-5678', '1205', 'somchai.w@doh.go.th', true],
    ['P03', '[วิศวกร ข]', 'ฝน', 'วิศวกรโยธาปฏิบัติการ', 'วิศวกร', av('e2'), 'fon.k', '086-777-1234', '1206', 'fon.k@doh.go.th', false],
    ['P04', '[นายช่าง ก]', 'ต้น', 'นายช่างโยธาชำนาญงาน', 'นายช่าง', av('t1'), 'ton.k', '089-555-0101', '1211', 'ton.k@doh.go.th', false],
    ['P05', '[นายช่าง ข]', '', 'นายช่างโยธาปฏิบัติงาน', 'นายช่าง', '', 'boss.n', '', '1212', '', false, 'pending'],
    ['P06', '[ธุรการ]', 'แอน', 'เจ้าพนักงานธุรการ', 'ธุรการ', av('d'), 'ann.s', '083-222-4455', '1201', 'ann.s@doh.go.th', false],
    ['P07', '[พนักงานบริการ]', 'นิด', 'พนักงานบริการ', 'พนักงานบริการ', av('s1'), 'service.p', '084-333-6677', '1215', '', false, 'active', true],
    ['P08', '[พขร.]', 'เอก', 'ลูกจ้างชั่วคราว (พนักงานขับรถ)', 'ลูกจ้างชั่วคราว (พขร.)', '', 'driver.p', '', '1216', '', false, 'active', true],
    ['G01', 'ผู้เยี่ยมชม สทล.', '', '—', 'ผู้เยี่ยมชม', '', 'guest.region', '', '', '', false],
    // สมาชิกแขวง (รหัส K • สังกัดแขวง) — แยกจากบุคลากรส่วนแผนงาน
    ['K0001', '[เจ้าหน้าที่แขวง 1]', 'บี', 'นายช่างโยธาปฏิบัติงาน', 'สมาชิกแขวง', '', 'khwaeng1', '082-000-1111', '', '', false, 'active', true, 'แขวง 1'],
    ['K0002', '[เจ้าหน้าที่แขวง 3]', '', 'วิศวกรโยธาปฏิบัติการ', 'สมาชิกแขวง', '', 'khwaeng3', '', '', '', false, 'pending', true, 'แขวง 3']
  ].map((r) => ({ user_id: r[0], full_name: r[1], nickname: r[2], position: r[3], role: r[4], line_picture_url: r[5], username: r[6], phone: r[7], ext: r[8], email: r[9], is_admin: r[10], status: r[11] || 'active', has_line: !r[12] && r[4] !== 'ผู้เยี่ยมชม', _pw: r[6] ? 'demo1234' : '', unit: r[13] || '', can_edit_price: ['P01', 'P02', 'P03', 'P06'].includes(r[0]) }));

  // แผนงาน 3 ปี (อัลกอริทึมเดียวกับหน้าต้นแบบ)
  const BASE = [12, 5, 3, 6, 9, 3, 2], PEND = [3, 1, 0, 4, 0, 4, 4], SCALE = { 2568: 0.8, 2569: 0.9, 2570: 1 };
  const WORK = {
    'สผ.': [['22000', 'งานเสริมผิวแอสฟัลต์'], ['21500', 'งานฉาบผิวแอสฟัลต์ (Slurry Seal)'], ['21600', 'งานฉาบผิวแอสฟัลต์ (Cape Seal)'], ['22100', 'งานบูรณะทางผิวแอสฟัลต์']],
    'สร.': [['24000', 'งานปรับปรุงทางแยก'], ['24100', 'งานขยายผิวจราจร'], ['24200', 'งานก่อสร้างสะพาน']],
    'สร. (งานอาคาร)': [['31000', 'งานปรับปรุงอาคารที่ทำการ'], ['31100', 'งานก่อสร้างอาคารที่ทำการ'], ['31200', 'งานก่อสร้างบ้านพักข้าราชการ']],
    'สป.': [['25000', 'งานติดตั้งไฟฟ้าแสงสว่าง'], ['25100', 'งานติดตั้งป้ายจราจร'], ['25200', 'งานตีเส้นจราจร']],
    'สบ.': [['23100', 'งานติดตั้งราวกันอันตราย'], ['23200', 'งานแก้ไขจุดเสี่ยงอันตราย'], ['23300', 'งานติดตั้งไฟสัญญาณจราจร']],
    'จังหวัด': [['22000', 'งานเสริมผิวแอสฟัลต์'], ['24100', 'งานขยายผิวจราจร']],
    'กลุ่มจังหวัด': [['22000', 'งานเสริมผิวแอสฟัลต์'], ['24100', 'งานขยายผิวจราจร']]
  };
  const ROADS = { 'เขต': [], 'แขวง 1': ['ทล.101', 'ทล.1083', 'ทล.11', 'ทล.1023'], 'แขวง 2': ['ทล.1080', 'ทล.1081', 'ทล.102'], 'แขวง 3': ['ทล.101', 'ทล.1251', 'ทล.1154'], 'แขวง 4': ['ทล.1101', 'ทล.1020', 'ทล.1021'], 'แขวง 5': ['ทล.1124', 'ทล.103'], 'แขวง 6': ['ทล.1091', 'ทล.1150'] };
  const REASONS = ['ปริมาณงานไม่ตรงแบบ', 'ขาดภาพถ่ายสภาพทาง', 'ราคากลางไม่เป็นปัจจุบัน', 'แบบรูปไม่ครบชุด', 'ช่วง กม. ไม่ตรงผลสำรวจ'];
  const Plans = [], Segments = [], StatusLog = [];
  let lg = 0;
  [2568, 2569, 2570].forEach((y) => {
    let seq = 0;
    UNITS.forEach((u, ui) => OFF.forEach((o, oi) => {
      const n = Math.round((ui === 0 ? (oi === 2 ? 28 : 0) : Math.max(0, BASE[oi] + ((ui * 7 + oi * 3) % 5) - 2)) * SCALE[y]);
      for (let k = 0; k < n; k++) {
        const r = (k * 7 + ui * 3 + oi * 2) % 20, p = PEND[ui];
        let g = y === 2570 ? (r < p ? 0 : r < p + 4 ? 1 : r < p + 6 ? 2 : r < p + 13 ? 3 : 4) : ((y === 2569 && r < 1) ? 3 : 4);
        const b = (1.2 + ((k * 13 + ui * 5 + oi * 7) % 40) / 10) * (y === 2568 ? 0.92 : y === 2569 ? 0.96 : 1);
        const cb = ((k + oi) % 4 === 0) ? b * 0.94 : b;
        const w = WORK[o][(k + ui) % WORK[o].length];
        const id = `PL-${y}-${pad(++seq)}`;
        let segs = [];
        if (o !== 'สร. (งานอาคาร)' && ROADS[u].length) {
          for (let s = 0; s < (k % 5 === 0 ? 2 : 1); s++) {
            const a = (((k * 7 + oi * 11 + s * 23 + ui * 5) % 140) + s * 0.5) * 1000, len = (0.5 + ((k + s + oi) % 6) * 0.5) * 1000;
            segs.push({ road: ROADS[u][(k + s + oi) % ROADS[u].length], km_from_m: a, km_to_m: a + len, side: ['LT.,RT.', 'LT.', 'RT.'][(k + s) % 3] });
          }
        }
        let code = w[0], name = w[1], budget = Math.round(b * 1000) * 1000, cut = Math.round(cb * 1000) * 1000, reasons = [];
        const nR = g === 2 ? 1 + (k % 2) : (g >= 3 && r % 3 === 0 ? 1 : 0);
        for (let q = 0; q < nR; q++) reasons.push(REASONS[(k + q + oi) % REASONS.length]);
        if (y === 2570 && ui === 1 && oi === 0 && k === 0) { code = '22000'; name = 'งานเสริมผิวแอสฟัลต์'; segs = [{ road: 'ทล.101', km_from_m: 1000, km_to_m: 3000, side: 'LT.,RT.' }, { road: 'ทล.1083', km_from_m: 5200, km_to_m: 6000, side: 'LT.' }]; budget = 4500000; cut = 4230000; g = 1; reasons = []; }
        if (y === 2570 && ui === 1 && oi === 0 && k === 1) { code = '22000'; name = 'งานเสริมผิวแอสฟัลต์'; segs = [{ road: 'ทล.11', km_from_m: 120000, km_to_m: 122500, side: 'RT.' }]; budget = 3200000; cut = 3200000; g = 2; reasons = ['ปริมาณงานไม่ตรงแบบ', 'ขาดภาพถ่ายสภาพทาง']; }
        if (y === 2570 && ui === 1 && oi === 0 && k === 11) { code = '21500'; name = 'งานฉาบผิวแอสฟัลต์ (Slurry Seal)'; segs = [{ road: 'ทล.1023', km_from_m: 12000, km_to_m: 18000, side: 'LT.,RT.' }]; budget = 2650000; cut = 2650000; g = 0; reasons = []; }
        let status = g === 0 ? (ui === 0 ? 's0' : 's1') : 's' + (g + 1);
        if (status === 's5' && k % 6) status = 's' + (5 + (k % 6));   // บางแผนเข้าขั้นจัดซื้อจัดจ้างแล้ว
        Plans.push({ plan_id: id, fiscal_year: y, unit: u, office: o, work_code: code, work_name: name, budget, budget_cut: cut, status, created_by: 'P06', created_at: `${y - 544}-09-25T11:00:00`, note: '' });
        segs.forEach((s, i) => Segments.push(Object.assign({ seg_id: id + '-S' + (i + 1), plan_id: id, seq: i + 1 }, s)));
        const base = new Date(y - 544, 9, 1);
        if (g >= 1) StatusLog.push({ log_id: 'LG-' + pad(++lg), plan_id: id, from_status: ui ? 's1' : 's0', to_status: 's2', reason: '', round_no: '', by_user: 'P06', at: `${y - 544}-10-01T09:20:00` });
        reasons.forEach((rs, i) => StatusLog.push({ log_id: 'LG-' + pad(++lg), plan_id: id, from_status: 's2', to_status: 's3', reason: rs, round_no: i + 1, by_user: REV[u] || 'P02', at: `${y - 544}-10-0${3 + i * 5}T14:00:00` }));
        if (g >= 3) StatusLog.push({ log_id: 'LG-' + pad(++lg), plan_id: id, from_status: 's2', to_status: 's4', reason: '', round_no: '', by_user: REV[u] || 'P02', at: `${y - 544}-10-11T10:00:00` });
        if (g >= 4) StatusLog.push({ log_id: 'LG-' + pad(++lg), plan_id: id, from_status: 's4', to_status: 's5', reason: '', round_no: '', by_user: 'P06', at: `${y - 543}-01-15T10:00:00` });
        void base;
      }
    }));
  });

  const d = (off) => { const x = new Date(); x.setDate(x.getDate() + off); return `${x.getFullYear()}-${pad(x.getMonth() + 1, 2)}-${pad(x.getDate(), 2)}`; };
  const Meetings = [
    ['MT-0001', d(-6), '09:00', '12:00', 'meet', 'ประชุมประจำเดือนส่วนแผนงาน', 'ห้องประชุมชั้น 2', '', '', 'FL-0005'],
    ['MT-0002', d(2), '09:30', '12:00', 'online', 'ประชุมติดตามแผนงบประมาณ ปี 2570', 'ห้องประชุมชั้น 2 / Zoom', 'https://zoom.us/', '', 'FL-0001'],
    ['MT-0003', d(2), '13:30', '16:00', 'field', 'ตรวจแผนงานร่วมกับแขวง 3', 'แขวงทางหลวงน่านที่ 1', '', '', '', 18.7826, 100.7787],
    ['MT-0004', d(4), '10:00', '11:30', 'online', 'ชี้แจงคำขอ สร. (งานอาคาร) ทุกแขวง', 'Zoom', 'https://zoom.us/', '', ''],
    ['MT-0005', d(7), '10:00', '12:00', 'inspect', 'ตรวจรับงานเสริมผิวแอสฟัลต์ ทล.1124', 'หน้างาน แขวง 5', '', '', ''],
    ['MT-0006', d(15), '10:00', '12:00', 'online', 'ประชุมพิจารณาแผนกับกรม', 'Zoom', 'https://zoom.us/', '', 'FL-0006'],
    ['MT-0007', d(9), '09:30', '12:00', 'meet', 'ประชุมร่วมสำนักงานจังหวัดแพร่', 'ศาลากลางจังหวัดแพร่', '', '', '', 18.1450, 100.1405]
  ].map((r) => ({ meeting_id: r[0], date: r[1], start: r[2], end: r[3], kind: r[4], title: r[5], place: r[6], online_link: r[7], plan_id: r[8], file_id: r[9], notify_line: true, status: 'normal', created_by: 'P06', lat: r[10] ?? '', lng: r[11] ?? '', map_url: '' }));
  const MA = { 'MT-0001': ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08'], 'MT-0002': ['P01', 'P02', 'P03', 'P06'], 'MT-0003': ['P03', 'P04'], 'MT-0004': ['P02', 'P05'], 'MT-0005': ['P04', 'P05'], 'MT-0006': ['P01', 'P02'] };
  const MeetingAttendees = []; Object.keys(MA).forEach((m) => MA[m].forEach((u) => MeetingAttendees.push({ meeting_id: m, user_id: u })));
  const Orders = [
    ['OD-0001', 'ทล 0811/2231', 'ขอข้อมูลแผนงาน สร. (งานอาคาร) ปี 2571 ทุกแขวง', 'มอบ วศ. รวบรวมเสนอ', d(2), 'doing', ['P02', 'P05']],
    ['OD-0002', 'ทล 0811/2198', 'จัดทำสรุปผลการเบิกจ่ายไตรมาส 4', 'ดำเนินการด่วน', d(-3), 'doing', ['P02']],
    ['OD-0003', 'ทล 0811/2240', 'ตรวจสอบราคากลางงานไฟฟ้าแสงสว่าง แขวง 4', 'ตรวจและรายงาน', d(8), 'ack', ['P03']],
    ['OD-0004', 'ทล 0811/2245', 'เตรียมข้อมูลประกอบการประชุมกับกรม', 'เตรียมสไลด์และตาราง', d(14), 'ack', ['P03', 'P06']],
    ['OD-0005', 'ทล 0811/2150', 'สำรวจความต้องการครุภัณฑ์ปี 2571', 'ทราบ ดำเนินการ', d(-7), 'done', ['P04']]
  ];
  const OrderAssignees = [];
  const OrdersRows = Orders.map((r) => { r[6].forEach((u) => OrderAssignees.push({ order_id: r[0], user_id: u })); return { order_id: r[0], doc_no: r[1], title: r[2], instruction: r[3], ordered_by: 'P01', due_date: r[4], status: r[5], file_id: '', created_by: 'P06', created_at: nowIso() }; });
  const Files = [
    ['FL-0001', 'หนังสือเชิญประชุม_ติดตามแผน2570.pdf', 'pdf', 1250000, 'P06', 0, '', '', ''],
    ['FL-0002', 'ราคาสืบ_วัสดุ_ต.ค.69.xlsx', 'xlsx', 86000, 'P04', 0, '', '', ''],
    ['FL-0003', 'แบบ_ทล1023_slurry_seal.pdf', 'pdf', 4800000, 'P03', -1, '', '', ''],
    ['FL-0004', 'บันทึกข้อความ_ขอข้อมูล_สร.docx', 'docx', 120000, 'P06', -3, '', '', ''],
    ['FL-0005', 'ระเบียบวาระประชุม_ประจำเดือน.pdf', 'pdf', 640000, 'P06', -9, 'หนังสือประชุม', 'meeting', 'MT-0001'],
    ['FL-0006', 'หนังสือเชิญ_ประชุมกับกรม.pdf', 'pdf', 410000, 'P06', -10, 'หนังสือประชุม', 'meeting', 'MT-0006'],
    ['FL-0007', 'แผนงาน_สผ_แขวง1_2570.xlsx', 'xlsx', 210000, 'P02', -10, 'แผนงาน', 'plan', 'PL-2570-0002'],
    ['FL-0008', 'คำสั่งแต่งตั้งคณะทำงานจัดทำแผน.pdf', 'pdf', 310000, 'P06', -14, 'งานสั่งการ', 'order', 'OD-0005']
  ].map((r) => ({ file_id: r[0], name: r[1], ext: r[2], size_bytes: r[3], sent_by: r[4], sent_at: d(r[5]) + 'T10:00:00', category: r[6], link_type: r[7], link_id: r[8], drive_file_id: '', drive_url: 'https://drive.google.com/', line_message_id: '' }));
  const Fuel = [];
  const PROV = [['แพร่', 32.94, 37.75], ['น่าน', 33.14, 37.95], ['พะเยา', 33.04, 37.85], ['เชียงราย', 33.09, 37.90], ['กรุงเทพฯ', 32.04, 36.85]];
  // ย้อนหลัง 12 เดือน แบบ PTT OR (บันทึกเฉพาะวันที่ราคาเปลี่ยน ~ทุก 4–9 วัน) • วันนี้มีราคาทุกจังหวัด
  const FT = [['ดีเซล', 1, 0.9], ['แก๊สโซฮอล์ 95', 2, 1.1], ['แก๊สโซฮอล์ 91', 2, 0.75], ['ดีเซล B20', 1, 0.6]];
  const lvl = FT.map(() => 0);
  for (let i = 365; i >= 0; i--) {
    const change = i === 365 || i === 0 || (i * 7 + 3) % 11 === 0 || (i % 13 === 0);
    if (!change) continue;
    FT.forEach((f, k) => { lvl[k] = +(Math.sin(i / 41 + k) * 1.1 + Math.cos(i / 17) * 0.45 - (i / 365) * 0.6).toFixed(2); });
    PROV.forEach((p) => FT.forEach((f, k) => Fuel.push({ date: d(-i), province: p[0], fuel: f[0], price: +(p[f[1]] + (k === 2 ? -0.37 : k === 3 ? -0.5 : 0) + lvl[k] * f[2]).toFixed(2), source: 'ตัวอย่าง' })));
  }
  const Leaves = [
    ['LV-0001', 'P03', 'vacation', d(3), d(5), 'พักผ่อนประจำปี'],
    ['LV-0002', 'P04', 'sick', d(1), d(1), ''],
    ['LV-0003', 'P06', 'personal', d(-2), d(-2), 'ธุระส่วนตัว']
  ].map((r) => ({ leave_id: r[0], user_id: r[1], kind: r[2], date_from: r[3], date_to: r[4], note: r[5], created_by: r[1], created_at: nowIso() }));
  const ym = (off) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() + off); return x.getFullYear() + '-' + pad(x.getMonth() + 1, 2); };
  const MatDocs = [], MatPrices = [], PV = ['แพร่', 'น่าน', 'พะเยา', 'เชียงราย'];
  const doc = (kind, source, period, extra, rows) => {
    const id = 'MD-' + pad(MatDocs.length + 1);
    const auto = ['พาณิชย์', 'พาณิชย์จังหวัด'].includes(source), by = auto ? 'auto' : 'P06', at = auto ? d(-1) + 'T05:12:00' : d(-3) + 'T14:25:00';
    MatDocs.push(Object.assign({ doc_id: id, kind, source, period, doc_no: '', doc_date: '', note: '', file_url: '', created_by: by, created_at: at, updated_by: by, updated_at: at }, extra));
    rows.forEach((r) => MatPrices.push(Object.assign({ doc_id: id, area: '-', price: '', price2: '', unit: '' }, r)));
  };
  const TPSO = { 'AC 60/70': 43366.67, 'AC 40/50': 51800, 'MC-70': 51730, PMA: 62150, 'CSS-1': 36013.33, 'CRS-2': 35946.67, 'CMS-2h': 36893.33, 'CSS-1h': 42000, 'CSS-1h (EMA)': 50500, EAP: 39326.67 };
  // พาณิชย์ กทม. ประกาศย้อนหลัง 1 เดือน (เดือนนี้ใช้ราคาประกาศเดือนก่อน) → ข้อมูลตัวอย่างถึงเดือนก่อนเท่านั้น
  doc('asphalt', 'พาณิชย์', ym(-2), { note: 'ราคาส่วนกลาง • ไม่รวม VAT' }, Object.entries(TPSO).map(([item, p]) => ({ item, price: p, unit: 'ตัน' })));
  doc('asphalt', 'พาณิชย์', ym(-1), { note: 'ราคาส่วนกลาง • ไม่รวม VAT' }, Object.entries(TPSO).map(([item, p]) => ({ item, price: +(p * 1.012).toFixed(2), unit: 'ตัน' })));
  const TIPCO = { 'AC 60/70': [41300, 8960], 'AC 40/50': [44800, 9660], 'PARA AC': [49300, 10560], 'MC-70': [60800, 12860], PMA: [54300, 11560], 'CSS-1': [36300, 7960], 'CRS-2': [36100, 7920], 'CMS-2h': [36500, 8000], 'CSS-1h': [36500, 8000], 'CSS-1h (EMA)': [46000, 9900], EAP: [41500, 9000], 'CRS-1P': [51700, 11040] };
  doc('asphalt', 'Tipco', ym(-1), { doc_no: 'QUO.013/2569', doc_date: ym(-1) + '-01' }, Object.entries(TIPCO).map(([item, p]) => ({ item, price: p[0], price2: p[1] })));
  const QUARRY = { หินคลุก: [290, 380, 300, 310], หินฝุ่น: [320, 410, 350, 330], 'หิน 3/8"': [350, 420, 400, 410], 'หิน 1/2"': [430, 450, 420, 440], 'หิน 3/4"': [430, 420, 410, 410], 'หิน 1"': [430, 420, 410, 410], หินผสมคอนกรีต: [430, 420, 390, 410], หินใหญ่: [410, 380, 400, 410], ทรายผสมคอนกรีต: [350, 440, 190, 140], ทรายถม: [200, 250, 140, 120], ดินถม: [30, 30, 30, 30], 'วัสดุคัดเลือก "ก"': [40, 40, 40, 40], วัสดุลูกรัง: [50, 50, 50, 50] };
  doc('quarry', 'สทล.2', d(-28), { doc_no: 'สรุปราคาวัสดุที่แหล่ง ปีงบ 2570', note: 'ไม่รวม VAT 7%' }, Object.entries(QUARRY).flatMap(([item, ps]) => ps.map((price, i) => ({ item, area: PV[i], price }))));
  // คอนกรีตผสมเสร็จ: ชื่อจริงจากพาณิชย์ (ช่องว่าง/ตรา/สะกดไม่สม่ำเสมอ) • จังหวัดละ 2–3 ยี่ห้อ
  const CONC = [[180, 140, 1985.98], [210, 180, 2032.71], [240, 210, 2079.44], [280, 240, 2149.53], [320, 280, 2126.17]];
  const BRANDS = [[' ตรานกอินทรี', 0], [' ตรา ทีพีไอ', -160], ['  ตราซีแพค', 40], [' ตรา SCG', 90], ['  ปูนซีเมนต์นครหลวง', 60]];
  const CB = { 'แพร่': [0, 1], 'น่าน': [2, 3], 'พะเยา': [0, 2, 3], 'เชียงราย': [3, 4] };
  doc('concrete', 'พาณิชย์จังหวัด', ym(-1), { note: 'ไม่รวม VAT' }, PV.flatMap((a, i) => CB[a].flatMap((bi) => CONC.map(([c, y, p]) => ({ item: `คอนกรีตผสมเสร็จรูปลูกบาศก์ ${c} กก./ตร.ซม. และ${bi === 2 ? ' ' : ''}รูปทรงกระบอก ${y} กก./ตร.ซม.${BRANDS[bi][0]}`, area: a, price: +(p + BRANDS[bi][1] + i * 25).toFixed(2), unit: 'ลบ.ม.' })))));
  doc('cement', 'พาณิชย์จังหวัด', ym(-1), { note: 'ไม่รวม VAT' }, PV.flatMap((a, i) => [['ปูนซีเมนต์ไฮดรอลิก สำหรับงานโครงสร้าง มอก. 2594-2567 บรรจุ 50 กก./ถุง ตราเอสซีจี (คาร์บอนต่ำ)', 3266.36], ['ปูนซีเมนต์ไฮดรอลิก สำหรับงานโครงสร้างและหล่อ มอก. 2594-2567 บรรจุ 50 กก./ถุง ตราทีพีไอ รุ่นปูนแดง 299 (ลดโลกร้อน)', 2887.85], ['ปูนซีเมนต์ผสม สำหรับงานก่อ ฉาบ และเท มอก. 80-2566 บรรจุ 50 กก./ถุง ตราเสือ (คาร์บอนต่ำ)', 3198.13]].map(([item, p]) => ({ item, area: a, price: +(p + i * 20).toFixed(2), unit: 'ตัน' }))));
  const STEEL = [['เหล็กเส้นกลมผิวข้ออ้อย SD.40 มอก. 24-2559 ขนาดเส้นผ่านศูนย์กลาง 12 มม. ยาว 10 เมตร', 19300], ['เหล็กเส้นกลมผิวข้ออ้อย SD.50 มอก. 24-2559 ขนาดเส้นผ่านศูนย์กลาง 16 มม. ยาว 10 เมตร', 19900], ['เหล็กเส้นกลมผิวเรียบ SR.24 มอก. 20-2559 ขนาดเส้นผ่านศูนย์กลาง 9 มม. ยาว 10 เมตร', 19450], ['เหล็กเส้นกลมผิวข้ออ้อย SD.40 มอก. 24-2559 ขนาดเส้นผ่านศูนย์กลาง 16 มม. ยาว 10 เมตร', 19100], ['เหล็กเส้นกลมผิวเรียบ SR.24 มอก. 20-2559 ขนาดเส้นผ่านศูนย์กลาง 6 มม. ยาว 10 เมตร', 20200], ['เหล็กเส้นกลมผิวข้ออ้อย SD.40 (Tempcore) มอก. 24-2559 ขนาดเส้นผ่านศูนย์กลาง 12 มม. ยาว 10 เมตร', 19500]];
  doc('steel', 'พาณิชย์จังหวัด', ym(-1), { note: 'ไม่รวม VAT • กรุงเทพฯ = ราคาส่วนกลาง' }, ['กรุงเทพฯ'].concat(PV).flatMap((a, i) => STEEL.map(([item, p]) => ({ item, area: a, price: i ? +(p * (1.12 + i * 0.02)).toFixed(2) : p, unit: 'ตัน' }))));
  const DIA = ['0.30', '0.40', '0.60', '0.80', '1.00', '1.20', '1.50'];
  const pipe = (unit, rows) => doc('pipe', unit, ym(-1), { doc_no: 'ข้อมูลราคาและแหล่งวัสดุ สทล.2', note: 'ราคา ณ แหล่ง บาท/ม. • ไม่รวม VAT 7% • ไม่รวมค่าขนส่ง' }, rows.flatMap(([f, loc, c2, c3]) => DIA.map((d, i) => ({ item: f, area: d, price: c2[i] ?? '', price2: c3[i] ?? '', unit: loc })).filter((r) => r.price !== '' || r.price2 !== '')));
  pipe('แขวง 1', [['โรงหล่อท่อ หจก.โชคจรรคอนกรีต', 'ทล.101 กม.231+800 LT • ต.แม่จั๊วะ อ.เด่นชัย จ.แพร่ • 17.99375, 100.09818', [null, 611, 845, 1430, 2730, 3705], [null, 470, 650, 1100, 2100, 2850]],
    ['โรงหล่อท่อ หจก.โกศัยคอนกรีต', 'ทล.129 กม.2+100 LT • ต.นาจักร อ.เมือง จ.แพร่ • 18.120443, 100.15543', [null, 732, 1224, 2280, 3144, 5100], [null, 576, 972, 1800, 2520, 4080]]]);
  pipe('แขวง 3', [['โรงหล่อท่อ บจก.ทรัพย์แสงดาว', 'ทล.101 กม.357+755 RT • ต.ดู่ใต้ อ.เมือง จ.น่าน • 18.703817, 100.74942', [null, 900, 1350, 2450, 3500, 5600, 8500], [null, 780, 1180, 1950, 2750, 4500, 7200]]]);
  // ท่อ คสล. จากพาณิชย์จังหวัด (บางจังหวัดเท่านั้น) — ชื่อจริงจาก index-api.tpso.go.th
  const TP = { 'แพร่': [[3, '0.30', 467.29], [3, '0.80', 1098.13], [3, '1.00', 2009.35]], 'น่าน': [[3, '0.30', 480], [3, '0.40', 650], [3, '0.60', 985], [3, '0.80', 1660], [3, '1.00', 2300], [3, '1.20', 2610]],
    'เชียงราย': [[3, '0.30', 401.87], [3, '0.40', 485.98], [3, '0.60', 700.93], [3, '1.00', 1883.18], [2, '0.30', 457.94], [2, '0.60', 887.85], [2, '1.00', 2485.98], ['3/60', '0.30', 420.5]] };
  doc('pipe', 'พาณิชย์จังหวัด', ym(-1), { note: 'ไม่รวม VAT' }, Object.entries(TP).flatMap(([a, rs]) => rs.map(([c, x, p]) => ({ item: c === '3/60' ? `ท่อระบายน้ำคอนกรีตเสริมเหล็ก ปากลิ้นราง ชั้น 3 (มอก.128/2560) ยาว 1 เมตร ศก. ${x} ม.` : `ท่อระบายน้ำคอนกรีตเสริมเหล็ก  ปากลิ้นราง ชั้น ${c}   ยาว 1 เมตร   ศก. ${x} ม.`, area: a, price: p, unit: 'ท่อน' }))));
  doc('asphalt', 'Asian Asphalt', ym(-1), { doc_no: 'AA-2569/11' }, Object.entries(TIPCO).filter(([k]) => /AC|CSS|CRS/.test(k)).map(([item, p]) => ({ item, price: p[0] - 700, price2: p[1] - 150 })));
  doc('asphalt', 'Zola', ym(-1), { doc_no: 'ZL-11/69' }, Object.entries(TIPCO).filter(([k]) => /AC|PMA/.test(k)).map(([item, p]) => ({ item, price: p[0] + 400, price2: p[1] })));
  // แหล่งวัสดุพร้อมพิกัด (ตัวอย่างจากตารางสรุปแหล่งวัสดุ สทล.2) — ตรวจแผน › เทียบแหล่งวัสดุ
  const HIN = ['หิน 3/8"', 'หิน 1/2"', 'หิน 3/4"', 'หิน 1"', 'หินใหญ่', 'หินผสมคอนกรีต', 'หินคลุก', 'หินฝุ่น'];
  const SAI = ['ทรายถมคันทาง (ไม่รวมค่าขุด)', 'ทรายรองพื้นใต้ผิวคอนกรีต (ไม่รวมค่าขุด)', 'ทรายผสมคอนกรีต (ไม่รวมค่าขุด)'];
  const pr = (names, vals, unit) => JSON.stringify(names.map((item, i) => ({ item, price: vals[i], unit })).filter((r) => r.price));
  const MatSources = [
    ['หิน', 'โรงโม่หินศักดาพร', 'แพร่', 'แพร่', 'ทล. 11 กม. 413+415 LT 7.300 กม.', 'ต.แม่ปาน อ.ลอง จ.แพร่', 18.016558, 99.950672, pr(HIN, [320, 410, 410, 410, 410, 410, 260, 290], 'ลบ.ม.')],
    ['หิน', 'โรงโม่หินแพร่วิศวกรรม', 'แพร่', 'แพร่', 'ทล. 1023 กม. 24+250 RT 14.000 กม.', 'ต.เวียงต้า อ.ลอง จ.แพร่', 18.239526, 100.004812, pr(HIN, [400, 480, 450, 450, 450, 450, 350, 420], 'ลบ.ม.')],
    ['หิน', 'โรงโม่หินแพร่ศิลา', 'แพร่', 'แพร่', 'ทล. 101 กม. 280+900 RT 4.700 กม.', 'ต.ร้องกวาง อ.ร้องกวาง จ.แพร่', 18.337863, 100.346447, pr(HIN, [375, 450, 450, 450, 480, 0, 300, 375], 'ลบ.ม.')],
    ['หิน', 'โรงโม่หิน ส. เต็งไตรรัตน์', 'น่านที่ 2', 'น่าน', 'ทล. 101 กม. 376+525 LT 2.300 กม.', 'ต.ผาสิงห์ อ.เมือง จ.น่าน', 18.823061, 100.735472, pr(HIN, [800, 840, 800, 800, 820, 0, 780, 840], 'ลบ.ม.')],
    ['ทราย', 'ท่าทรายวินัย', 'แพร่', 'แพร่', 'ทล. 101 กม. 6+500 LT 2.800 กม.', 'ต.ทุ่งกวาว อ.เมือง จ.แพร่', 18.156255, 100.147466, pr(SAI, [250, 400, 400], 'ลบ.ม.')],
    ['ทราย', 'ท่าทราย ส.น่านชลธาร', 'น่านที่ 1', 'น่าน', 'ทล. 1091 กม. 130+327 LT 0.100 กม.', 'ต.ห้วยแก้ว อ.เวียงสา จ.น่าน', 18.795988, 100.730016, pr(SAI, [650, 600, 800], 'ลบ.ม.')],
    ['ดิน/ลูกรัง', 'บ่อนางคำ', 'แพร่', 'แพร่', 'ทล. 101 กม. 257+600 RT 1.000 กม.', 'ต.แม่หล่าย อ.เมือง จ.แพร่', 18.19729, 100.203462, pr(['ลูกรังรองพื้นทาง (ไม่รวมค่าขุด)', 'วัสดุคัดเลือก "ก" (ไม่รวมค่าขุด)', 'ดินถมคันทาง (ไม่รวมค่าขุด)'], [50, 40, 30], 'ลบ.ม.')],
    ['ท่อ คสล.', 'โรงหล่อท่อ หจก. โกศัยคอนกรีต', '', 'แพร่', 'ทล.129 กม. 2+100 LT 0.300 กม.', 'ต.นาจักร อ.เมือง จ.แพร่', 18.120443, 100.15543, pr(DIA.slice(1, 6).map((x) => `ท่อ คสล. ชั้น 3 Ø${x} ม.`), [576, 972, 1800, 2520, 4080], 'ม.')],
    ['ศาลากลาง', 'ศาลากลางจังหวัดแพร่ (ตัวอย่าง)', '', 'แพร่', '', 'อ.เมือง จ.แพร่', 18.1446, 100.1403, '[]', 'แพร่'],
    ['ยางแอสฟัลต์', 'Asian Asphalt • โรงงานลำปาง', '', 'ลำปาง', '', 'จ.ลำปาง (ตัวอย่าง)', 18.2888, 99.4908, '[]', 'Asian Asphalt'],
    ['ยางแอสฟัลต์', 'Tipco • โรงงาน', '', 'นครสวรรค์', '', 'จ.นครสวรรค์ (ตัวอย่าง)', 15.7047, 100.1372, '[]', 'Tipco']
  ].map((r, i) => ({ source_id: 'MS-' + pad(i + 1), kind: r[0], name: r[1], area: r[2], province: r[3], location: r[4], address: r[5], lat: r[6], lng: r[7], prices: r[8], price_date: d(-130), link: r[9] || '', note: '', active: true, updated_by: 'P06', updated_at: nowIso() }));
  // บัญชีรายการวัสดุของราคาสืบ = หัวตารางในไฟล์ สทล.2 (link ว่าง = เทียบราคามติอัตโนมัติจากชื่อ)
  const dig = (n) => [`${n} (รวมค่าขุด)`, `${n} (ไม่รวมค่าขุด)`];
  const MatSourceItems = [
    ['หิน', HIN.slice(0, 6).concat(['หินผสม AC', 'หินคลุก', 'หินฝุ่น'])],
    ['ดิน/ลูกรัง', ['ลูกรังรองพื้นทาง', 'วัสดุคัดเลือก "ก"', 'วัสดุคัดเลือก "ข"', 'ดินถมคันทาง'].flatMap(dig)],
    ['ทราย', ['ทรายถมคันทาง', 'ทรายรองพื้นใต้ผิวคอนกรีต', 'ทรายผสมคอนกรีต', 'ดินถมคันทาง'].flatMap(dig)],
    ['ท่อ คสล.', ['2', '3'].flatMap((c) => DIA.map((x) => `ท่อ คสล. ชั้น ${c} Ø${x} ม.`))]
  ].flatMap(([kind, names]) => names.map((name, i) => ({ kind, name, unit: kind === 'ท่อ คสล.' ? 'ม.' : 'ลบ.ม.', link: '', sort: i + 1, active: true })))
    .map((x, i) => ({ item_id: 'SI-' + pad(i + 1), ...x, updated_by: 'P06', updated_at: nowIso() }));
  const Trips = [{ trip_id: 'TR-0001', date_from: d(1), date_to: d(2), title: 'ตรวจสอบแผนงานร่วมกับแขวง', place: 'แขวงทางหลวงน่านที่ 1', members: 'P03,P04', note: 'รถราชการ', created_by: 'P03', created_at: nowIso() }];
  const RefDocs = [['RD-0001', 'Factor F', 'ตาราง Factor F (ดอกเบี้ย 6%)', 'หนังสือกรมบัญชีกลาง ด่วนที่สุด ที่ กค 0433.2/ว 481 ลว. 26 มิ.ย. 2569', 'Factor F.pdf', 'pdf', 6580902], ['RD-0002', 'ตารางค่าขนส่ง', 'ตารางค่าขนส่งวัสดุก่อสร้าง รถ 6 ล้อ / 10 ล้อ / 10 ล้อพ่วง', 'ราคาน้ำมัน 15.00–50.99 บาท/ลิตร', 'ค่าขนส่ง 10 ล้อ.pdf', 'pdf', 734500], ['RD-0003', 'ตารางค่าดำเนินการและค่าเสื่อมราคา', 'ตารางค่าดำเนินการและค่าเสื่อมราคา', 'หนังสือกรมบัญชีกลาง ที่ กค 0433.2/ว 475', 'Operation.pdf', 'pdf', 8076659]]
    .map((r) => ({ ref_id: r[0], category: r[1], title: r[2], note: r[3], url: 'https://drive.google.com/', drive_file_id: 'demo', file_name: r[4], ext: r[5], size_bytes: r[6], created_by: 'P06', created_at: nowIso() }));
  // เวลาที่ดึงราคาจากเว็บส่วนกลางล่าสุด (เหมือนตาราง price_sync)
  const sync = { fuel: { at: d(0) + 'T05:31:00', rows: 20 } };
  ['asphalt', 'concrete', 'cement', 'steel', 'pipe'].forEach((k) => (sync[k] = { at: d(-1) + 'T05:12:00', rows: 0 }));
  return { cfg, sync, db: { RefDocs, Trips, Plans, Segments, StatusLog, Meetings, MeetingAttendees, Orders: OrdersRows, OrderAssignees, Files, Users, Fuel, Leaves, MatDocs, MatPrices, MatSources, MatSourceItems }, sessions: {} };
}

let DB = null;
function db() {
  if (DB) return DB;
  try { DB = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { DB = null; }
  if (!DB) { DB = seed(); persist(); }
  return DB;
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} }
const DEMO_REGION = { region_id: 'R2', name: 'สำนักงานทางหลวงที่ 2 (แพร่)', short: 'สทล.2 (แพร่)', active: true };
export function resetDemo() { DB = seed(); persist(); }

const pub = (u) => { const o = Object.assign({}, u); delete o._pw; o.has_password = !!u._pw; return o; };
const role = (u) => db().cfg.cfg_Roles.find((r) => r.role === u.role) || {};
const can = (u, k) => T(u.is_admin) || T(role(u)[k]);
const need = (u, k, m) => { if (!can(u, k)) throw new Error(m || 'คุณไม่มีสิทธิ์ทำรายการนี้'); };
const nextId = (rows, key, prefix) => { let m = 0; rows.forEach((r) => { const s = String(r[key]); if (s.indexOf(prefix) === 0) m = Math.max(m, parseInt(s.slice(prefix.length), 10) || 0); }); return prefix + pad(m + 1); };
const upsert = (rows, key, obj) => { const i = rows.findIndex((r) => r[key] === obj[key]); if (i >= 0) { rows[i] = Object.assign({}, rows[i], obj); return rows[i]; } rows.push(obj); return obj; };
const session = (u) => { const t = 'demo-' + Math.random().toString(36).slice(2); db().sessions[t] = u.user_id; persist(); return { token: t, user: pub(u) }; };

/** สมาชิกแขวง (เหมือน khUnit ในหลังบ้าน): unit ชี้ไปหน่วยงานประเภทแขวง */
const khUnit = (u) => { if (!u || T(u.is_admin) || !u.unit) return null; const x = db().cfg.cfg_Units.find((y) => y.name === u.unit); return x && x.kind === 'แขวง' ? x : null; };
const KH_ACTIONS = ['bootstrap', 'logout', 'updateProfile', 'changePassword', 'linkLine', 'fuelHistory'];
/** เหมือน trimFuel ในหลังบ้าน: น้ำมัน 400 วันล่าสุด + ราคาสุดท้ายก่อนช่วงนั้น */
function trimFuel(out) {
  const rows = out.db.Fuel || [], cut = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  out.meta = out.meta || {};
  if (!rows.some((r) => r.date < cut)) { out.meta.fuel_from = ''; return; }
  const lb = {}; rows.forEach((r) => { if (r.date < cut) { const k = r.province + '|' + r.fuel; if (!lb[k] || r.date > lb[k].date) lb[k] = r; } });
  const keep = new Set(Object.values(lb)); out.db.Fuel = rows.filter((r) => r.date >= cut || keep.has(r)); out.meta.fuel_from = cut;
}
const KH_READONLY = 'บัญชีสมาชิกแขวงดูข้อมูลได้อย่างเดียว — การลงทะเบียน/แก้ไขแผนและอัปเดตสถานะทำโดยส่วนแผนงาน';
const needPrice = (u) => { if (T(u.is_admin) || (T(u.can_edit_price) && !khUnit(u))) return; throw new Error('คุณไม่มีสิทธิ์แก้ไขราคาวัสดุ (อ่านอย่างเดียว) — ผู้ดูแลระบบเลือกผู้มีสิทธิ์ได้ที่ ตั้งค่า › ผู้ใช้และการเข้าถึง'); };

/** เหมือน planGate ในหลังบ้าน: edit_plan = ทุกหน่วยงาน • ผู้ตรวจ = เฉพาะแขวงของตัวเอง • สมาชิกแขวง = อ่านอย่างเดียว */
function planGate(u, plan) {
  if (khUnit(u)) throw new Error(KH_READONLY);
  if (can(u, 'edit_plan')) return;
  const mine = (n) => (db().cfg.cfg_Units.find((x) => x.name === n) || {}).reviewer_id === u.user_id;
  const old = plan && plan.plan_id ? db().db.Plans.find((x) => x.plan_id === plan.plan_id) : null;
  if (!plan || !mine(plan.unit) || (old && !mine(old.unit))) throw new Error(`คุณลงทะเบียน/แก้ไขแผนได้เฉพาะแขวงที่คุณเป็นผู้ตรวจ${plan && plan.unit ? ` (${plan.unit} ไม่ใช่แขวงของคุณ)` : ''}`);
}

/** เหมือน segSummary/logKm ในหลังบ้าน: เก็บประวัติแก้ไข กม. */
const kmT = (m) => { const v = Math.round(Number(m) || 0); return Math.floor(v / 1000) + '+' + String(v % 1000).padStart(3, '0'); };
const segSummary = (segs) => segs.map((s) => [s.road, Number(s.km_to_m) > Number(s.km_from_m) ? kmT(s.km_from_m) + '–' + kmT(s.km_to_m) : kmT(s.km_from_m), s.side].filter(Boolean).join(' ')).join(' • ');
function logKm(u, planId, before, after, note) {
  if (before === after) return null;
  const D = db().db; D.KmLog = D.KmLog || [];
  const log = { log_id: nextId(D.KmLog, 'log_id', 'KL-'), plan_id: planId, before, after, note: note || '', by_user: u.user_id, at: nowIso() };
  D.KmLog.push(log); return log;
}

function savePlanCore(u, plan, segments, opts = {}) {
  const D = db().db;
  if (!/^\d{4}$/.test(String(plan.fiscal_year))) throw new Error('ปีงบต้องเป็นตัวเลข 4 หลัก');
  const idc = String(plan.id_code ?? '').trim(), wc = String(plan.work_code ?? '').trim();
  if (!idc && !wc) throw new Error('กรุณาใส่ ID CODE หรือรหัสงาน');
  if (idc && !/^\d{4,12}$/.test(idc)) throw new Error('ID CODE ต้องเป็นตัวเลข');
  if (wc && !/^\d{4,12}$/.test(wc)) throw new Error('รหัสงานต้องเป็นตัวเลข');
  if (!String(plan.work_name || '').trim()) throw new Error('กรุณาใส่ชื่องาน');
  if (!(Number(plan.budget) > 0)) throw new Error('งบประมาณต้องมากกว่า 0');
  if (plan.budget_cut === '' || plan.budget_cut == null) plan.budget_cut = plan.budget;
  if (Number(plan.budget_cut) > Number(plan.budget)) throw new Error('วงเงินหลังปรับลดต้องไม่เกินงบที่ได้รับ');
  if (!db().cfg.cfg_Units.some((x) => x.name === plan.unit)) throw new Error('ไม่รู้จักหน่วยงาน "' + plan.unit + '"');
  const dupId = idc && db().db.Plans.find((x) => Number(x.fiscal_year) === Number(plan.fiscal_year) && x.id_code === idc && x.plan_id !== plan.plan_id);
  if (dupId) throw new Error(`ID CODE ${idc} มีอยู่แล้วในปีงบ ${plan.fiscal_year} (${dupId.plan_id}) — แก้ไขแผนเดิมแทน`);
  if (!db().cfg.cfg_Offices.some((x) => x.short === plan.office)) throw new Error('ไม่รู้จักสำนัก "' + plan.office + '"');
  segments.forEach((s, i) => { if (!(Number(s.km_to_m) >= Number(s.km_from_m))) throw new Error('ช่วงที่ ' + (i + 1) + ': กม.สิ้นสุด ต้องไม่น้อยกว่า กม.เริ่ม'); });
  const isNew = !plan.plan_id, oldSegs = isNew ? [] : D.Segments.filter((s) => s.plan_id === plan.plan_id).sort((a, b) => a.seq - b.seq);
  if (!plan.plan_id) {
    plan.plan_id = nextId(D.Plans, 'plan_id', 'PL-' + plan.fiscal_year + '-');
    plan.created_by = u.user_id; plan.created_at = nowIso();
    plan.status = plan.status || ((db().cfg.cfg_Units.find((x) => x.name === plan.unit) || {}).kind === 'เขต' ? 's0' : 's1');
  }
  plan.fiscal_year = Number(plan.fiscal_year); plan.budget = Number(plan.budget); plan.budget_cut = Number(plan.budget_cut); plan.work_code = wc; plan.id_code = idc;
  const saved = upsert(D.Plans, 'plan_id', plan);
  D.Segments = D.Segments.filter((s) => s.plan_id !== plan.plan_id);
  const segRows = segments.map((s, i) => ({ seg_id: plan.plan_id + '-S' + (i + 1), plan_id: plan.plan_id, seq: i + 1, road: s.road, km_from_m: Number(s.km_from_m), km_to_m: Number(s.km_to_m), side: s.side, control: s.control || '', section: s.section || '', parallel: s.parallel || '' }));
  D.Segments.push(...segRows);
  const kmLog = isNew ? null : logKm(u, plan.plan_id, segSummary(oldSegs), segSummary(segRows), opts.kmNote || 'แก้ไขแผน');
  return { plan: saved, segments: segRows, kmLog };
}

const ACTIONS = {
  ping: () => ({ version: 'demo', regions: [DEMO_REGION], units: db().cfg.cfg_Units.filter((u) => u.kind === 'แขวง' && u.active !== false).map((u) => u.name) }),
  login: (p) => {
    const u = db().db.Users.find((x) => x.username && x.username.toLowerCase() === String(p.username || '').trim().toLowerCase());
    if (!u || u._pw !== p.password) throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (โหมดสาธิต: รหัสผ่าน demo1234)');
    if (u.status === 'pending') throw new Error('บัญชียังรอผู้ดูแลระบบยืนยันตัวตน');
    if (u.status === 'locked') throw new Error('บัญชีนี้ถูกล็อก');
    return session(u);
  },
  lineLogin: () => ({ needRegister: true, lineName: '[ชื่อใน LINE]', picture: '', candidates: db().db.Users.filter((x) => !x.has_line && !x._pw && x.role !== 'ผู้เยี่ยมชม').map((x) => ({ user_id: x.user_id, full_name: x.full_name, position: x.position, role: x.role })) }),
  lineRegister: (p) => {
    const u = db().db.Users.find((x) => x.user_id === p.user_id);
    if (!u || u.has_line) throw new Error('ชื่อนี้ถูกลงทะเบียนแล้ว');
    if (u._pw) throw new Error('ชื่อนี้มีบัญชีอยู่แล้ว — เข้าด้วยชื่อผู้ใช้ แล้วเชื่อม LINE ที่หน้าโปรไฟล์');
    if (!/^[A-Za-z0-9._]{4,}$/.test(String(p.username || ''))) throw new Error('ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ/ตัวเลข อย่างน้อย 4 ตัว');
    if (db().db.Users.some((x) => x.username && x.username.toLowerCase() === p.username.toLowerCase())) throw new Error('ชื่อผู้ใช้นี้มีคนใช้แล้ว');
    if (String(p.password || '').length < 8) throw new Error('รหัสผ่านอย่างน้อย 8 ตัวอักษร');
    Object.assign(u, { has_line: true, username: p.username, _pw: p.password, status: 'pending' }); persist();
    return { pending: true };
  },
  registerKhwaeng: (p) => {
    const D = db().db, unit = db().cfg.cfg_Units.find((x) => x.name === p.unit && x.kind === 'แขวง');
    if (!unit) throw new Error('กรุณาเลือกแขวงที่สังกัด');
    const fullName = String(p.full_name || '').replace(/\s+/g, ' ').trim();
    if (fullName.length < 4) throw new Error('กรุณาใส่ชื่อ-สกุล');
    if (!/^[A-Za-z0-9._]{4,}$/.test(String(p.username || ''))) throw new Error('ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ/ตัวเลข อย่างน้อย 4 ตัว');
    if (D.Users.some((x) => x.username && x.username.toLowerCase() === p.username.toLowerCase())) throw new Error('ชื่อผู้ใช้นี้มีคนใช้แล้ว');
    if (String(p.password || '').length < 8) throw new Error('รหัสผ่านอย่างน้อย 8 ตัวอักษร');
    if (D.Users.some((x) => x.unit === unit.name && x.full_name.toLowerCase() === fullName.toLowerCase())) throw new Error(`มีชื่อ ${fullName} ใน ${unit.name} แล้ว`);
    const id = nextId(D.Users, 'user_id', 'K');
    D.Users.push({ user_id: id, full_name: fullName, nickname: '', position: String(p.position || '').trim(), role: 'สมาชิกแขวง', line_picture_url: '', username: p.username, phone: String(p.phone || '').trim(), ext: '', email: '', is_admin: false, status: 'pending', has_line: !!p.idToken, _pw: p.password, unit: unit.name, can_edit_price: false });
    persist(); return { pending: true, user_id: id };
  },
  bootstrap: (p, u) => {
    const C = db().cfg, D = db().db, internal = can(u, 'view_internal'), kh = khUnit(u);
    if (!C.cfg_Regions || !C.cfg_Regions.length) C.cfg_Regions = [Object.assign({ line_group_id: '', sort: 1 }, DEMO_REGION)];   // ข้อมูลสาธิตเก่ายังไม่มีตารางเขต
    const RG = C.cfg_Regions[0];
    const out = { user: pub(u), perms: Object.assign({}, role(u), { edit_price: T(u.is_admin) || (internal && T(u.can_edit_price)) }), cfg: {}, db: {}, meta: { sync: db().sync || {}, region: RG, regions: [RG] } };   // โหมดสาธิต = เขตเดียว
    if (kh) {
      out.perms = { role: u.role, view_internal: false, edit_plan: false, update_status: false, manage_meeting: false, record_order: false, classify_file: false, edit_price: false, badge: 'none' };
      out.user.scope = 'khwaeng'; out.user.unit_kind = 'แขวง';
      ['cfg_Units', 'cfg_Offices', 'cfg_Rounds', 'cfg_Status', 'cfg_MatItems'].forEach((t) => (out.cfg[t] = C[t]));
      out.cfg.cfg_Settings = C.cfg_Settings.filter((r) => /fiscal|fuel/.test(r.key));
      ['Plans', 'Segments', 'StatusLog', 'KmLog', 'Fuel', 'MatDocs', 'MatPrices', 'MatSources', 'MatSourceItems'].forEach((t) => (out.db[t] = D[t] || []));
      const khSet = new Set(C.cfg_Units.filter((x) => x.kind === 'แขวง').map((x) => x.name));
      out.db.Users = D.Users.filter((x) => x.status === 'active' && x.role !== 'ผู้เยี่ยมชม' && (!khSet.has(x.unit) || x.unit === kh.name))
        .map((x) => ({ user_id: x.user_id, full_name: x.full_name, nickname: x.nickname, position: x.position, role: x.role, line_picture_url: x.line_picture_url, unit: x.unit || '', is_admin: false, status: x.status }));
      trimFuel(out); return JSON.parse(JSON.stringify(out));
    }
    Object.keys(C).forEach((t) => { if (internal || ['cfg_Units', 'cfg_Offices', 'cfg_Rounds', 'cfg_Status'].includes(t)) out.cfg[t] = C[t]; });
    if (!internal) { out.db = { Plans: D.Plans, Segments: D.Segments, StatusLog: D.StatusLog.map((l) => ({ log_id: l.log_id, plan_id: l.plan_id, to_status: l.to_status })) }; return JSON.parse(JSON.stringify(out)); }
    Object.keys(D).forEach((t) => (out.db[t] = D[t]));
    out.db.Users = D.Users.map(pub);
    trimFuel(out); return JSON.parse(JSON.stringify(out));
  },
  logout: (p) => { delete db().sessions[p.token]; persist(); return { ok: true }; },
  fuelHistory: () => ({ rows: JSON.parse(JSON.stringify(db().db.Fuel || [])) }),
  savePlan: (p, u) => { planGate(u, p.plan); const r = savePlanCore(u, p.plan, p.segments || []); persist(); return r; },
  bulkPlans: (p, u) => { (p.items || []).forEach((it) => planGate(u, it.plan)); const saved = (p.items || []).map((it) => savePlanCore(u, it.plan, it.segments || [], { kmNote: 'นำเข้าไฟล์' + (p.file ? ' ' + String(p.file).slice(0, 80) : '') })); persist(); return { saved }; },
  editKm: (p, u) => {
    const D = db().db, plan = D.Plans.find((x) => x.plan_id === p.plan_id);
    if (!plan) throw new Error('ไม่พบแผน');
    planGate(u, plan);
    (p.segments || []).forEach((s, i) => { if (!String(s.road || '').trim() || !(Number(s.km_to_m) >= Number(s.km_from_m))) throw new Error('ช่วงที่ ' + (i + 1) + ': ใส่ทางหลวง และ กม.สิ้นสุด ต้องไม่น้อยกว่า กม.เริ่มต้น'); });
    const old = D.Segments.filter((s) => s.plan_id === plan.plan_id).sort((a, b) => a.seq - b.seq);
    const rows = (p.segments || []).map((s, i) => ({ seg_id: plan.plan_id + '-S' + (i + 1), plan_id: plan.plan_id, seq: i + 1, road: String(s.road).trim(), km_from_m: Number(s.km_from_m), km_to_m: Number(s.km_to_m), side: s.side || '', control: s.control || '', section: s.section || '', parallel: s.parallel || '' }));
    D.Segments = D.Segments.filter((s) => s.plan_id !== plan.plan_id).concat(rows);
    const kmLog = logKm(u, plan.plan_id, segSummary(old), segSummary(rows), String(p.note || '').trim() || 'แก้ไข กม.');
    persist(); return { plan_id: plan.plan_id, segments: rows, kmLog };
  },
  deletePlan: (p, u) => {
    const D = db().db, id = String(p.plan_id || '');
    if (!D.Plans.some((x) => x.plan_id === id)) throw new Error('ไม่พบแผน');
    planGate(u, D.Plans.find((x) => x.plan_id === id));
    D.Plans = D.Plans.filter((x) => x.plan_id !== id); D.Segments = D.Segments.filter((x) => x.plan_id !== id); D.StatusLog = D.StatusLog.filter((x) => x.plan_id !== id); if (D.KmLog) D.KmLog = D.KmLog.filter((x) => x.plan_id !== id);
    D.Files.forEach((f) => { if (f.link_type === 'plan' && f.link_id === id) { f.link_type = ''; f.link_id = ''; } });
    D.Meetings.forEach((m) => { if (m.plan_id === id) m.plan_id = ''; });
    persist(); return { plan_id: id };
  },
  setReviewer: (p, u) => {
    if (!T(u.is_admin) && !['หัวหน้า', 'ธุรการ'].includes(u.role)) throw new Error('เปลี่ยนผู้ตรวจได้เฉพาะผู้ดูแลระบบ หัวหน้า หรือธุรการ');
    const unit = db().cfg.cfg_Units.find((x) => x.name === p.unit);
    if (!unit) throw new Error('ไม่พบหน่วยงาน ' + p.unit);
    if (p.reviewer_id && !db().db.Users.some((x) => x.user_id === p.reviewer_id)) throw new Error('ไม่พบผู้ใช้ ' + p.reviewer_id);
    unit.reviewer_id = p.reviewer_id || ''; persist(); return { unit };
  },
  changeStatus: (p, u) => {
    if (khUnit(u)) throw new Error(KH_READONLY);
    need(u, 'view_internal', 'ผู้เยี่ยมชมอัปเดตสถานะแผนไม่ได้');
    const D = db().db, plan = D.Plans.find((x) => x.plan_id === p.plan_id);
    if (!plan) throw new Error('ไม่พบแผน');
    const st = db().cfg.cfg_Status.find((s) => s.status_code === p.to);
    if (!st) throw new Error('ไม่รู้จักสถานะ');
    if (T(st.need_reason) && !String(p.reason || '').trim()) throw new Error('ต้องระบุเหตุผล');
    const round = T(st.need_reason) ? D.StatusLog.filter((l) => l.plan_id === plan.plan_id && l.to_status === p.to).length + 1 : '';
    const log = { log_id: nextId(D.StatusLog, 'log_id', 'LG-'), plan_id: plan.plan_id, from_status: plan.status, to_status: p.to, reason: String(p.reason || '').trim(), round_no: round, by_user: u.user_id, at: nowIso() };
    D.StatusLog.push(log); plan.status = p.to; persist();
    return { plan, log };
  },
  saveMeeting: (p, u) => {
    need(u, 'manage_meeting', 'บทบาทของคุณจัดการประชุมไม่ได้');
    const D = db().db, m = Object.assign({}, p.meeting);
    if (!String(m.title || '').trim()) throw new Error('กรุณาใส่ชื่อเรื่อง');
    if (!m.date) throw new Error('กรุณาเลือกวันที่');
    if (!m.meeting_id) { m.meeting_id = nextId(D.Meetings, 'meeting_id', 'MT-'); m.created_by = u.user_id; m.status = m.status || 'normal'; }
    const saved = upsert(D.Meetings, 'meeting_id', m);
    D.MeetingAttendees = D.MeetingAttendees.filter((a) => a.meeting_id !== m.meeting_id).concat((p.attendees || []).map((x) => ({ meeting_id: m.meeting_id, user_id: x })));
    persist(); return { meeting: saved, attendees: p.attendees || [] };
  },
  deleteMeeting: (p, u) => {
    need(u, 'manage_meeting', 'บทบาทของคุณจัดการประชุมไม่ได้');
    const D = db().db;
    if (!D.Meetings.some((m) => m.meeting_id === p.meeting_id)) throw new Error('ไม่พบประชุม');
    D.Meetings = D.Meetings.filter((m) => m.meeting_id !== p.meeting_id);
    D.MeetingAttendees = D.MeetingAttendees.filter((a) => a.meeting_id !== p.meeting_id);
    D.Files.forEach((f) => { if (f.link_type === 'meeting' && f.link_id === p.meeting_id) { f.link_type = ''; f.link_id = ''; } });
    persist(); return { meeting_id: p.meeting_id };
  },
  saveOrder: (p, u) => {
    need(u, 'record_order', 'บทบาทของคุณบันทึกงานสั่งการไม่ได้');
    const D = db().db, o = Object.assign({}, p.order);
    if (!String(o.doc_no || '').trim() || !String(o.title || '').trim()) throw new Error('กรุณากรอกเลขที่หนังสือและเรื่อง');
    if (!(p.assignees || []).length) throw new Error('เลือกผู้รับมอบอย่างน้อย 1 คน');
    if (!o.order_id) { o.order_id = nextId(D.Orders, 'order_id', 'OD-'); o.created_by = u.user_id; o.created_at = nowIso(); o.status = o.status || 'ack'; }
    const saved = upsert(D.Orders, 'order_id', o);
    D.OrderAssignees = D.OrderAssignees.filter((a) => a.order_id !== o.order_id).concat(p.assignees.map((x) => ({ order_id: o.order_id, user_id: x })));
    persist(); return { order: saved, assignees: p.assignees };
  },
  moveOrder: (p, u) => {
    const D = db().db;
    if (!D.OrderAssignees.some((a) => a.order_id === p.order_id && a.user_id === u.user_id)) need(u, 'record_order', 'ย้ายได้เฉพาะผู้รับมอบงานนี้');
    const o = D.Orders.find((x) => x.order_id === p.order_id); o.status = p.status; persist(); return { order: o };
  },
  saveLeave: (p, u) => {
    const D = db().db, elevated = T(u.is_admin) || ['หัวหน้า', 'ธุรการ'].includes(u.role);
    const l = Object.assign({}, p.leave);
    if (!l.date_from || !l.date_to) throw new Error('กรุณาเลือกวันที่');
    if (String(l.date_to) < String(l.date_from)) throw new Error('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    if (!db().cfg.cfg_LeaveKinds.some((k) => k.kind_id === l.kind)) throw new Error('ไม่รู้จักประเภทการลา');
    if (l.leave_id) {
      const old = D.Leaves.find((x) => x.leave_id === l.leave_id);
      if (!old) throw new Error('ไม่พบรายการวันลา');
      if (!elevated && old.user_id !== u.user_id) throw new Error('แก้ไขได้เฉพาะวันลาของตัวเอง');
      l.user_id = old.user_id; delete l.created_by; delete l.created_at;
    } else {
      l.leave_id = nextId(D.Leaves, 'leave_id', 'LV-');
      l.user_id = elevated && l.user_id ? l.user_id : u.user_id;
      l.created_by = u.user_id; l.created_at = nowIso();
    }
    const saved = upsert(D.Leaves, 'leave_id', l); persist(); return { leave: saved };
  },
  deleteLeave: (p, u) => {
    const D = db().db, row = D.Leaves.find((x) => x.leave_id === p.leave_id);
    if (!row) throw new Error('ไม่พบรายการวันลา');
    const elevated = T(u.is_admin) || ['หัวหน้า', 'ธุรการ'].includes(u.role);
    if (!elevated && row.user_id !== u.user_id) throw new Error('ลบได้เฉพาะวันลาของตัวเอง');
    D.Leaves = D.Leaves.filter((x) => x.leave_id !== row.leave_id); persist(); return { leave_id: row.leave_id };
  },
  saveMatDoc: (p, u) => {
    needPrice(u);
    const D = db().db, d = Object.assign({}, p.doc), AUTO = ['พาณิชย์', 'พาณิชย์จังหวัด'];
    d.source = String(d.source || '').trim();
    if (!d.source) throw new Error('กรุณาระบุแหล่งราคา');
    if (AUTO.includes(d.source)) throw new Error(`"${d.source}" ระบบดึงให้อัตโนมัติ — ใช้ชื่อแหล่งอื่น`);
    if (!d.period) throw new Error(d.kind !== 'quarry' ? 'กรุณาเลือกเดือน' : 'กรุณาเลือกวันที่ออกราคา');
    const has = (v) => v !== '' && v !== null && v !== undefined;
    const rows = (p.prices || []).filter((x) => x.item && (has(x.price) || has(x.price2))).map((x) => ({ item: x.item, area: x.area || '-', price: has(x.price) ? Number(x.price) : '', price2: has(x.price2) ? Number(x.price2) : '', unit: String(x.unit || '').trim() }));
    if (!rows.length) throw new Error('กรุณากรอกราคาอย่างน้อย 1 รายการ');
    const dup = D.MatDocs.find((x) => x.kind === d.kind && x.source === d.source && x.period === d.period);
    if (dup && dup.doc_id !== d.doc_id) throw new Error(`มีราคาของ ${d.source} ${d.kind !== 'quarry' ? 'เดือน' : 'วันที่'}นี้แล้ว — กดแก้ไขแทน`);
    if (!d.doc_id) { d.doc_id = nextId(D.MatDocs, 'doc_id', 'MD-'); d.created_by = u.user_id; d.created_at = nowIso(); }
    d.updated_by = u.user_id; d.updated_at = nowIso();
    const saved = upsert(D.MatDocs, 'doc_id', d);
    D.MatPrices = D.MatPrices.filter((x) => x.doc_id !== d.doc_id).concat(rows.map((r) => Object.assign({ doc_id: d.doc_id }, r)));
    persist(); return { doc: saved, prices: D.MatPrices.filter((x) => x.doc_id === d.doc_id) };
  },
  saveTrip: (p, u) => {
    const D = db().db, x = Object.assign({}, p.trip); D.Trips = D.Trips || [];
    if (!String(x.title || '').trim()) throw new Error('กรุณาใส่เรื่อง / ภารกิจ');
    if (!x.date_from || !x.date_to) throw new Error('กรุณาเลือกวันที่');
    if (x.date_to < x.date_from) throw new Error('วันที่กลับต้องไม่ก่อนวันที่ไป');
    if (!String(x.members || '').trim()) throw new Error('เลือกผู้เดินทางอย่างน้อย 1 คน');
    if (!x.trip_id) { x.trip_id = nextId(D.Trips, 'trip_id', 'TR-'); x.created_by = u.user_id; x.created_at = nowIso(); }
    const saved = upsert(D.Trips, 'trip_id', x); persist(); return { trip: saved };
  },
  saveRefDoc: (p, u) => {
    need(u, 'classify_file', 'บทบาทของคุณเพิ่มเอกสารอ้างอิงไม่ได้');
    const D = db().db, d = Object.assign({}, p.doc); D.RefDocs = D.RefDocs || [];
    if (!String(d.category || '').trim() || !String(d.title || '').trim()) throw new Error('กรุณาใส่หมวดและชื่อเอกสาร');
    if (p.file) Object.assign(d, { url: 'https://drive.google.com/', drive_file_id: 'demo', file_name: p.file.name, ext: (/\.([a-z0-9]+)$/i.exec(p.file.name) || [])[1] || '', size_bytes: Math.round(p.file.data.length * 0.75) });
    else if (d.url !== undefined && !/^https?:\/\//i.test(d.url)) throw new Error('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    if (!d.ref_id) { d.ref_id = nextId(D.RefDocs, 'ref_id', 'RD-'); d.created_by = u.user_id; d.created_at = nowIso(); }
    const saved = upsert(D.RefDocs, 'ref_id', d); persist(); return { doc: saved };
  },
  deleteRefDoc: (p) => { const D = db().db; D.RefDocs = (D.RefDocs || []).filter((x) => x.ref_id !== p.ref_id); persist(); return { ref_id: p.ref_id }; },
  deleteTrip: (p) => { const D = db().db; D.Trips = (D.Trips || []).filter((x) => x.trip_id !== p.trip_id); persist(); return { trip_id: p.trip_id }; },
  saveMatSources: (p, u) => {
    needPrice(u);
    const D = db().db; D.MatSources = D.MatSources || [];
    const KINDS = ['หิน', 'ดิน/ลูกรัง', 'ทราย', 'ท่อ คสล.', 'ยางแอสฟัลต์', 'ศาลากลาง', 'อื่นๆ'], has = (v) => v !== '' && v !== null && v !== undefined;
    if (!(p.sources || []).length) throw new Error('ไม่มีแหล่งวัสดุที่จะบันทึก');
    const out = (p.sources || []).map((x) => {
      const s = Object.assign({}, x); s.kind = String(s.kind || '').trim(); s.name = String(s.name || '').replace(/\s+/g, ' ').trim();
      if (!KINDS.includes(s.kind)) throw new Error('ประเภทแหล่งวัสดุไม่ถูกต้อง: ' + s.kind);
      if (!s.name) throw new Error('กรุณาระบุชื่อแหล่งวัสดุ');
      if (has(s.lat) !== has(s.lng)) throw new Error(`${s.name}: กรอกพิกัดให้ครบทั้งละติจูดและลองจิจูด`);
      if (s.prices !== undefined && typeof s.prices !== 'string') s.prices = JSON.stringify(s.prices);
      const old = s.source_id ? D.MatSources.find((y) => y.source_id === s.source_id) : D.MatSources.find((y) => y.kind === s.kind && y.name === s.name);
      if (s.source_id && !old) throw new Error('ไม่พบแหล่งวัสดุ');
      const clash = D.MatSources.find((y) => y.kind === s.kind && y.name === s.name);
      if (clash && old && clash.source_id !== old.source_id) throw new Error(`มี "${s.name}" ในประเภท${s.kind}แล้ว`);
      s.source_id = old ? old.source_id : nextId(D.MatSources, 'source_id', 'MS-');
      if (p.replace_prices === false && old) delete s.prices;
      ['lat', 'lng'].forEach((k) => { if (has(s[k])) s[k] = Number(s[k]); });
      s.updated_by = u.user_id; s.updated_at = nowIso();
      return upsert(D.MatSources, 'source_id', Object.assign({ area: '', province: '', location: '', address: '', lat: '', lng: '', prices: '[]', price_date: '', link: '', note: '', active: true }, old || {}, s));
    });
    const I = D.MatSourceItems = D.MatSourceItems || [];
    // รายการใหม่แทรกต่อจากรายการก่อนหน้าในราคาของแหล่งนั้น (เหมือนหลังบ้าน)
    const ord = {};
    I.slice().sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0)).forEach((i) => (ord[i.kind] = ord[i.kind] || []).push(i.name));
    out.forEach((s) => {
      let ps = []; try { ps = JSON.parse(s.prices || '[]'); } catch (e) {}
      const o = ord[s.kind] = ord[s.kind] || []; let prev = null;
      ps.forEach((x) => {
        if (!o.includes(x.item)) { o.splice(prev === null ? 0 : o.indexOf(prev) + 1, 0, x.item); I.push({ item_id: nextId(I, 'item_id', 'SI-'), kind: s.kind, name: x.item, unit: x.unit || '', link: '', sort: 0, active: true, updated_by: u.user_id, updated_at: nowIso() }); }
        prev = x.item;
      });
    });
    I.forEach((i) => { if (ord[i.kind]) i.sort = ord[i.kind].indexOf(i.name) + 1; });
    persist(); return { sources: out, items: I };
  },
  saveMatSourceItems: (p, u) => {
    needPrice(u);
    const D = db().db, I = D.MatSourceItems = D.MatSourceItems || [], renames = [];
    if (!(p.items || []).length) throw new Error('ไม่มีรายการที่จะบันทึก');
    (p.items || []).forEach((x) => {
      const it = Object.assign({}, x); it.name = String(it.name || '').replace(/\s+/g, ' ').trim();
      if (!it.name) throw new Error('กรุณาระบุชื่อรายการ');
      const old = it.item_id ? I.find((i) => i.item_id === it.item_id) : I.find((i) => i.kind === it.kind && i.name === it.name);
      if (it.item_id && !old) throw new Error('ไม่พบรายการ ' + it.item_id);
      const clash = I.find((i) => i.kind === it.kind && i.name === it.name);
      if (clash && (!old || clash.item_id !== old.item_id)) throw new Error(`มีรายการ "${it.name}" ในหมวด${it.kind}แล้ว`);
      it.item_id = old ? old.item_id : nextId(I, 'item_id', 'SI-');
      if (old && old.name !== it.name) renames.push([it.kind, old.name, it.name]);
      upsert(I, 'item_id', Object.assign({ unit: '', link: '', sort: 0, active: true }, old || {}, it, { updated_by: u.user_id, updated_at: nowIso() }));
    });
    const sources = [];
    (D.MatSources || []).forEach((s) => {
      let ps = []; try { ps = JSON.parse(s.prices || '[]'); } catch (e) {}
      let hit = false; ps.forEach((x) => renames.forEach((r) => { if (r[0] === s.kind && x.item === r[1]) { x.item = r[2]; hit = true; } }));
      if (hit) { s.prices = JSON.stringify(ps); sources.push(s); }
    });
    persist(); return { items: I, sources };
  },
  deleteMatSourceItem: (p, u) => {
    needPrice(u);
    const D = db().db, I = D.MatSourceItems || [], it = I.find((i) => i.item_id === p.item_id);
    if (!it) throw new Error('ไม่พบรายการ');
    const ps = (s) => { try { return JSON.parse(s.prices || '[]'); } catch (e) { return []; } };
    const used = (D.MatSources || []).filter((s) => s.kind === it.kind && ps(s).some((x) => x.item === it.name));
    if (used.length && !p.purge) throw new Error(`"${it.name}" มีราคาอยู่ใน ${used.length} แหล่ง — ปิดใช้แทน หรือเลือกลบราคานี้ออกจากทุกแหล่งด้วย`);
    used.forEach((s) => (s.prices = JSON.stringify(ps(s).filter((x) => x.item !== it.name))));
    D.MatSourceItems = I.filter((i) => i !== it); persist(); return { item_id: it.item_id, sources: used };
  },
  deleteMatSource: (p, u) => {
    needPrice(u);
    const D = db().db; D.MatSources = (D.MatSources || []).filter((x) => x.source_id !== p.source_id); persist(); return { source_id: p.source_id };
  },
  deleteMatDoc: (p, u) => {
    needPrice(u);
    const D = db().db, x = D.MatDocs.find((y) => y.doc_id === p.doc_id);
    if (!x) throw new Error('ไม่พบเอกสารราคา');
    if (['พาณิชย์', 'พาณิชย์จังหวัด'].includes(x.source)) throw new Error('ราคาที่ระบบดึงอัตโนมัติลบไม่ได้');
    D.MatDocs = D.MatDocs.filter((y) => y.doc_id !== p.doc_id); D.MatPrices = D.MatPrices.filter((y) => y.doc_id !== p.doc_id);
    persist(); return { doc_id: p.doc_id };
  },
  classifyFile: (p, u) => { need(u, 'classify_file', 'บทบาทของคุณจัดหมวดไฟล์ไม่ได้'); const f = db().db.Files.find((x) => x.file_id === p.file_id); Object.assign(f, { category: p.category || '', link_type: p.link_type || '', link_id: p.link_id || '' }); persist(); return { file: f }; },
  updateProfile: (p, u) => { const f = p.fields || {}; ['nickname', 'phone', 'ext', 'email'].forEach((k) => { if (k in f) u[k] = String(f[k] || '').trim(); }); if (u.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u.email)) throw new Error('รูปแบบอีเมลไม่ถูกต้อง'); persist(); return { user: pub(u) }; },
  changePassword: (p, u) => { if (u._pw && u._pw !== p.current) throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง'); if (String(p.next || '').length < 8) throw new Error('รหัสผ่านใหม่อย่างน้อย 8 ตัวอักษร'); u._pw = p.next; persist(); return { ok: true }; },
  approveUser: (p, u) => {
    if (!T(u.is_admin)) throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น');
    const D = db().db, x = D.Users.find((y) => y.user_id === p.user_id);
    if (!p.approve && /^K\d+$/.test(p.user_id)) { D.Users = D.Users.filter((y) => y !== x); persist(); return { user: null, removed: p.user_id }; }
    if (p.approve) Object.assign(x, { status: 'active' }); else Object.assign(x, { status: 'active', has_line: false, username: '', _pw: '' }); persist(); return { user: pub(x) };
  },
  exportAll: (p, u) => {   // เหมือนหลังบ้าน: ทุกตารางเป็น JSON ไม่มีรหัสผ่าน
    if (!T(u.is_admin)) throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น');
    const tables = JSON.parse(JSON.stringify(Object.assign({}, db().cfg, db().db)));
    (tables.Users || []).forEach((x) => { delete x._pw; delete x.password_hash; });
    const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
    const at = new Date().toISOString(), n = Object.values(counts).reduce((a, b) => a + b, 0);
    db().sync = Object.assign({}, db().sync, { backup: { at, rows: n } }); persist();
    return { file: `Planable2-สำรองข้อมูล-${at.slice(0, 10)}.json`, backup: { app: 'Planable2 (สาธิต)', at, counts, tables } };
  },
  setPriceEditors: (p, u) => {
    if (!T(u.is_admin)) throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น');
    const ids = new Set(p.user_ids || []);
    db().db.Users.forEach((x) => { x.can_edit_price = ids.has(x.user_id) && !khUnit(x) && x.role !== 'ผู้เยี่ยมชม'; });
    persist(); return { users: db().db.Users.map(pub) };
  },
  saveUser: (p, u) => {
    if (!T(u.is_admin)) throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น');
    const D = db().db, x = Object.assign({}, p.user);
    if ('unit' in x) {
      const unit = db().cfg.cfg_Units.find((y) => y.name === x.unit);
      if (x.unit && !unit) throw new Error('ไม่รู้จักหน่วยงาน ' + x.unit);
      if (unit && unit.kind !== 'แขวง') x.unit = '';
      if (unit && unit.kind === 'แขวง') { if (T(x.is_admin)) throw new Error('สมาชิกแขวงเป็นผู้ดูแลระบบไม่ได้'); x.can_edit_price = false; }
    }
    if (!x.user_id) x.user_id = nextId(D.Users, 'user_id', x.unit ? 'K' : x.role === 'ผู้เยี่ยมชม' ? 'G' : 'P');
    if (T(x.is_admin)) D.Users.forEach((y) => { if (y.user_id !== x.user_id) y.is_admin = false; });
    if (p.password) x._pw = p.password;
    const saved = upsert(D.Users, 'user_id', x); persist(); return { user: pub(saved) };
  },
  saveConfig: (p, u) => { if (!T(u.is_admin)) throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น'); if (!db().cfg[p.table]) throw new Error('แก้ได้เฉพาะแท็บตั้งค่า'); db().cfg[p.table] = p.rows || []; persist(); return { rows: db().cfg[p.table] }; }
};

export function demoCall(body) {
  const pubActions = ['ping', 'login', 'lineLogin', 'lineRegister', 'registerKhwaeng'];
  const fn = ACTIONS[body.action];
  if (!fn) throw new Error('ไม่รู้จักคำสั่ง ' + body.action);
  if (pubActions.includes(body.action)) return JSON.parse(JSON.stringify(fn(body)));
  const uid = db().sessions[body.token];
  const u = uid && db().db.Users.find((x) => x.user_id === uid);
  if (!u) { const e = new Error('กรุณาเข้าสู่ระบบใหม่'); e.auth = true; throw e; }
  if (!KH_ACTIONS.includes(body.action) && khUnit(u)) throw new Error(KH_READONLY);
  return JSON.parse(JSON.stringify(fn(body, u)));
}
