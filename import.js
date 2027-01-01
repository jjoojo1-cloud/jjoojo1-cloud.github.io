/* อ่านไฟล์ .xlsx ในเบราว์เซอร์ (xlsx คือ zip ของ XML) แล้วส่งเฉพาะข้อมูลในตารางไปให้เซิร์ฟเวอร์ตรวจ */
async function unzip(buffer) {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip')
  const files = new Map()
  let p = view.getUint32(end + 16, true)
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const [size, nameLen, extraLen, commentLen] = [view.getUint32(p + 20, true), view.getUint16(p + 28, true), view.getUint16(p + 30, true), view.getUint16(p + 32, true)]
    const local = view.getUint32(p + 42, true)
    const name = new TextDecoder().decode(new Uint8Array(buffer, p + 46, nameLen))
    files.set(name, { method: view.getUint16(p + 10, true), size, local })
    p += 46 + nameLen + extraLen + commentLen
  }
  return async (name) => {
    const f = files.get(name)
    if (!f) return null
    const start = f.local + 30 + view.getUint16(f.local + 26, true) + view.getUint16(f.local + 28, true)
    const raw = new Blob([new Uint8Array(buffer, start, f.size)])
    const text = await (f.method === 0 ? raw.text() : new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text())
    return new DOMParser().parseFromString(text, 'application/xml')
  }
}

const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)]
// ข้าม rPh (คำอ่านกำกับ) ซึ่งไม่ใช่เนื้อความ
const textOf = (node) => tags(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('')

async function readWorkbook(file) {
  const open = await unzip(await file.arrayBuffer())
  const book = await open('xl/workbook.xml')
  const rels = await open('xl/_rels/workbook.xml.rels')
  if (!book || !rels) throw new Error('not a workbook')
  const target = new Map(tags(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]))
  const strings = await open('xl/sharedStrings.xml')
  const shared = strings ? tags(strings, 'si').map(textOf) : []
  const sheets = {}
  for (const s of tags(book, 'sheet')) {
    const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
    const t = target.get(rid) ?? ''
    const xml = await open(t.startsWith('/') ? t.slice(1) : 'xl/' + t)
    if (!xml) continue
    const rows = {}
    for (const c of tags(xml, 'c')) {
      const [, col, row] = (c.getAttribute('r') ?? '').match(/^([A-Z]+)(\d+)$/) ?? []
      if (!col) continue
      const type = c.getAttribute('t')
      const v = tags(c, 'v')[0]?.textContent
      const value = type === 'inlineStr' ? textOf(c) : v == null || type === 'e' ? null : type === 's' ? shared[Number(v)] : type === 'str' ? v : Number(v)
      if (value != null && value !== '') (rows[row] ??= {})[col] = value
    }
    sheets[s.getAttribute('name').trim()] = rows
  }
  return sheets
}

/** จับคู่คอลัมน์กับชื่อช่องในแถวซ่อนของแม่แบบ */
function extract(sheets) {
  const start = sheets['เริ่มที่นี่']
  const out = { version: start?.['1']?.G ?? null, settings: {}, tables: {} }
  for (const row of Object.values(sheets['ตั้งค่า'] ?? {})) if (row.A && row.A !== 'key' && row.C != null) out.settings[row.A] = row.C
  for (const [key, name] of [['rooms', 'ห้องพัก'], ['tenants', 'ผู้เช่า'], ['meters', 'มิเตอร์'], ['vehicles', 'รถ']]) {
    const rows = sheets[name] ?? {}
    const keys = rows['2'] ?? {}
    out.tables[key] = Object.entries(rows)
      .filter(([n]) => Number(n) >= 5)
      .map(([n, cells]) => ({ row: Number(n), ...Object.fromEntries(Object.entries(cells).filter(([c]) => keys[c] && keys[c] !== 'row_no').map(([c, v]) => [keys[c], v])) }))
  }
  return out
}

const form = document.querySelector('form[data-import]')
form?.elements.workbook.addEventListener('change', async (e) => {
  const file = e.target.files[0]
  const status = form.querySelector('[data-status]')
  if (!file) return
  status.textContent = 'กำลังอ่านไฟล์…'
  try {
    const data = extract(await readWorkbook(file))
    if (data.version == null) throw new Error('not the template')
    form.elements.data.value = JSON.stringify(data)
    submitForm(form)
  } catch {
    e.target.value = ''
    status.textContent = 'อ่านไฟล์นี้ไม่ได้ ใช้ไฟล์ Excel ที่ดาวน์โหลดจากข้อ 1 และอย่าตั้งรหัสผ่านให้ไฟล์'
  }
})
