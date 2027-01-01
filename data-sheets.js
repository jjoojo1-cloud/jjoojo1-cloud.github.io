/*
 * ข้อมูลทั้งหอในไฟล์ชีตเดียว แผ่นละเรื่อง แปลงแถวดิบจากฐานข้อมูลเป็นแผ่นงานให้ xlsx.js สร้างไฟล์
 *
 * ใช้ร่วมกันสองที่: ปุ่มดาวน์โหลดในหน้าตั้งค่า (เบราว์เซอร์) และไฟล์ dorm-data.xlsx ในสาขา data (scripts/github-data.mjs)
 * จึงห้ามใช้ไลบรารีและห้ามขึ้นกับเวลาปัจจุบัน ข้อมูลเดิมต้องได้ไฟล์เดิมทุกไบต์ ไม่เช่นนั้นจะเกิด commit ใหม่ทุกรอบบันทึก
 * แผ่นที่ยาวขึ้นเรื่อยๆ เรียงเก่าไปใหม่ ถ้าแทรกแถวไว้บน เลขแถวเลื่อนทั้งแผ่น git ต้องเก็บใหม่เกือบทั้งไฟล์ทุกครั้ง
 *
 * แต่ละแผ่นเป็นตารางล้วน หัวตารางอยู่แถวแรก ไม่มีแถวรวม เพื่อให้กรอง ทำ Pivot หรือนำเข้าโปรแกรมอื่นได้ทันที
 * ช่องเงินหลักของบิล รายการในบิล และรับเงิน มีเฉพาะยอดที่นับจริง ยอดที่ยกเลิกหรือยังไม่ตรวจแยกอยู่อีกช่อง จึงรวมทั้งคอลัมน์ได้เลย
 */
export const DATA_FILE = 'dorm-data.xlsx'

/** ไม่ใส่ในไฟล์โดยตั้งใจ ตารางหรือช่องใหม่ที่ไม่อยู่ทั้งในแผ่นงานและในนี้ จะทำให้ test/data-sheets.test.ts ไม่ผ่าน */
export const LEFT_OUT = {
  // การล็อกอิน ลิงก์และคิวข้อความของ LINE เลขวิ่งของเอกสาร: ของระบบ ไม่ใช่ข้อมูลหอ
  tables: ['sessions', 'login_attempts', 'line_users', 'line_link_codes', 'access_links', 'notifications', 'line_webhook_events', 'counters'],
  columns: {
    users: ['password_salt', 'password_hash', 'must_change_password'],
    audit_log: ['action', 'entity', 'entity_id'],
    invoices: ['property_id'], // เท่ากับหอของสัญญา
    payments: ['slip_file_id'], // สลิปอยู่ในแผ่นไฟล์แนบแล้ว
  },
}

/** ช่องของผู้ใช้งานที่ส่งออกจากเซิร์ฟเวอร์ได้ ช่องอื่นอาจเป็นความลับ */
export const USER_COLUMNS = ['id', 'username', 'name', 'phone', 'role', 'active', 'created_at']

// ── คำที่ใช้ในแอพ (ทดสอบว่าตรงกับ src/) ──

export const LABELS = {
  contract: { reserved: 'จองไว้', active: 'กำลังเช่า', notice: 'แจ้งย้ายออก', ended: 'สิ้นสุดแล้ว', cancelled: 'ยกเลิก' },
  room: { vacant: 'ว่าง', active: 'มีคนอยู่', notice: 'แจ้งย้ายออก', reserved: 'จองไว้', maintenance: 'ปิดซ่อม' },
  bill: { issued: 'ค้างจ่าย', paid: 'จ่ายครบ', void: 'ยกเลิก' },
  item: { rent: 'ค่าเช่า', electric: 'ค่าไฟ', water: 'ค่าน้ำ', charge: 'ค่าบริการ', late_fee: 'ค่าปรับ', adjust: 'ปรับยอด', credit: 'หักยอดที่จ่ายเกินไว้' },
  payment: { pending: 'รอตรวจ', approved: 'รับแล้ว', rejected: 'ไม่ผ่านหรือยกเลิก' },
  method: { transfer: 'โอนเงิน', cash: 'เงินสด', deposit: 'หักจากเงินประกัน' },
  deposit: { receive: 'รับเงิน', refund: 'คืนเงิน', deduct: 'หักค่าใช้จ่าย', forfeit: 'ริบเงินจอง', collect: 'รับหลังย้ายออก' },
  meter: { electric: 'ไฟ', water: 'น้ำ' },
  reading: { monthly: 'ประจำเดือน', move_in: 'ตอนเข้าอยู่', move_out: 'ตอนย้ายออก', initial: 'เลขตั้งต้น' },
  moveOut: { draft: 'กำลังตรวจห้อง', final: 'ปิดสัญญาแล้ว' },
  moveOutItem: { check: 'ตรวจห้อง', extra: 'เพิ่มเอง', electric: 'ค่าไฟ', water: 'ค่าน้ำ', bill: 'บิลค้าง', repair: 'ค่าซ่อม', credit: 'คืนยอดที่จ่ายเกินไว้' },
  condition: { unchecked: 'ยังไม่ตรวจ', ok: 'ปกติ', damaged: 'เสียหาย', missing: 'หายไป' },
  repair: { new: 'แจ้งใหม่', scheduled: 'นัดช่างแล้ว', in_progress: 'กำลังซ่อม', done: 'ซ่อมเสร็จ', cancelled: 'ยกเลิก' },
  chargedTo: { property: 'หอ', tenant: 'ผู้เช่า' },
  source: { staff: 'พนักงาน', line: 'ผู้เช่าทาง LINE' },
  paymentSource: { staff: 'พนักงาน', line: 'ผู้เช่าทาง LINE', moveout: 'ใบสรุปย้ายออก' },
  vehicle: { car: 'รถยนต์', motorcycle: 'มอเตอร์ไซค์', other: 'อื่นๆ' },
  role: { owner: 'เจ้าของ', caretaker: 'ผู้ดูแล' },
  rentTiming: { advance: 'เก็บล่วงหน้า', arrears: 'เก็บย้อนหลัง' },
  meterEntry: { both: 'กรอกตัวเลขและถ่ายรูป', number: 'กรอกตัวเลขอย่างเดียว', photo: 'ถ่ายรูปก่อน กรอกตัวเลขทีหลัง' },
  file: {
    contract: 'สัญญา', tenant: 'ผู้เช่า', room: 'ห้อง', move_out: 'ย้ายออก', deposit: 'เงินประกัน', meter_reading: 'เลขมิเตอร์', payment: 'สลิปหรือการรับเงิน',
    repair: 'แจ้งซ่อม', expense: 'รายจ่าย', parcel: 'พัสดุ', announcement: 'ประกาศ',
  },
}
/** ค่าที่ไม่รู้จักแสดงตามที่เก็บ ดีกว่าหายไปเงียบๆ */
const say = (group, value) => (value == null ? null : LABELS[group][value] ?? value)

