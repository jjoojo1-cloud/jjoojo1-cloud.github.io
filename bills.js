/* หน้าจดมิเตอร์ ออกบิล และรับเงิน ใช้ $$ shrink shown และ branch จาก app.js */

// ── จดมิเตอร์: บันทึกทีละช่องทันทีที่กรอกเสร็จ ──
const board = document.querySelector('[data-meters]')
if (board) {
  const rooms = $$('.meters>li', board)
  const count = () => {
    const ok = (cell) => {
      const done = !cell.querySelector('[data-left]') && cell.querySelector('.result').dataset.done
      return done === 'number' || (done === 'photo' && board.dataset.meters === 'photo')
    }
    const n = rooms.filter((r) => {
      const done = $$('.cell', r).every(ok)
      r.classList.toggle('done', done)
      return done
    }).length
    board.querySelector('[data-count]').textContent = n
    board.querySelector('progress').value = n
    // บรรทัดสีแดงอาจเลื่อนพ้นจอไปแล้ว แถบบนที่เห็นตลอดจึงบอกจำนวนด้วย
    const [left, busy] = ['[data-left]', '[data-busy]'].map((s) => $$('.cell', board).filter((c) => c.querySelector(s)).length)
    note.textContent = [left && `ยังไม่ได้บันทึก ${left} ช่อง`, busy > 1 && `กำลังบันทึก ${busy} ช่อง`].filter(Boolean).join(' ') || usual
    note.className = left ? 'error' : 'hint'
  }
  const note = board.querySelector('.progress .hint')
  const usual = note.textContent

  /** การส่งครั้งล่าสุดของแต่ละช่อง คำตอบของครั้งก่อนหน้าไม่แสดงทับ */
  const turns = new Map()
  /** ช่องที่ส่งไม่ถึง: เน็ตกลับมาแล้วส่งใหม่พร้อมกันทุกช่อง ไม่ต้องกดทีละช่อง */
  const failed = new Map()
  const again = () => [...failed.values()].forEach((x) => save(x.cell, x.name, x.value, { ...x, auto: true }))
  addEventListener('online', again)
  /** ต้องทำอย่างอื่นก่อน ลองใหม่กี่ครั้งก็ไม่ได้ จึงบอกเหตุผลพร้อมลิงก์ */
  const FIRST = {
    '/login': ['ต้องเข้าสู่ระบบใหม่', 'เข้าสู่ระบบ'],
    '/settings/password': ['ต้องตั้งรหัสผ่านของคุณเองก่อน', 'ตั้งรหัสผ่าน'],
    '/_key': ['กุญแจ GitHub ในเครื่องนี้ใช้ไม่ได้แล้ว', 'ใส่กุญแจใหม่'],
  }
  // รุ่น Codespaces มีเลขอยู่ในหน้านี้ที่เดียว ลิงก์จึงเปิดหน้าต่างใหม่
  const kept = navigator.serviceWorker && navigator.serviceWorker.controller
  const showLeft = ({ cell, value, to }) => {
    const [why, link] = FIRST[to] || ['ยังไม่ได้บันทึก']
    const note = kept ? `${typeof value === 'string' ? 'เลขที่กรอก' : 'รูป'}เก็บไว้แล้ว` : 'แล้วกลับมากดลองใหม่'
    cell.querySelector('.result').innerHTML = `<span class="error" data-left>${why}${link ? ` ${note}` : ''}</span> ${link ? `<a href="${to}"${kept ? '' : ' target="_blank"'}>${link}</a> ` : ''}<button type="button" class="link">ลองใหม่</button>`
    cell.querySelector('.result button').addEventListener('click', again)
  }
  /** auto คือส่งซ้ำให้เอง สำเร็จแล้วไม่ชวนช่องอื่นอีก ช่องที่ส่งไม่ได้จริงๆ จะได้ไม่วนไม่จบ sure คือตอบแล้วว่าใช้เลขไหน */
  const save = async (cell, name, value, { auto, sure } = {}) => {
    const box = `${cell.dataset.contract} ${cell.dataset.kind} ${name}`
    const turn = {}
    turns.set(box, turn)
    failed.delete(box)
    const body = new FormData()
    body.append('contract', cell.dataset.contract)
    body.append('kind', cell.dataset.kind)
    body.append('_branch', branch)
    body.append(name, value)
    if (sure) body.append('sure', sure)
    cell.querySelector('.result').innerHTML = '<span class="hint" data-busy>กำลังบันทึก</span>'
    count()
    let to
    try {
      let res
      let still = ''
      do {
        res = await fetch(`/bills/meters?period=${board.dataset.period}`, { method: 'POST', body, keepalive: typeof value === 'string', headers: { 'x-still': still } })
        // นานเกินที่เบราว์เซอร์รอได้ web/sw.js ตอบก่อนแต่ยังส่งอยู่ ถามซ้ำด้วยรหัสเดิมจนได้ผล บรรทัดนี้จึงตรงกับที่บันทึกจริง
        still = res.headers.get('x-still')
      } while (still && turns.get(box) === turn)
      if (turns.get(box) !== turn) return shown(res.headers.get('x-result'))
      to = res.redirected ? new URL(res.url).pathname : res.headers.get('x-go')
      // 409 คือถามในช่องนั้นว่าใช้เลขไหน
      if ((!res.ok && res.status !== 409) || to) throw new Error(res.status)
      cell.querySelector('.result').outerHTML = await res.text()
      const before = name === 'prev' && cell.querySelector('summary b')
      if (before) before.textContent = cell.querySelector('.result').dataset.prev
      shown(res.headers.get('x-result'))
      if (!auto) again()
      // ช่องหนึ่งมีทั้งเลขและรูป อีกอย่างอาจยังไม่ได้บันทึก
      const [other] = [...failed.values()].filter((x) => x.cell === cell)
      if (other) showLeft(other)
    } catch {
      if (turns.get(box) !== turn) return
      failed.set(box, { cell, name, value, sure, to })
      showLeft(failed.get(box))
    }
    count()
  }

  board.addEventListener('change', async (e) => {
    const cell = e.target.closest('.cell')
    if (!cell) return
    if (e.target.type !== 'file') return save(cell, e.target.name, e.target.value)
    const [file] = e.target.files
    if (!file) return
    const small = await shrink(file)
    e.target.value = ''
    save(cell, 'photo', small)
  })
  // เลือกว่าใช้เลขที่กรอกหรือเลขที่อีกคนจดไว้
  board.addEventListener('click', (e) => {
    const { use, sure } = e.target.dataset
    if (use === undefined) return
    const cell = e.target.closest('.cell')
    cell.querySelector('[name=value]').value = use
    save(cell, 'value', use, { sure })
  })
  // กด "ถัดไป" บนแป้นพิมพ์แล้วไปช่องต่อไป
  board.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('.cell input')) return
    e.preventDefault()
    // ช่อง "ครั้งก่อน" อยู่ใน details ที่ปิดไว้ Chrome รุ่นใหม่ยังให้ขนาดของช่องที่ซ่อนอยู่ จึงดูจากขนาดไม่ได้
    const all = $$('.cell input:not([type=file])', board).filter((i) => i === e.target || !i.closest('details:not([open])'))
    const next = all[all.indexOf(e.target) + 1]
    next ? next.focus() : e.target.blur()
  })
  // พิมพ์เลขแล้วสลับไปแอพอื่นหรือปิดจอเลย เลขต้องไม่หาย
  addEventListener('visibilitychange', () => {
    if (document.hidden && board.contains(document.activeElement)) document.activeElement.blur()
  })
  count()
}

