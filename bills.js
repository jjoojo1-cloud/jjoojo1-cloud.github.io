/* หน้าจดมิเตอร์และหน้าออกบิล ใช้ $$ และ shrink จาก app.js */

// ── จดมิเตอร์: บันทึกทีละช่องทันทีที่กรอกเสร็จ ──
const board = document.querySelector('[data-meters]')
if (board) {
  const rooms = $$('.meters>li', board)
  const count = () => {
    const ok = (cell) => {
      const done = cell.querySelector('.result').dataset.done
      return done === 'number' || (done === 'photo' && board.dataset.meters === 'photo')
    }
    const n = rooms.filter((r) => {
      const done = $$('.cell', r).every(ok)
      r.classList.toggle('done', done)
      return done
    }).length
    board.querySelector('[data-count]').textContent = n
    board.querySelector('progress').value = n
  }

  const save = async (cell, name, value) => {
    const say = (html) => (cell.querySelector('.result').innerHTML = html)
    const body = new FormData()
    body.append('contract', cell.dataset.contract)
    body.append('kind', cell.dataset.kind)
    body.append(name, value)
    say('<span class="hint">กำลังบันทึก</span>')
    try {
      const res = await fetch(location.href, { method: 'POST', body, keepalive: typeof value === 'string' })
      if (!res.ok || res.redirected) throw new Error(res.status)
      cell.querySelector('.result').outerHTML = await res.text()
      count()
    } catch {
      say('<span class="error">ยังไม่ได้บันทึก</span> <button type="button" class="link">ลองใหม่</button>')
      cell.querySelector('.result button').addEventListener('click', () => save(cell, name, value))
    }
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
  // กด "ถัดไป" บนแป้นพิมพ์แล้วไปช่องต่อไป
  board.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('.cell input')) return
    e.preventDefault()
    const all = $$('.cell input:not([type=file])', board)
    const next = all[all.indexOf(e.target) + 1]
    next ? next.focus() : e.target.blur()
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
  }
  issue.addEventListener('change', update)
  addEventListener('pageshow', update)
}