// ── ตัวช่วย ──

const by = (rows, key = 'id') => new Map(rows.map((r) => [r[key], r]))
const group = (rows, key) => {
  const out = new Map()
  for (const r of rows) out.has(r[key]) ? out.get(r[key]).push(r) : out.set(r[key], [r])
  return out
}
const sum = (rows, value) => rows.reduce((n, r) => n + value(r), 0)
const yes = (v) => (v ? 'ใช่' : null)

/** เรียงตามหลายค่า ช่องว่างไว้ก่อน เลขห้อง 2 มาก่อน 10 ไม่ใช้ localeCompare เพราะผลต่างกันได้ในแต่ละเครื่อง */
const key = (v) => (typeof v === 'string' ? v.replace(/\d+/g, (d) => d.padStart(12, '0')) : v ?? '')
const compare = (a, b) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : typeof a < typeof b ? -1 : 1)
const sorted = (rows, ...keys) =>
  rows.map((r) => ({ r, k: keys.map((f) => key(f(r))) }))
    .sort((a, b) => a.k.reduce((d, x, i) => d || compare(x, b.k[i]), 0) || compare(a.r.id ?? 0, b.r.id ?? 0))
    .map((x) => x.r)

const text = (head, width, value) => ({ head, width, type: 'text', value })
const long = (head, width, value) => ({ head, width, type: 'long', value })
const date = (head, value) => ({ head, width: 14, type: 'date', value })
const time = (head, value) => ({ head, width: 19, type: 'time', value })
const month = (head, value) => ({ head, width: 11, type: 'month', value })
const money = (head, value, width = 13) => ({ head, width, type: 'money', value })
const int = (head, value, width = 9) => ({ head, width, type: 'int', value })
const units = (head, value, width = 11) => ({ head, width, type: 'units', value })

