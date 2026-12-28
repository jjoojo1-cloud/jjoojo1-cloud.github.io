/*
 * สร้างไฟล์ .xlsx (zip ของ XML) จากข้อมูลที่ src/lib/report-sheets.ts ส่งมา รูปแบบข้อมูลอยู่ที่ชนิด Sheet ในไฟล์นั้น
 * ไม่ใช้ไลบรารี เพราะต้องการเพียงตาราง สูตร และหน้าตาไม่กี่แบบ
 */
const NS = 'http://schemas.openxmlformats.org'
const MAIN = `xmlns="${NS}/spreadsheetml/2006/main"`
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

const XML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
// ตัวอักษรควบคุมทำให้ Excel เปิดไฟล์ไม่ได้
const esc = (s) => String(s).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => XML[c])

/** 0 → A, 26 → AA */
const colName = (i) => (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))

// ── หน้าตา: ทุกแบบของแถวคูณกับทุกชนิดข้อมูล ──
const TYPES = ['text', 'long', 'date', 'month', 'time', 'money', 'int', 'units', 'percent']
const LEFT = 5 // ชนิดก่อนหน้านี้ชิดซ้าย ตั้งแต่นี้ไปเป็นตัวเลขชิดขวา
const LOOKS = {
  //      [ฟอนต์, พื้น, เส้น]
  body: [0, 0, 1], title: [2, 0, 0], note: [4, 0, 0], head: [3, 2, 0], group: [1, 3, 1], total: [1, 0, 2],
}
const LOOK_NAMES = Object.keys(LOOKS)
const styleId = (look, type) => 1 + LOOK_NAMES.indexOf(look) * TYPES.length + TYPES.indexOf(type)