// ── ออกบิล: ยอดบนปุ่มตามห้องที่เลือก ──
const issue = document.querySelector('form[data-issue]')
if (issue) {
  const button = issue.querySelector('[data-submit]')
  const update = () => {
    const chosen = $$('[name=contract]:checked', issue)
    const total = chosen.reduce((s, x) => s + Number(x.dataset.total), 0) / 100
    button.textContent = `ออกบิล ${chosen.length} ห้อง รวม ${total.toLocaleString('en-US', { minimumFractionDigits: total % 1 ? 2 : 0 })} บาท`
    button.disabled = !chosen.length
    const odd = chosen.map((x) => x.dataset.odd).filter(Boolean)
    button.dataset.confirm = `ออกบิลห้องที่เลือก?${odd.length ? ` ${odd.join(', ')} มากผิดปกติ ตรวจเลขแล้วใช่ไหม` : ''}`
  }
  issue.addEventListener('change', update)
  addEventListener('pageshow', update)
}

// ── รับเงิน: เปลี่ยนวันที่จ่ายแล้วยอดที่เติมไว้ให้เปลี่ยนตามค่าปรับ ถ้ายังไม่ได้แก้ยอดเอง ──
for (const form of $$('form[data-due]')) {
  const amount = form.elements.amount
  const paid = form.elements.paid_on
  const hint = paid.closest('.field').querySelector('.hint')
  // หน้าที่เปิดใหม่หลังบันทึกไม่ผ่านไม่มี data-filled ยอดในช่องเป็นยอดที่คนพิมพ์ จึงห้ามเปลี่ยนให้
  let filled = form.dataset.filled
  const about = hint && hint.textContent
  paid.addEventListener('change', async () => {
    const on = paid.value
    const res = await fetch(`${form.dataset.due}?on=${on}`).catch(() => null)
    // พิมพ์วันที่ทีละตัวบนคอมถามหลายครั้ง ใช้คำตอบของวันที่ในช่องตอนนี้เท่านั้น
    if (!res || paid.value !== on) return
    if (!res.ok) return void (hint && (hint.textContent = about))
    const due = await res.json()
    if (hint) hint.textContent = due.note
    if (amount.value === filled && Number(due.amount) > 0) filled = amount.value = due.amount
  })
}