/** @param {Record<string, Record<string, unknown>[]>} tables แถวดิบของแต่ละตาราง ชื่อช่องตามฐานข้อมูล ตารางที่ไม่มีถือว่าว่าง */
export function dataSheets(tables) {
  const t = (name) => tables[name] ?? []
  const properties = by(t('properties'))
  const buildings = by(t('buildings'))
  const rooms = by(t('rooms'))
  const tenants = by(t('tenants'))
  const contracts = by(t('contracts'))
  const chargeTypes = by(t('charge_types'))
  const meters = by(t('meters'))
  const readings = by(t('meter_readings'))
  const invoices = by(t('invoices'))
  const payments = by(t('payments'))
  const repairs = by(t('repairs'))
  const technicians = by(t('technicians'))
  const moveOuts = by(t('move_outs'))
  const users = by(t('users'))
  const expenses = by(t('expenses'))
  const parcels = by(t('parcels'))
  const announcements = by(t('announcements'))

  const itemsOf = group(t('invoice_items'), 'invoice_id')
  const paymentsOf = group(t('payments'), 'invoice_id')
  const depositsOf = group(t('deposit_transactions'), 'contract_id')
  const contractsOf = group(t('contracts'), 'tenant_id')
  const livingIn = group(t('contracts').filter((k) => k.status === 'active' || k.status === 'notice' || k.status === 'reserved'), 'room_id')
  const chargesOf = group(t('contract_charges'), 'contract_id')

  const who = (id) => users.get(id)?.name
  const contract = (r) => contracts.get(r.contract_id)
  const tenantOf = (k) => tenants.get(k?.tenant_id)?.name

  // ── ที่อยู่ของแถว: หอและอาคารมีช่องของตัวเองเฉพาะเมื่อมีมากกว่าหนึ่ง ──
  const manyProperties = properties.size > 1
  const manyBuildings = buildings.size > properties.size
  /** room และ property คืน id ของแถวนั้น */
  const place = (room, property = () => null) => [
    ...(manyProperties ? [text('หอ', 18, (r) => properties.get(property(r) ?? buildings.get(rooms.get(room(r))?.building_id)?.property_id)?.name)] : []),
    ...(manyBuildings ? [text('อาคาร', 14, (r) => buildings.get(rooms.get(room(r))?.building_id)?.name)] : []),
    text('ห้อง', 9, (r) => rooms.get(room(r))?.number),
  ]
  /** ห้อง ผู้เช่า และเลขที่สัญญาของแถวที่อ้างถึงสัญญา */
  const lease = (find = contract) => [
    ...place((r) => find(r)?.room_id, (r) => find(r)?.property_id),
    text('ผู้เช่า', 24, (r) => tenantOf(find(r))),
    text('เลขที่สัญญา', 15, (r) => find(r)?.no),
  ]
  const roomKey = (id) => {
    const room = rooms.get(id)
    const building = buildings.get(room?.building_id)
    return [building?.property_id, building?.sort, building?.id, room?.number].map(key).join(' ')
  }

  // ── เงิน ──
  const isVoid = (v) => v?.status === 'void'
  const billPaid = (v) => (isVoid(v) ? 0 : sum((paymentsOf.get(v.id) ?? []).filter((p) => p.status === 'approved'), (p) => p.amount))
  // ค่าใช้จ่ายที่รับหลังย้ายออกอยู่ในตารางเดียวกันแต่ไม่ใช่เงินประกัน
  const depositAmount = (d) => (d.kind === 'collect' ? 0 : d.kind === 'receive' ? d.amount : -d.amount)
  const depositLeft = (k) => sum(depositsOf.get(k.id) ?? [], depositAmount)
  /** เงินที่คนย้ายออกแล้วจ่ายเพิ่ม ใบสรุปรุ่นก่อนรับทั้งยอดครั้งเดียวและไม่มีแถวบอกไว้ ดู src/lib/moveout.ts */
  const owing = (m) => m.status === 'final' && m.net < 0
  const paidLater = new Map(t('move_outs').filter(owing).map((m) => {
    const list = [
      ...t('payments').filter((p) => p.source === 'moveout' && p.status === 'approved' && invoices.get(p.invoice_id)?.contract_id === m.contract_id),
      ...(depositsOf.get(m.contract_id) ?? []).filter((d) => d.kind === 'collect'),
    ]
    return [m.contract_id, !list.length && m.settled_method ? -m.net : sum(list, (r) => r.amount)]
  }))
  const closed = new Set(t('move_outs').filter((m) => owing(m) && m.settled_on).map((m) => m.contract_id))
  const unpaid = (v) => (isVoid(v) ? null : Math.max(0, v.total - billPaid(v)))
  const billLost = (v) => (closed.has(v.contract_id) ? unpaid(v) || null : null)
  // แถวร่างเก็บเฉพาะรายการที่พิมพ์เพิ่มเองก่อนออกบิล ยังไม่ใช่บิล
  const bills = sorted(t('invoices').filter((v) => v.status !== 'draft'), (v) => v.period, (v) => roomKey(contract(v)?.room_id))
  const billItems = bills.flatMap((v) => sorted((itemsOf.get(v.id) ?? []).filter((i) => i.amount || i.kind !== 'credit'), (i) => i.sort)) // รายการหักเงินจ่ายล่วงหน้าที่คืนหมดแล้วเหลือ 0 บาท
  /** ผลรวมของรายการบางชนิดในบิล ค่าซ่อมอยู่ในช่องอื่นๆ เหมือนไฟล์รายงาน */
  const part = (kind, field) => (v) => {
    const list = (itemsOf.get(v.id) ?? []).filter((i) => i.kind === kind && i.repair_id == null)
    return isVoid(v) || !list.length ? null : sum(list, (i) => i[field])
  }
  const MAIN = ['rent', 'electric', 'water', 'late_fee']
  const billOf = (r) => invoices.get(r.invoice_id)
  const billLease = lease((r) => contract(billOf(r) ?? {}))
  const counted = (p) => p.status === 'approved' && !isVoid(billOf(p))

  const roomState = (r) => {
    if (!r.active) return 'เลิกใช้แล้ว'
    const open = livingIn.get(r.id) ?? []
    const living = open.find((k) => k.status !== 'reserved')
    return say('room', living ? living.status : open.length ? 'reserved' : r.maintenance ? 'maintenance' : 'vacant')
  }
  const occupant = (r) => {
    const open = livingIn.get(r.id) ?? []
    return open.find((k) => k.status !== 'reserved') ?? open[0]
  }
  /** สัญญาปัจจุบันของผู้เช่า ถ้าไม่มีใช้ฉบับล่าสุด */
  const lastContract = (p) => {
    const all = sorted(contractsOf.get(p.id) ?? [], (k) => k.start_date)
    const last = (rows) => rows[rows.length - 1]
    return last(all.filter((k) => k.status === 'active' || k.status === 'notice')) ?? last(all.filter((k) => k.status !== 'cancelled')) ?? last(all)
  }

  // ── ค่าจอดของรถอยู่ในค่าบริการของสัญญา ──
  const parking = (v) => (chargesOf.get(v.contract_id) ?? []).find((c) => c.charge_type_id === v.charge_type_id)

  const fileRef = (f) => {
    const id = f.owner_id
    const room = (x) => (x ? `ห้อง ${x.number}` : null)
    const label = {
      contract: () => contracts.get(id)?.no,
      tenant: () => tenants.get(id)?.name,
      room: () => room(rooms.get(id)),
      move_out: () => contracts.get(moveOuts.get(id)?.contract_id)?.no,
      deposit: () => null,
      meter_reading: () => {
        const x = readings.get(id)
        const m = meters.get(x?.meter_id)
        return x && [room(rooms.get(m?.room_id)), say('meter', m?.kind), x.period].filter(Boolean).join(' ')
      },
      payment: () => payments.get(id)?.receipt_no ?? billOf(payments.get(id) ?? {})?.no,
      repair: () => repairs.get(id)?.no,
      expense: () => {
        const x = expenses.get(id)
        return x && [x.date, x.category, x.detail].filter(Boolean).join(' ')
      },
      parcel: () => {
        const x = parcels.get(id)
        return x && [room(rooms.get(x.room_id)), x.recipient, x.tracking_no].filter(Boolean).join(' ')
      },
      announcement: () => announcements.get(id)?.title,
    }[f.owner_type]
    return label?.() ?? null
  }

  /** ค่าในหน้าตั้งค่า หนึ่งค่าต่อแถว */
  const settings = [...properties.values()].flatMap((p) => {
    const row = (part, label, value, unit = null, type = 'text') => ({ property_id: p.id, part, label, value: value == null || value === '' ? null : { v: value, t: type }, unit })
    const baht = (part, label, value, unit = 'บาท') => row(part, label, value, unit, 'money')
    const count = (part, label, value, unit) => row(part, label, value, unit, 'int')
    const dorm = 'ข้อมูลหอ'
    const rates = 'ค่าน้ำค่าไฟ'
    const cycle = 'รอบบิลและค่าปรับ'
    const start = 'ค่าเริ่มต้นของสัญญา'
    return [
      row(dorm, 'ชื่อหอพัก', p.name), row(dorm, 'ที่อยู่', p.address), row(dorm, 'เบอร์โทร', p.phone), row(dorm, 'เลขประจำตัวผู้เสียภาษี', p.tax_id),
      row(dorm, 'ธนาคาร', p.bank_name), row(dorm, 'เลขบัญชี', p.bank_account_no), row(dorm, 'ชื่อบัญชี', p.bank_account_name),
      row(dorm, 'เริ่มใช้แอพเมื่อ', p.created_at, null, 'time'), ...(p.active ? [] : [row(dorm, 'สถานะ', 'เลิกใช้แล้ว')]),
      ...sorted(t('buildings').filter((b) => b.property_id === p.id), (b) => b.sort, (b) => b.id).map((b) => row('อาคาร', b.name, t('rooms').filter((r) => r.building_id === b.id).length, 'ห้อง', 'int')),
      baht(rates, 'ค่าไฟ', p.electric_rate, 'บาทต่อหน่วย'), baht(rates, 'ค่าไฟขั้นต่ำ', p.electric_min_charge, 'บาทต่อเดือน'),
      baht(rates, 'ค่าน้ำ', p.water_rate, 'บาทต่อหน่วย'), baht(rates, 'ค่าน้ำขั้นต่ำ', p.water_min_charge, 'บาทต่อเดือน'),
      row(rates, 'วิธีจดมิเตอร์', say('meterEntry', p.meter_entry_mode)),
      row(cycle, 'ค่าเช่าในบิล', say('rentTiming', p.rent_timing)), count(cycle, 'ออกบิลทุกวันที่', p.bill_day), count(cycle, 'ครบกำหนดจ่ายวันที่', p.due_day),
      baht(cycle, 'ค่าปรับจ่ายช้า', p.late_fee_per_day, 'บาทต่อวัน'), count(cycle, 'ผ่อนผันก่อนเริ่มปรับ', p.late_fee_grace_days, 'วัน'),
      p.late_fee_max == null ? row(cycle, 'ค่าปรับสูงสุดต่อบิล', 'ไม่จำกัด') : baht(cycle, 'ค่าปรับสูงสุดต่อบิล', p.late_fee_max),
      count(start, 'ระยะเวลาสัญญา', p.default_contract_months, 'เดือน'), baht(start, 'เงินประกัน', p.default_deposit), count(start, 'แจ้งย้ายออกล่วงหน้า', p.move_out_notice_days, 'วัน'),
      ...sorted(t('charge_types').filter((c) => c.property_id === p.id), (c) => (c.active ? 0 : 1), (c) => c.sort).map((c) =>
        baht('รายการเรียกเก็บในบิล', c.name, c.amount, `บาทต่อเดือน${c.active ? (c.default_on ? ' ใส่ในสัญญาใหม่เสมอ' : '') : ' เลิกใช้แล้ว'}`)),
      ...sorted(t('checklist_items').filter((c) => c.property_id === p.id && c.active), (c) => c.sort).map((c) => row('รายการตรวจห้องตอนย้ายออก', c.label, null)),
    ]
  })

  // ── แผ่นงาน: ชื่อ คำอธิบาย แถว และช่อง ──
  const byRoom = (find) => (r) => roomKey(find(r))
  const contractRoom = byRoom((r) => contract(r)?.room_id)
  const list = [
    {
      name: 'ห้องพัก', about: 'ทุกห้อง สถานะตอนนี้ และผู้เช่าปัจจุบัน',
      rows: sorted(t('rooms'), (r) => (r.active ? 0 : 1), byRoom((r) => r.id)),
      cols: [
        ...place((r) => r.id), int('ชั้น', (r) => r.floor, 7), text('สถานะ', 14, roomState),
        text('ผู้เช่าปัจจุบัน', 24, (r) => tenantOf(occupant(r))), text('โทร', 13, (r) => tenants.get(occupant(r)?.tenant_id)?.phone), text('เลขที่สัญญา', 15, (r) => occupant(r)?.no),
        money('ค่าเช่าที่ตั้งไว้', (r) => r.rent), money('เงินประกันที่ตั้งไว้', (r) => r.deposit ?? properties.get(buildings.get(r.building_id)?.property_id)?.default_deposit, 15),
        long('หมายเหตุ', 30, (r) => r.note),
      ],
    },
    {
      name: 'ผู้เช่า', about: 'ชื่อ เบอร์โทร เลขบัตร และผู้ติดต่อฉุกเฉินของผู้เช่าทุกคน รวมคนที่ย้ายออกแล้ว',
      rows: sorted(t('tenants'), (p) => p.id),
      cols: [
        int('รหัสผู้เช่า', (p) => p.id, 10), text('ชื่อ', 24, (p) => p.name), text('ชื่อเล่น', 12, (p) => p.nickname), text('โทร', 13, (p) => p.phone),
        text('สถานะ', 14, (p) => say('contract', lastContract(p)?.status)), ...place((p) => lastContract(p)?.room_id, (p) => lastContract(p)?.property_id),
        text('เลขที่สัญญาล่าสุด', 16, (p) => lastContract(p)?.no),
        text('เลขบัตรประชาชน', 17, (p) => p.id_card_no), long('ที่อยู่ตามบัตร', 34, (p) => p.address),
        text('ผู้ติดต่อฉุกเฉิน', 22, (p) => p.emergency_name), text('โทรผู้ติดต่อฉุกเฉิน', 17, (p) => p.emergency_phone),
        long('หมายเหตุ', 30, (p) => p.note), time('เพิ่มเมื่อ', (p) => p.created_at),
      ],
    },
    {
      name: 'สัญญา', about: 'สัญญาและการจองทุกฉบับ ค่าเช่า เงินประกัน และวันเข้าออก',
      rows: sorted(t('contracts'), (k) => k.start_date),
      cols: [
        text('เลขที่สัญญา', 15, (k) => k.no), text('สถานะ', 14, (k) => say('contract', k.status)), ...place((k) => k.room_id, (k) => k.property_id),
        text('ผู้เช่า', 24, tenantOf), int('รหัสผู้เช่า', (k) => k.tenant_id, 10), date('วันเริ่ม', (k) => k.start_date),
        { head: 'วันสิ้นสุดตามสัญญา', width: 17, type: 'date', value: (k) => k.end_date ?? 'ไม่มีกำหนด' }, date('วันจบจริง', (k) => k.ended_on),
        money('ค่าเช่า', (k) => k.rent), money('เงินประกันตามสัญญา', (k) => k.deposit, 16), money('เงินประกันที่ถืออยู่', depositLeft, 16),
        units('เลขไฟตอนเข้า', (k) => k.move_in_electric, 13), units('เลขน้ำตอนเข้า', (k) => k.move_in_water, 13),
        date('แจ้งย้ายออกวันที่', (k) => k.notice_date), date('กำหนดย้ายออก', (k) => k.planned_move_out),
        long('หมายเหตุ', 30, (k) => k.note), text('ผู้ทำสัญญา', 16, (k) => who(k.created_by)), time('ทำรายการเมื่อ', (k) => k.created_at),
      ],
    },
    {
      name: 'ผู้พักร่วม', about: 'คนที่อยู่ด้วยในแต่ละสัญญา ไม่นับผู้เช่าหลัก',
      rows: sorted(t('contract_occupants'), (r) => contract(r)?.start_date, (r) => r.contract_id),
      cols: [...lease(), text('ชื่อผู้พักร่วม', 24, (r) => r.name), text('โทร', 13, (r) => r.phone)],
    },
    {
      name: 'ค่าบริการรายเดือน', about: 'รายการที่เก็บทุกเดือนนอกจากค่าเช่า น้ำ ไฟ ของแต่ละสัญญา',
      rows: sorted(t('contract_charges'), (r) => contract(r)?.start_date, (r) => r.contract_id, (r) => chargeTypes.get(r.charge_type_id)?.sort),
      cols: [
        ...lease(), text('สถานะสัญญา', 14, (r) => say('contract', contract(r)?.status)), text('รายการ', 24, (r) => chargeTypes.get(r.charge_type_id)?.name),
        int('จำนวน', (r) => r.qty), money('ราคาต่อหน่วย', (r) => r.amount), money('รวมต่อเดือน', (r) => r.qty * r.amount),
      ],
    },
    {
      name: 'รถ', about: 'ทะเบียนรถและค่าจอดของแต่ละห้อง',
      rows: sorted(t('vehicles'), contractRoom),
      cols: [
        ...lease(), text('ทะเบียน', 12, (v) => v.plate), text('จังหวัด', 18, (v) => v.province), text('ชนิด', 13, (v) => say('vehicle', v.kind)), text('รายละเอียด', 24, (v) => v.description),
        text('สถานะ', 18, (v) => (!v.active ? 'เอาออกแล้ว' : ['reserved', 'active', 'notice'].includes(contract(v)?.status) ? 'จอดอยู่' : 'สัญญาจบแล้ว')),
        text('รายการค่าจอด', 22, (v) => (v.charge_type_id == null ? 'จอดฟรี' : chargeTypes.get(v.charge_type_id)?.name)), money('ค่าจอดต่อคัน', (v) => parking(v)?.amount),
      ],
    },
    {
      name: 'บิล', about: 'บิลทุกใบ แยกค่าเช่า น้ำ ไฟ ยอดที่รับแล้ว และยอดค้าง',
      rows: bills,
      cols: [
        text('เลขที่บิล', 15, (v) => v.no), month('รอบบิล', (v) => v.period), ...lease(), text('สถานะ', 12, (v) => (billLost(v) ? 'เก็บไม่ได้' : say('bill', v.status))),
        date('วันที่ออก', (v) => v.issue_date), date('ครบกำหนด', (v) => v.due_date),
        money('ค่าเช่า', part('rent', 'amount')), units('ไฟ (หน่วย)', part('electric', 'qty')), money('ค่าไฟ', part('electric', 'amount')),
        units('น้ำ (หน่วย)', part('water', 'qty')), money('ค่าน้ำ', part('water', 'amount')),
        money('ค่าปรับในบิล', part('late_fee', 'amount')), money('อื่นๆ', (v) => (isVoid(v) ? null : v.total - sum(MAIN, (kind) => part(kind, 'amount')(v) ?? 0))),
        money('ยอดบิล', (v) => (isVoid(v) ? null : v.total)), money('รับแล้ว', (v) => (isVoid(v) ? null : billPaid(v))),
        money('ค้าง (ไม่รวมค่าปรับที่ยังเดินอยู่)', (v) => (billLost(v) ? 0 : unpaid(v)), 18), money('เก็บไม่ได้', billLost), money('ยอดที่ยกเลิก', (v) => (isVoid(v) ? v.total : null)),
        money('ค่าปรับต่อวัน', (v) => v.late_fee_per_day), int('ผ่อนผัน (วัน)', (v) => v.late_fee_grace_days), money('ค่าปรับสูงสุด', (v) => v.late_fee_max),
        money('ค่าปรับที่เจ้าของกำหนดเอง', (v) => v.late_fee_override, 15), long('หมายเหตุ', 30, (v) => v.note), time('ทำรายการเมื่อ', (v) => v.created_at),
      ],
    },
    {
      name: 'รายการในบิล', about: 'ทุกบรรทัดของทุกบิล พร้อมเลขมิเตอร์ก่อนและหลัง',
      rows: billItems,
      cols: [
        text('เลขที่บิล', 15, (i) => billOf(i)?.no), month('รอบบิล', (i) => billOf(i)?.period), ...billLease, text('ชนิด', 18, (i) => say('item', i.kind)), text('รายการ', 34, (i) => i.label),
        units('เลขครั้งก่อน', (i) => i.prev_reading), units('เลขครั้งนี้', (i) => i.curr_reading), units('จำนวน', (i) => i.qty), money('ราคาต่อหน่วย', (i) => (i.kind === 'credit' ? i.amount : i.unit_price)),
        money('จำนวนเงิน', (i) => (isVoid(billOf(i)) ? null : i.amount)), money('ยอดที่ยกเลิก', (i) => (isVoid(billOf(i)) ? i.amount : null)),
        text('รายการเรียกเก็บ', 22, (i) => chargeTypes.get(i.charge_type_id)?.name), text('เลขที่งานซ่อม', 15, (i) => repairs.get(i.repair_id)?.no),
      ],
    },
    {
      name: 'รับเงิน', about: 'เงินที่รับเข้าบิลทุกครั้ง เลขที่ใบเสร็จ และสลิปที่รอตรวจ',
      rows: sorted(t('payments'), (p) => p.paid_on),
      cols: [
        date('วันที่รับ', (p) => p.paid_on), text('เลขที่ใบเสร็จ', 16, (p) => p.receipt_no), text('เลขที่บิล', 15, (p) => billOf(p)?.no), month('รอบบิล', (p) => billOf(p)?.period), ...billLease,
        text('วิธีรับเงิน', 17, (p) => say('method', p.method)), text('สถานะ', 18, (p) => say('payment', p.status)),
        money('จำนวนเงิน', (p) => (counted(p) ? p.amount : null)), money('ยอดที่ไม่นับ (รอตรวจหรือยกเลิก)', (p) => (counted(p) ? null : p.amount), 18),
        text('บันทึกจาก', 16, (p) => say('paymentSource', p.source)), text('เหตุผลที่ไม่รับหรือยกเลิก', 24, (p) => p.reject_reason),
        text('ผู้ตรวจ', 16, (p) => who(p.reviewed_by)), time('ตรวจเมื่อ', (p) => p.reviewed_at), time('ทำรายการเมื่อ', (p) => p.created_at),
      ],
    },
    {
      name: 'เงินประกัน', about: 'เงินประกันและเงินจอง รับเป็นบวก คืนหรือหักเป็นลบ รวมกันคือเงินที่ถืออยู่ ค่าใช้จ่ายที่รับหลังย้ายออกแยกอยู่ในช่องของตัวเอง',
      rows: sorted(t('deposit_transactions'), (d) => d.date),
      cols: [
        date('วันที่', (d) => d.date), ...lease(), text('ประเภท', 15, (d) => say('deposit', d.kind)), money('จำนวนเงิน', (d) => depositAmount(d) || null), money('ค่าใช้จ่ายที่รับหลังย้ายออก', (d) => (d.kind === 'collect' ? d.amount : null), 18), text('วิธี', 14, (d) => say('method', d.method)),
        long('หมายเหตุ', 30, (d) => d.note), text('ผู้บันทึก', 16, (d) => who(d.created_by)), time('ทำรายการเมื่อ', (d) => d.created_at),
      ],
    },
    {
      name: 'รายจ่าย', about: 'รายจ่ายของหอทุกรายการ รวมค่าซ่อม',
      rows: sorted(t('expenses'), (e) => e.date),
      cols: [
        date('วันที่จ่าย', (e) => e.date), text('หมวด', 22, (e) => e.category), long('รายละเอียด', 36, (e) => e.detail), money('จำนวนเงิน', (e) => e.amount),
        text('เลขที่งานซ่อม', 15, (e) => repairs.get(e.repair_id)?.no), ...place((e) => repairs.get(e.repair_id)?.room_id, (e) => e.property_id),
        text('ผู้บันทึก', 16, (e) => who(e.created_by)), time('ทำรายการเมื่อ', (e) => e.created_at),
      ],
    },
    {
      name: 'เลขมิเตอร์', about: 'เลขน้ำไฟที่จดทุกครั้ง',
      rows: sorted(t('meter_readings'), (m) => m.period, byRoom((m) => meters.get(m.meter_id)?.room_id), (m) => meters.get(m.meter_id)?.kind),
      cols: [
        month('รอบ', (m) => m.period), date('วันที่จด', (m) => m.date), ...place((m) => meters.get(m.meter_id)?.room_id), text('มิเตอร์', 9, (m) => say('meter', meters.get(m.meter_id)?.kind)),
        { ...units('เลขที่อ่านได้', null, 13), value: (m) => m.value ?? 'มีแต่รูป' }, text('จดตอนไหน', 14, (m) => say('reading', m.kind)), int('รหัสมิเตอร์', (m) => m.meter_id, 11),
        text('ผู้จด', 16, (m) => who(m.created_by)), time('ทำรายการเมื่อ', (m) => m.created_at),
      ],
    },
    {
      name: 'ตัวมิเตอร์', about: 'มิเตอร์ที่ติดในแต่ละห้อง รวมตัวที่เปลี่ยนออกแล้ว',
      rows: sorted(t('meters'), byRoom((m) => m.room_id), (m) => m.kind),
      cols: [
        int('รหัสมิเตอร์', (m) => m.id, 11), ...place((m) => m.room_id), text('มิเตอร์', 9, (m) => say('meter', m.kind)), text('หมายเลขเครื่อง', 18, (m) => m.serial),
        units('เลขเริ่มต้น', (m) => m.start_reading), date('วันที่ติดตั้ง', (m) => m.installed_on), date('วันที่ถอด', (m) => m.removed_on),
      ],
    },
    {
      name: 'แจ้งซ่อม', about: 'งานซ่อมทุกงาน ช่าง วันนัด และค่าใช้จ่าย',
      rows: sorted(t('repairs'), (r) => r.created_at),
      cols: [
        text('เลขที่งาน', 15, (r) => r.no), time('แจ้งเมื่อ', (r) => r.created_at), text('สถานะ', 14, (r) => say('repair', r.status)), ...place((r) => r.room_id, (r) => r.property_id),
        text('ผู้เช่า', 24, (r) => tenantOf(contract(r))), text('เลขที่สัญญา', 15, (r) => contract(r)?.no), text('หมวด', 16, (r) => r.category), long('อาการ', 36, (r) => r.detail),
        text('เวลาที่ให้เข้าห้องได้', 22, (r) => r.access_note), text('ช่าง', 18, (r) => technicians.get(r.technician_id)?.name),
        date('วันนัดช่าง', (r) => r.scheduled_for?.slice(0, 10)), text('เวลานัด', 10, (r) => r.scheduled_for?.slice(11)),
        money('ค่าแรง', (r) => r.labor_cost), money('ค่าอะไหล่', (r) => r.parts_cost), text('ใครจ่าย', 10, (r) => say('chargedTo', r.charged_to)),
        time('เสร็จเมื่อ', (r) => r.completed_at), text('แจ้งโดย', 16, (r) => say('source', r.source)),
      ],
    },
    {
      name: 'ประวัติงานซ่อม', about: 'การเปลี่ยนสถานะและโน้ตของแต่ละงาน',
      rows: sorted(t('repair_updates'), (u) => u.created_at),
      cols: [
        time('เมื่อ', (u) => u.created_at), text('เลขที่งาน', 15, (u) => repairs.get(u.repair_id)?.no), text('สถานะ', 18, (u) => (u.status === 'internal' ? 'โน้ตภายใน' : say('repair', u.status))),
        long('ข้อความ', 44, (u) => u.note), text('ผู้บันทึก', 16, (u) => who(u.user_id)),
      ],
    },
    {
      name: 'ช่าง', about: 'รายชื่อช่างและเบอร์โทร',
      rows: sorted(t('technicians'), (x) => (x.active ? 0 : 1), (x) => x.name),
      cols: [text('ชื่อช่าง', 22, (x) => x.name), text('โทร', 13, (x) => x.phone), text('งานที่ทำ', 24, (x) => x.skill), text('สถานะ', 13, (x) => (x.active ? 'ใช้อยู่' : 'เลิกใช้แล้ว'))],
    },
    {
      name: 'พัสดุ', about: 'พัสดุที่รับไว้ และใครมารับไปเมื่อไร',
      rows: sorted(t('parcels'), (p) => p.received_at),
      cols: [
        time('มาถึงเมื่อ', (p) => p.received_at), ...place((p) => p.room_id, (p) => p.property_id), text('ผู้รับ', 24, (p) => p.recipient), text('เลขที่สัญญา', 15, (p) => contract(p)?.no),
        text('ขนส่ง', 16, (p) => p.carrier), text('เลขพัสดุ', 20, (p) => p.tracking_no), time('รับไปเมื่อ', (p) => p.picked_up_at), text('คนที่มารับ', 20, (p) => p.picked_up_by),
        long('หมายเหตุ', 26, (p) => p.note), text('ผู้บันทึก', 16, (p) => who(p.created_by)),
      ],
    },
    {
      name: 'ประกาศ', about: 'ประกาศถึงผู้เช่า',
      rows: sorted(t('announcements'), (a) => a.created_at),
      cols: [
        time('เขียนเมื่อ', (a) => a.created_at), ...(manyProperties ? [text('หอ', 18, (a) => properties.get(a.property_id)?.name)] : []),
        text('ถึง', 16, (a) => (a.building_id == null ? 'ทุกอาคาร' : buildings.get(a.building_id)?.name)), text('หัวข้อ', 30, (a) => a.title), long('เนื้อหา', 60, (a) => a.body),
        time('ประกาศเมื่อ', (a) => a.published_at), text('ผู้เขียน', 16, (a) => who(a.created_by)),
      ],
    },
    {
      name: 'ย้ายออก', about: 'การตรวจห้องและสรุปเงินประกันของคนที่ย้ายออก',
      rows: sorted(t('move_outs'), (m) => m.date),
      cols: [
        date('วันที่ย้ายออก', (m) => m.date), ...lease(), text('สถานะ', 15, (m) => say('moveOut', m.status)),
        units('เลขไฟครั้งก่อน', (m) => m.electric_prev, 13), units('เลขไฟวันออก', (m) => m.electric_reading, 13), money('ค่าไฟต่อหน่วย', (m) => m.electric_rate),
        units('เลขน้ำครั้งก่อน', (m) => m.water_prev, 13), units('เลขน้ำวันออก', (m) => m.water_reading, 13), money('ค่าน้ำต่อหน่วย', (m) => m.water_rate),
        money('เงินประกันที่ถือไว้', (m) => m.deposit_held, 15), money('หักรวม', (m) => m.total_deductions), money('คืนผู้เช่า (ติดลบคือผู้เช่าจ่ายเพิ่ม)', (m) => m.net, 18),
        money('รับเพิ่มแล้ว', (m) => paidLater.get(m.contract_id)), money('ยังรอรับ', (m) => (owing(m) ? (m.settled_on ? 0 : -m.net - paidLater.get(m.contract_id)) : null)),
        money('เก็บไม่ได้', (m) => (owing(m) && m.settled_on ? -m.net - paidLater.get(m.contract_id) || null : null)),
        date('จบเรื่องเงินวันที่', (m) => m.settled_on), text('วิธี', 12, (m) => say('method', m.settled_method)), long('หมายเหตุ', 30, (m) => m.note),
        text('ผู้ปิดสัญญา', 16, (m) => who(m.finalized_by)), time('ปิดสัญญาเมื่อ', (m) => m.finalized_at),
      ],
    },
    {
      name: 'รายการย้ายออก', about: 'ผลตรวจห้องและรายการที่หักของแต่ละการย้ายออก',
      rows: sorted(t('move_out_items'), (i) => moveOuts.get(i.move_out_id)?.date, (i) => i.move_out_id, (i) => i.sort),
      cols: [
        ...lease((i) => contract(moveOuts.get(i.move_out_id) ?? {})), text('ชนิด', 20, (i) => say('moveOutItem', i.kind)), text('รายการ', 34, (i) => i.label),
        text('สภาพ', 13, (i) => say('condition', i.condition)), money('จำนวนเงินที่หัก', (i) => i.amount, 14), long('รายละเอียด', 30, (i) => i.note),
        text('เลขที่บิล', 15, (i) => billOf(i)?.no), text('เลขที่งานซ่อม', 15, (i) => repairs.get(i.repair_id)?.no),
      ],
    },
    {
      name: 'ไฟล์แนบ', about: 'รายชื่อรูปและเอกสารที่แนบไว้ ตัวไฟล์เปิดดูได้ในแอพ',
      rows: sorted(t('files').filter((f) => !f.deleted_at), (f) => f.id),
      cols: [
        int('รหัสไฟล์', (f) => f.id, 10), text('แนบกับ', 19, (f) => say('file', f.owner_type)), text('ของ', 30, fileRef), text('ชื่อไฟล์', 30, (f) => f.name), text('ชนิด', 17, (f) => f.mime),
        int('ขนาด (KB)', (f) => Math.ceil(f.size / 1024), 11), time('แนบเมื่อ', (f) => f.created_at), text('ผู้แนบ', 16, (f) => (f.uploaded_by == null ? 'ผู้เช่า' : who(f.uploaded_by))),
        text('ที่เก็บใน GitHub', 62, (f) => `files/${f.storage_key}`),
      ],
    },
    {
      name: 'ตั้งค่า', about: 'ข้อมูลหอ อัตราค่าน้ำค่าไฟ รอบบิล และรายการเรียกเก็บ',
      rows: settings,
      cols: [
        ...(manyProperties ? [text('หอ', 18, (s) => properties.get(s.property_id)?.name)] : []),
        text('หมวด', 28, (s) => s.part), text('เรื่อง', 34, (s) => s.label), text('ค่าที่ตั้งไว้', 34, (s) => s.value), text('หน่วย', 34, (s) => s.unit),
      ],
    },
    {
      name: 'ผู้ใช้งาน', about: 'บัญชีที่เข้าแอพได้ ไม่มีรหัสผ่านในไฟล์นี้',
      rows: sorted(t('users'), (u) => u.id),
      cols: [
        text('ชื่อ', 22, (u) => u.name), text('ชื่อผู้ใช้', 18, (u) => u.username), text('โทร', 13, (u) => u.phone), text('สิทธิ์', 12, (u) => say('role', u.role)),
        text('สถานะ', 13, (u) => (u.active ? 'ใช้งานได้' : 'ปิดใช้งาน')), time('เพิ่มเมื่อ', (u) => u.created_at),
      ],
    },
    {
      name: 'ประวัติการแก้ไข', about: 'ใครทำอะไรในแอพ เมื่อไร',
      rows: sorted(t('audit_log'), (a) => a.id),
      cols: [time('เมื่อ', (a) => a.created_at), text('ผู้ทำ', 18, (a) => (a.user_id == null ? 'ระบบ' : who(a.user_id))), long('ทำอะไร', 70, (a) => a.summary)],
    },
  ]

  const sheets = list.map(({ name, rows, cols }) => ({
    name,
    cols: cols.map(({ width, type }) => ({ width, type })),
    rows: [{ s: 'head', c: cols.map((c) => c.head) }, ...rows.map((r) => cols.map((c) => c.value(r) ?? null))],
    freeze: [0, 1],
    filter: rows.length ? [1, rows.length + 1] : undefined,
  }))
  return [frontSheet(tables, list, [...properties.values()]), ...sheets]
}

