// ฟอร์มทำสัญญา แจ้งย้ายออก และเพิ่มห้อง ใช้ $$ จาก app.js

// ── จองกับเข้าอยู่เลยใช้ฟอร์มเดียวกัน ตอนจองพับส่วนที่ใส่วันเข้าอยู่ได้ ──
for (const form of $$('form[data-lease]')) {
  const { start_date: start, end_date: end } = form.elements
  const { today } = start.dataset
  form.addEventListener('change', (e) => {
    if (e.target.name !== 'mode') return
    const booking = e.target.value === 'reserved'
    document.querySelector('h1').textContent = booking ? form.dataset.booking : form.dataset.lease
    for (const el of $$('[data-later]', form)) {
      el.open = !booking
      el.querySelector('summary').hidden = !booking
    }
    // วันนี้ที่เติมไว้ให้ไม่ใช่วันที่คนจองจะเข้าอยู่ ต้องเลือกเอง
    if (booking && start.value === today) {
      start.value = ''
      // ไม่มีจำนวนเดือน แปลว่าวันสิ้นสุดเป็นวันที่คนพิมพ์เอง
      if (form.elements.months.value) end.value = ''
    }
    if (!booking && !start.value) {
      start.value = today
      start.dispatchEvent(new Event('change'))
    }
  })
}

// ── บอกก่อนบันทึกว่าแจ้งย้ายกระชั้นหรือย้ายก่อนครบสัญญา (หลังบันทึก noticeNotes() ในเซิร์ฟเวอร์บอกเอง) ──
for (const note of $$('[data-notice]')) {
  const form = note.closest('form')
  const [short, early] = note.querySelectorAll('li')
  const show = () => {
    const [from, to] = [form.elements.notice_date.value, form.elements.planned_move_out.value]
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5)
    short.hidden = !(days >= 0 && days < Number(note.dataset.notice))
    short.querySelector('span').textContent = days > 0 ? `แจ้งล่วงหน้า ${days} วัน` : 'ไม่ได้แจ้งล่วงหน้า'
    early.hidden = !(to && note.dataset.end && to < note.dataset.end)
    note.hidden = short.hidden && early.hidden
  }
  form.addEventListener('input', show)
  show()
}

// ── ชั้นตามเลขห้อง จนกว่าจะมีคนแก้เอง (floorOf ใน src/routes/rooms.tsx) ──
for (const floor of $$('[data-floor]')) {
  const { first } = floor.form.elements
  const guess = () => /(\d+)\d\d$/.exec(first.value)?.[1] ?? '1'
  let own = floor.value !== '' && floor.value !== guess()
  const follow = () => {
    if (!own) floor.value = Number(guess())
  }
  floor.addEventListener('input', () => (own = floor.value !== ''))
  first.addEventListener('input', follow)
  follow()
}
