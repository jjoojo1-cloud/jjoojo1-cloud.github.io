// ส่งบิลและใบเสร็จให้ผู้เช่าเป็นรูป และจำว่าห้องไหนส่งแล้ว ใช้ $$ จาก app.js
// วาดลง canvas เอง ไม่แปลงหน้าเว็บเป็นรูปผ่าน SVG เพราะ Safari ไม่ยอมให้อ่านรูปแบบนั้นออกมา

const words = 'Segmenter' in Intl ? new Intl.Segmenter('th', { granularity: 'word' }) : null
// ตัดคำไทยเมื่อทำได้ ไม่งั้นตัดระหว่างตัวอักษรโดยไม่แยกสระและวรรณยุกต์ออกจากตัวพยัญชนะ
const cut = (text) =>
  words ? [...words.segment(text)].map((s) => s.segment) : text.match(/[^\u0E31\u0E34-\u0E3A\u0E47-\u0E4E][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*/gu) ?? []
// วันที่ เลขที่ และจำนวนกับหน่วยเป็นชิ้นเดียว ตัวตัดคำแยก "25 ม.ค." กลางชื่อเดือน
const WHOLE = /((?:\d{1,2} )?(?:เม|มี|มิ|[กตธพมส])\.[กคพย]\.(?: \d{4})?|[A-Za-z−-]*\d[\d,./:-]*(?: (?:บาท|หน่วย|วัน|เดือน|รายการ|น\.))?)/
const pieces = (text) => text.split(WHOLE).flatMap((s, i) => (i % 2 ? [s] : cut(s)))

async function drawDoc(shown) {
  // ในใบสรุปย้ายออก ลิงก์ใบเสร็จและชื่อคนรับเงินมีไว้ดูบนจอ ช่องเซ็นชื่อมีไว้พิมพ์
  const doc = shown.cloneNode(true)
  for (const el of $$('.no-print,.signs', doc)) el.remove()
  const W = 720
  const PAD = 36
  const RIGHT = W - PAD
  const css = getComputedStyle(document.documentElement)
  const [ink, muted, line] = ['--ink', '--muted', '--line-strong'].map((name) => css.getPropertyValue(name).trim())
  const family = getComputedStyle(document.body).fontFamily
  const pen = document.createElement('canvas').getContext('2d')
  const font = (size, weight) => `${weight} ${size}px ${family}`
  const text = (el) => (el ? el.textContent : '').replace(/\s+/g, ' ').trim()
  await Promise.all([400, 600].map((w) => document.fonts.load(font(20, w), text(doc)))).catch(() => {})

  const ops = []
  const wrap = (s, size, weight, width) => {
    pen.font = font(size, weight)
    const lines = []
    let now = ''
    for (const p of pieces(s)) {
      if (now && pen.measureText(now + p).width > width) {
        lines.push(now.trim())
        now = ''
      }
      now += p
    }
    if (now.trim()) lines.push(now.trim())
    return lines
  }
  // เขียนข้อความเริ่มที่ความสูง top คืนความสูงของบรรทัดถัดไป
  const write = (s, top, { size = 18, weight = 400, x = PAD, width = RIGHT - PAD, align = 'left', fill = ink } = {}) => {
    for (const l of wrap(s, size, weight, width)) {
      top += Math.round(size * 1.5)
      const base = top - Math.round(size * 0.42)
      ops.push((c) => {
        c.font = font(size, weight)
        c.textAlign = align
        c.fillStyle = fill
        c.fillText(l, x, base)
      })
    }
    return top
  }
  const rule = (at, height, fill) => ops.push((c) => {
    c.fillStyle = fill
    c.fillRect(PAD, at, RIGHT - PAD, height)
  })

  const [left, right] = doc.querySelectorAll('header>div')
  const toRight = { x: RIGHT, align: 'right', width: 300 }
  let a = write(text(left.querySelector('strong')), PAD, { size: 22, weight: 600, width: 330 })
  for (const s of $$('small', left)) for (const l of s.textContent.split('\n')) a = write(l.trim(), a, { size: 15, fill: muted, width: 330 })
  let b = write(text(right.querySelector('h2')), PAD, { ...toRight, size: 24, weight: 600 })
  for (const d of $$('dl div', right)) b = write(`${text(d.querySelector('dt'))} ${text(d.querySelector('dd'))}`, b, { ...toRight, size: 16 })
  let y = Math.max(a, b) + 12
  rule(y, 2, ink)
  y += 8

  const row = (tr) => {
    const net = tr.matches('.net')
    const bold = net || tr.matches('.total')
    const look = { size: net ? 24 : 18, weight: bold ? 600 : 400 }
    const name = tr.querySelector('th').cloneNode(true)
    const small = name.querySelector('small')
    if (small) small.remove()
    if (bold) rule(y + 4, net ? 3 : 1, ink)
    y += bold ? 10 : 2
    const end = write(text(tr.querySelector('td')), y, { ...look, ...toRight, width: 260 })
    let t = write(text(name), y, { ...look, width: 420 })
    // อยู่ใต้ยอดเงินแล้ว จึงใช้ได้เต็มความกว้าง
    if (small) t = write(text(small), t - 2, { size: 17 })
    y = Math.max(end, t)
  }
  for (const el of [...doc.children].slice(1)) {
    if (el.matches('.to')) {
      const who = el.cloneNode(true)
      const side = who.querySelector('span')
      if (side) side.remove()
      y = write(text(who), y, { size: 20, weight: 600 })
      if (side) y = write(text(side), y, { size: 16, fill: muted })
      y += 6
    } else if (el.matches('table')) {
      $$('tr', el).forEach(row)
      y += 10
    } else if (el.matches('footer')) {
      rule(y, 1, line)
      y += 6
      for (const p of el.children) y = write(text(p), y, { weight: p.querySelector('strong') ? 600 : 400 })
    } else if (text(el) !== 'ผู้รับเงิน') y = write(text(el), y, { size: 16 }) // เส้นเซ็นชื่อเปล่าไม่ต้องอยู่ในรูป
  }

  const canvas = document.createElement('canvas')
  canvas.width = W * 2
  canvas.height = (y + PAD) * 2
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, W, y + PAD)
  for (const op of ops) op(c)
  return new Promise((ok, no) => canvas.toBlob((x) => (x ? ok(x) : no(new Error('toBlob'))), 'image/png'))
}