const NOTES = [
  'แอพสร้างไฟล์นี้จากข้อมูลจริง แก้ในไฟล์นี้แล้วข้อมูลในแอพไม่เปลี่ยน ถ้าต้องแก้ข้อมูลให้แก้ในแอพ',
  'มีเลขบัตรประชาชน เบอร์โทร และที่อยู่ของผู้เช่า ก่อนส่งให้คนอื่นควรลบแผ่น "ผู้เช่า" ออก',
  'เงินเป็นบาท วันที่และเวลาเป็นเวลาไทย กรอง เรียง และรวมยอดได้ทันที',
  'แผ่นต่างๆ เชื่อมกันด้วยเลขที่สัญญาและเลขที่บิล',
]

/** แผ่นแรก: สารบัญที่กดไปแต่ละแผ่นได้ */
function frontSheet(tables, list, properties) {
  // ไม่ใช้เวลาที่สร้างไฟล์ เพราะข้อมูลเดิมต้องได้ไฟล์เดิม
  const last = Object.keys(tables).filter((n) => !LEFT_OUT.tables.includes(n)).reduce((max, n) => tables[n].reduce((m, r) => (r.created_at > m ? r.created_at : m), max), '')
  const rows = [
    { s: 'title', c: [`ข้อมูลทั้งหมดของ ${properties.map((p) => p.name).join(' และ ') || 'หอพัก'}`] },
    ...NOTES.map((n) => ({ s: 'note', c: [n] })),
    [],
    { s: 'head', c: ['แผ่น', 'จำนวนรายการ', 'มีอะไรบ้าง'] },
    ...list.map(({ name, rows: r, about }) => [name, r.length, about]),
    [],
    ['รายการล่าสุดในไฟล์นี้', last ? { v: last, t: 'time' } : null, 'ใช้ดูว่าไฟล์ที่ถืออยู่ใหม่แค่ไหน'],
  ]
  const first = NOTES.length + 4
  return {
    name: 'สารบัญ', rows,
    cols: [{ width: 24, type: 'text' }, { width: 19, type: 'int' }, { width: 74, type: 'long' }],
    links: Object.fromEntries(list.map(({ name }, i) => [`A${first + i}`, `'${name}'!A1`])),
  }
}

/** ข้อมูลที่หน้าตั้งค่าส่งมา: ชื่อช่องครั้งเดียวต่อตาราง แล้วตามด้วยแถวเป็น array */
export const unpack = (tables) =>
  Object.fromEntries(Object.entries(tables).map(([name, { cols, rows }]) => [name, rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])))]))