function styles(satang, partUnits) {
  const money = satang ? '#,##0.00' : '#,##0'
  // 107041E = เลขอารบิก ปฏิทินพุทธ ภาษาไทย ค่าในช่องยังเป็นวันที่จริง
  const formats = { 164: '[$-107041E]d mmm yyyy', 165: '[$-107041E]mmm yyyy', 166: `${money};[Red]\\-${money};\\-`, 167: '0.0%', 168: '[$-107041E]d mmm yyyy hh:mm' }
  const byType = { text: 0, long: 0, date: 164, month: 165, time: 168, money: 166, int: 3, units: partUnits ? 4 : 3, percent: 167 } // 3 = #,##0 และ 4 = #,##0.00
  const font = (size, color, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Tahoma"/><family val="2"/></font>`
  const fill = (color) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`
  const line = (side, style, color) => `<${side} style="${style}"><color rgb="FF${color}"/></${side}>`
  const xfs = LOOK_NAMES.flatMap((look) => TYPES.map((type, i) => {
    const [f, bg, border] = LOOKS[look]
    const free = look === 'title' || look === 'note' // ข้อความยาวพ้นช่องไปทางขวาได้
    const wrap = !free && (look === 'head' || type === 'long')
    const left = free || i < LEFT
    const indent = left && !free && look !== 'group' // เว้นขอบซ้าย ไม่ให้ข้อความชิดตัวเลขของช่องก่อนหน้า
    return `<xf numFmtId="${byType[type]}" fontId="${f}" fillId="${bg}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">`
      + `<alignment horizontal="${left ? 'left' : 'right'}" vertical="${look === 'head' ? 'center' : 'top'}"${wrap ? ' wrapText="1"' : ''}${indent ? ' indent="1"' : ''}/></xf>`
  }))
  return `${HEAD}<styleSheet ${MAIN}>`
    + `<numFmts count="${Object.keys(formats).length}">${Object.entries(formats).map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${esc(code)}"/>`).join('')}</numFmts>`
    + `<fonts count="5">${font(11, '12262A')}${font(11, '12262A', 1)}${font(13, '1F5C57', 1)}${font(11, 'FFFFFF', 1)}${font(10, '526669')}</fonts>`
    + `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('1F5C57')}${fill('DCEBE7')}</fills>`
    + `<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/>${line('bottom', 'thin', 'D3DFDD')}<diagonal/></border>`
    + `<border><left/><right/>${line('top', 'thin', '12262A')}${line('bottom', 'thin', 'D3DFDD')}<diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="${xfs.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfs.join('')}</cellXfs>`
    + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
}

// ── แผ่นงาน ──

/** วันที่ใน Excel คือจำนวนวันนับจาก 30 ธ.ค. 1899 */
const serial = (date) => Date.parse(date) / 86400000 + 25569
/** เวลา UTC ISO เป็นวันและเวลาไทย ตัดเหลือนาที เศษทศนิยมที่ยาวเกินทำให้บางโปรแกรมแสดงคลาดไปหนึ่งนาที */
const thaiTime = (iso) => Math.floor(Date.parse(iso) / 60000 + 420) / 1440 + 25569
const toExcel = { date: serial, month: (m) => serial(m + '-01'), time: thaiTime, money: (satang) => satang / 100 }

function cell(ref, value, type, look) {
  const { v = value, f, t = type } = value !== null && typeof value === 'object' ? value : {}
  const s = styleId(look, t)
  if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${s}"/>`
  const isDate = t === 'date' || t === 'month' || t === 'time'
  if (typeof v === 'string' && (!isDate || !/^\d{4}-\d\d/.test(v))) return `<c r="${ref}" s="${s}" t="inlineStr"><is><t${/^\s|\s$/.test(v) ? ' xml:space="preserve"' : ''}>${esc(v)}</t></is></c>`
  return `<c r="${ref}" s="${s}">${f ? `<f>${esc(f)}</f>` : ''}<v>${(toExcel[t] ?? Number)(v)}</v></c>`
}

function worksheet({ cols, rows, freeze, filter, links }, first) {
  const names = cols.map((_, i) => colName(i))
  const data = rows.map((row, r) => {
    const { s: look, c } = Array.isArray(row) ? { s: 'body', c: row } : row
    return `<row r="${r + 1}">${c.map((v, i) => cell(names[i] + (r + 1), v, cols[i].type, look)).join('')}</row>`
  })
  const last = `${names[names.length - 1]}${rows.length}`
  const [x, y] = freeze ?? [0, 0]
  const pane = x && y ? 'bottomRight' : y ? 'bottomLeft' : 'topRight'
  const text = names.filter((_, i) => cols[i].type === 'text')
  return `${HEAD}<worksheet ${MAIN}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/>`
    + `<sheetViews><sheetView workbookViewId="0"${first ? ' tabSelected="1"' : ''}>`
    + (x || y ? `<pane${x ? ` xSplit="${x}"` : ''}${y ? ` ySplit="${y}"` : ''} topLeftCell="${colName(x)}${y + 1}" activePane="${pane}" state="frozen"/><selection pane="${pane}" activeCell="${colName(x)}${y + 1}" sqref="${colName(x)}${y + 1}"/>` : '')
    + `</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `<cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${data.join('')}</sheetData>`
    + (filter ? `<autoFilter ref="A${filter[0]}:${names[names.length - 1]}${filter[1]}"/>` : '')
    + (links ? `<hyperlinks>${Object.entries(links).map(([ref, to]) => `<hyperlink ref="${ref}" location="${esc(to)}" display="${esc(to)}"/>`).join('')}</hyperlinks>` : '')
    + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>`
    + `<headerFooter><oddFooter>&amp;L&amp;A&amp;Rหน้า &amp;P จาก &amp;N</oddFooter></headerFooter>`
    // เลขห้องและเลขที่เอกสารเป็นข้อความ ไม่ต้องให้ Excel เตือนทุกช่อง
    + (text.length ? `<ignoredErrors><ignoredError sqref="${text.map((n) => `${n}1:${n}${rows.length}`).join(' ')}" numberStoredAsText="1"/></ignoredErrors>` : '')
    + `</worksheet>`
}

/** มีค่าที่ไม่เต็มหน่วยหรือไม่ ถ้าไม่มีให้ทั้งไฟล์แสดงเป็นจำนวนเต็ม */
const hasPart = (sheets, type, whole) =>
  sheets.some(({ cols, rows }) => rows.some((row) => (Array.isArray(row) ? row : row.c).some((c, i) => {
    const v = c?.v ?? c
    return typeof v === 'number' && (c?.t ?? cols[i].type) === type && v % whole !== 0
  })))

/**
 * same: ข้อมูลเดิมได้ไฟล์เดิมทุกไบต์ และไม่บีบอัด ใช้กับไฟล์ที่เก็บใน git ซึ่งบีบให้เองและเก็บเฉพาะส่วนที่ต่างได้เมื่อเนื้อไฟล์ไม่ถูกบีบมาก่อน
 */
export async function xlsx(sheets, { same = false } = {}) {
  const part = (i) => `xl/worksheets/sheet${i + 1}.xml`
  const type = (path, name) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${name}+xml"/>`
  const rel = (id, name, target) => `<Relationship Id="rId${id}" Type="${NS}/officeDocument/2006/relationships/${name}" Target="${target}"/>`
  // หัวตารางที่ตรึงไว้พิมพ์ซ้ำทุกหน้า
  const titles = sheets.flatMap(({ name, freeze }, i) =>
    freeze?.[1] ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(name)}'!$${freeze[1]}:$${freeze[1]}</definedName>`] : [])
  const files = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + `${type('xl/workbook.xml', 'sheet.main')}${type('xl/styles.xml', 'styles')}${sheets.map((_, i) => type(part(i), 'worksheet')).join('')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships">${rel(1, 'officeDocument', 'xl/workbook.xml')}</Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook ${MAIN} xmlns:r="${NS}/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews>`
      + `<sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${titles.length ? `<definedNames>${titles.join('')}</definedNames>` : ''}</workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${NS}/package/2006/relationships">${sheets.map((_, i) => rel(i + 1, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${rel(sheets.length + 1, 'styles', 'styles.xml')}</Relationships>`,
    'xl/styles.xml': styles(hasPart(sheets, 'money', 100), hasPart(sheets, 'units', 1)),
    ...Object.fromEntries(sheets.map((s, i) => [part(i), worksheet(s, i === 0)])),
  }
  return new Blob(await zip(files, same), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

// ── zip ──

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})
function crc32(bytes) {
  let c = -1
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

const deflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())

/** เขียนตัวเลขแบบ little-endian จากคู่ [ขนาดเป็นไบต์, ค่า] */
function bytesOf(...fields) {
  const view = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0)))
  let at = 0
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true)
    else view.setUint32(at, value, true)
    at += size
  }
  return new Uint8Array(view.buffer)
}

async function zip(files, same) {
  const now = same ? new Date(1980, 0, 1) : new Date()
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const body = []
  const directory = []
  let offset = 0
  for (const [path, text] of Object.entries(files)) {
    const name = new TextEncoder().encode(path)
    const raw = new TextEncoder().encode(text)
    // เบราว์เซอร์รุ่นเก่าบีบอัดไม่ได้ เก็บแบบไม่บีบแทน
    const packed = same ? null : await deflate(raw).catch(() => null)
    const data = packed ?? raw
    const common = [[2, 20], [2, 0x0800], [2, packed ? 8 : 0], [2, time], [2, date], [4, crc32(raw)], [4, data.length], [4, raw.length], [2, name.length], [2, 0]]
    body.push(bytesOf([4, 0x04034b50], ...common), name, data)
    directory.push(bytesOf([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name)
    offset += 30 + name.length + data.length
  }
  const size = directory.reduce((n, b) => n + b.length, 0)
  const count = directory.length / 2
  return [...body, ...directory, bytesOf([4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, offset], [2, 0])]
}