for (const btn of $$('[data-send-doc]')) {
  const label = btn.textContent
  const say = (s) => {
    btn.textContent = s
    setTimeout(() => (btn.textContent = label), 4000)
  }
  btn.addEventListener('click', async () => {
    try {
      const picture = await drawDoc(document.getElementById(btn.dataset.sendDoc))
      const file = new File([picture], `${btn.dataset.name}.png`, { type: 'image/png' })
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] })
      else {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(file)
        link.download = file.name
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 60000)
        say('บันทึกรูปแล้ว แนบส่งได้เลย')
      }
      btn.dispatchEvent(new CustomEvent('shared', { bubbles: true }))
    } catch (e) {
      if (e.name !== 'AbortError') say('ส่งเป็นรูปไม่ได้ ใช้ส่งเป็นข้อความแทน')
    }
  })
}

// ปุ่มข้อความใน app.js แจ้ง shared เหมือนกัน ถ้าบันทึกไม่ได้ป้ายแค่ยังไม่เปลี่ยน กดส่งซ้ำได้
document.addEventListener('shared', async (e) => {
  const url = e.target.dataset.sent
  if (!url) return
  // iOS 15 อ่านฟอร์มที่ไม่มีช่องเลยไม่ได้
  const body = new FormData()
  body.append('sent', '1')
  const res = await fetch(url, { method: 'POST', body }).catch(() => null)
  const badge = e.target.closest('li, .section').querySelector('.badge')
  if (!res || !res.ok || res.redirected || !badge) return
  badge.textContent = `ส่งแล้ว ${await res.text()}`
  badge.className = 'badge s-active'
})
