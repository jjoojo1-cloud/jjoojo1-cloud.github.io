/* ฟังก์ชันฝั่งเบราว์เซอร์ทั้งหมดของแอพ ไม่มีขั้นตอน build */
const $$ = (s, root = document) => [...root.querySelectorAll(s)]

// ── รหัสผ่าน: ส่งเฉพาะกุญแจที่ยืดแล้ว ไม่ส่งรหัสผ่านจริง (ดู src/lib/auth.ts) ──
async function deriveKey(username, password) {
  const enc = new TextEncoder()
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  const salt = enc.encode('dorm-app:v1:' + username.trim().toLowerCase())
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, 256)
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function showError(form, text) {
  let box = form.querySelector('.client-error')
  if (!box) {
    box = document.createElement('p')
    box.className = 'client-error error'
    box.setAttribute('role', 'alert')
    form.append(box)
  }
  box.textContent = text
}

// ── รหัสผ่านชั่วคราวที่แอพตั้งให้ ใช้ล็อกกุญแจในลิงก์ด้วย จึงต้องเดาไม่ได้ (web/invite.js) ──
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'
for (const input of $$('input[data-temp]')) input.value = [...crypto.getRandomValues(new Uint32Array(12))].map((n) => LETTERS[n % LETTERS.length]).join('')
for (const el of $$('[data-temp-for]')) {
  const made = JSON.parse(sessionStorage.getItem('temp') ?? '{}')
  if (made.username === el.dataset.tempFor) el.textContent = `รหัสผ่านชั่วคราว: ${made.password}`
}

for (const form of $$('form[data-auth]')) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const username = form.dataset.username || form.elements.username.value
    const inputs = $$('input[data-key]', form)
    const fresh = inputs.find((i) => i.hasAttribute('data-new'))
    if (fresh && fresh.value.length < 8) return showError(form, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร')
    const repeat = form.querySelector('input[data-repeat]')
    if (repeat && repeat.value !== fresh.value) return showError(form, 'รหัสผ่านสองช่องไม่ตรงกัน')
    const button = form.querySelector('button:not([type=button])')
    button.disabled = true
    try {
      for (const input of inputs) form.elements[input.dataset.key].value = await deriveKey(username, input.value)
      // หน้าถัดไปแสดงให้เจ้าของบอกผู้ดูแลได้ หายเมื่อปิดหน้าต่าง
      if (fresh?.hasAttribute('data-temp')) sessionStorage.setItem('temp', JSON.stringify({ username: username.trim().toLowerCase(), password: fresh.value }))
      form.submit()
    } catch {
      button.disabled = false
      showError(form, 'เบราว์เซอร์นี้ใช้งานไม่ได้ ลองอัปเดตหรือเปิดด้วย Chrome หรือ Safari')
    }
  })
}

// ── ย่อรูปก่อนอัปโหลด ให้เร็วบนเน็ตมือถือและประหยัดพื้นที่ ──
async function shrink(file) {
  if (!file.type.startsWith('image/')) return file
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height))
    if (scale === 1 && file.size < 500000) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82))
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}

const shrinking = new WeakMap()
for (const input of $$('input[data-shrink]')) {
  input.addEventListener('change', () => {
    const work = (async () => {
      const dt = new DataTransfer()
      for (const f of input.files) dt.items.add(await shrink(f))
      input.files = dt.files
    })()
    shrinking.set(input, work)
  })
}

// ── ส่งฟอร์ม: ถามยืนยัน รอย่อรูป กันกดซ้ำ ──
for (const form of $$('form:not([data-auth])')) {
  form.addEventListener('submit', async (e) => {
    const button = e.submitter
    const question = button?.dataset.confirm || form.dataset.confirm
    if (question && !confirm(question)) return e.preventDefault()
    const pending = $$('input[data-shrink]', form).map((i) => shrinking.get(i)).filter(Boolean)
    if (pending.length && !form.dataset.ready) {
      e.preventDefault()
      await Promise.all(pending)
      // รอให้เหตุการณ์ submit เดิมจบก่อน ไม่งั้นเบราว์เซอร์เมิน requestSubmit()
      await new Promise((r) => setTimeout(r))
      form.dataset.ready = '1'
      if (button?.dataset.confirm) delete button.dataset.confirm
      delete form.dataset.confirm
      form.requestSubmit(button)
      return
    }
    setTimeout(() => $$('button', form).forEach((b) => (b.disabled = true)))
    if (form.method === 'post') waiting = setTimeout(() => form.append(Object.assign(document.createElement('p'), { className: 'hint', role: 'status', textContent: 'กำลังบันทึก รอสักครู่ อย่าเพิ่งเปิดหน้าอื่น' })), 1000)
  })
}
let waiting
addEventListener('pageshow', (e) => {
  clearTimeout(waiting)
  $$('button[disabled]').forEach((b) => (b.disabled = false))
  // หน้าที่เบราว์เซอร์จำไว้ยังแสดงข้อมูลหอหลังออกจากระบบหรือลบข้อมูลออกจากเครื่องแล้ว
  if (!e.persisted) return
  if ($$('form[action="/_forget"]').length) return location.reload()
  if (document.body.classList.contains('app')) fetch('/github-save').then((r) => (r.redirected || r.status === 401) && location.reload(), () => {})
})
// แอพเปิดสำเร็จแล้ว เริ่มนับใหม่ (web/boot.js)
sessionStorage.setItem('boot', '0')
if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {})
// ฟอร์มที่ไม่ผ่านอาจอยู่ล่างจอ เลื่อนไปให้เห็นว่ายังไม่ได้บันทึก
document.querySelector('form .msg.bad')?.scrollIntoView({ block: 'center' })

for (const el of $$('[data-autosubmit]')) el.addEventListener('change', () => el.form.requestSubmit())
for (const el of $$('[data-print]')) el.addEventListener('click', () => print())

// ── แสดงช่องตามตัวเลือก: data-when="ชื่อช่อง=ค่า" ──
function toggles() {
  for (const el of $$('[data-when]')) {
    const [name, want] = el.dataset.when.split('=')
    const form = el.closest('form')
    const value = new FormData(form).get(name) ?? ''
    const on = want.split('|').includes(String(value))
    el.hidden = !on
    $$('input,select,textarea', el).forEach((i) => (i.disabled = !on))
  }
}
document.addEventListener('change', toggles)
toggles()

// ── วันสิ้นสุดสัญญาตามจำนวนเดือน ──
const months = document.querySelector('[data-months]')
if (months) {
  const start = months.form.elements.start_date
  const end = months.form.elements.end_date
  const update = () => {
    const n = Number(months.value)
    if (!n || !start.value) return
    const [y, m, d] = start.value.split('-').map(Number)
    const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
    const date = new Date(Date.UTC(y, m - 1 + n, Math.min(d, last)) - 86400000)
    end.value = date.toISOString().slice(0, 10)
  }
  months.addEventListener('change', update)
  start.addEventListener('change', update)
  end.addEventListener('change', () => (months.value = ''))
}

// ── เพิ่มแถวจากแม่แบบ ──
for (const btn of $$('[data-add-row]')) {
  btn.addEventListener('click', () => {
    const tpl = document.getElementById(btn.dataset.addRow)
    tpl.before(tpl.content.cloneNode(true))
    tpl.previousElementSibling.querySelector('input').focus()
  })
}

// ── ยอดย้ายออกแบบสด (เซิร์ฟเวอร์คำนวณซ้ำเสมอเมื่อบันทึก) ──
const settle = document.querySelector('form[data-settle]')
if (settle) {
  const num = (v) => Number(String(v ?? '').replace(/,/g, '')) || 0
  const fmt = (n) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
  const out = (k, v) => $$(`[data-out="${k}"]`).forEach((el) => (el.textContent = v))
  const utility = (k) => {
    const f = settle.elements
    const [prev, now, rate] = [f[k + '_prev'].value, f[k + '_reading'].value, f[k + '_rate'].value]
    if (prev === '' || now === '' || rate === '') {
      out(k + '-units', '')
      return 0
    }
    const units = Math.round((num(now) - num(prev)) * 100) / 100
    const plain = Math.round(units * num(rate) * 100) / 100
    const min = num(settle.dataset[k + 'Min'])
    out(k + '-units', units < 0 ? 'เลขน้อยกว่าครั้งก่อน' : `${fmt(units)} หน่วย × ${rate} บาท${units > 0 && min > plain ? ' คิดขั้นต่ำ' : ''}`)
    return units > 0 ? Math.max(plain, min) : 0
  }
  const update = () => {
    const e = utility('electric')
    const w = utility('water')
    const damage = $$('[data-cost]', settle).reduce((s, i) => s + (i.disabled ? 0 : num(i.value)), 0)
    const total = e + w + damage + num(settle.dataset.bills)
    const net = num(settle.dataset.held) - total
    out('electric', fmt(e))
    out('water', fmt(w))
    out('damage', fmt(damage))
    out('total', fmt(total))
    out('net', fmt(Math.abs(net)))
    out('net-label', net >= 0 ? 'คืนผู้เช่า' : 'ผู้เช่าต้องจ่ายเพิ่ม')
  }
  settle.addEventListener('input', update)
  settle.addEventListener('change', update)
  update()
}

// ── เลือกรูปได้หลายรอบ: กล้องบน iPhone ส่งมาครั้งละรูปและทับรูปก่อนหน้า จึงเก็บเองแล้วใส่ให้ตอนส่งฟอร์ม ──
for (const box of 'FormDataEvent' in window ? $$('[data-photos]') : []) {
  const max = Number(box.dataset.photos)
  const inputs = $$('input', box)
  const { form, name } = inputs[0]
  const list = box.querySelector('ul')
  const note = box.querySelector('[role=status]')
  const kept = []
  const render = () => {
    list.replaceChildren(...kept.map((file) => {
      const li = document.createElement('li')
      const view = document.createElement(file.type.startsWith('image/') ? 'img' : 'span')
      if (view.tagName === 'IMG') {
        view.src = URL.createObjectURL(file)
        view.alt = file.name
        view.onload = () => URL.revokeObjectURL(view.src)
      } else {
        view.className = 'pdf'
        view.textContent = 'PDF'
      }
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'link danger'
      remove.textContent = 'เอาออก'
      remove.addEventListener('click', () => {
        kept.splice(kept.indexOf(file), 1)
        render()
      })
      li.append(view, remove)
      return li
    }))
    list.hidden = !kept.length
    box.querySelector('.pickers').hidden = kept.length >= max
    note.textContent = kept.length ? `เลือกแล้ว ${kept.length} จาก ${max} ไฟล์` : `ไม่เกิน ${max} ไฟล์`
    note.className = 'hint'
  }
  for (const input of inputs) {
    input.dataset.shrink = '' // ให้ตัวส่งฟอร์มด้านบนรอย่อรูปเสร็จก่อน
    input.addEventListener('change', () => {
      const picked = [...input.files]
      input.value = ''
      delete form.dataset.ready
      const before = shrinking.get(input)
      shrinking.set(input, (async () => {
        await before
        kept.push(...(await Promise.all(picked.map(shrink))).slice(0, max - kept.length))
        render()
      })())
    })
  }
  form.addEventListener('submit', () => {
    if (kept.length) note.textContent = 'กำลังส่ง รอสักครู่'
  })
  addEventListener('pageshow', (e) => e.persisted && render())
  form.addEventListener('formdata', (e) => {
    e.formData.delete(name)
    if (!inputs[0].disabled) for (const file of kept) e.formData.append(name, file, file.name)
  })
}

// ── ส่งงานให้ช่างผ่านเมนูแชร์ของมือถือ แยกข้อความกับรูปเพราะบางแอพรับพร้อมกันแล้วทิ้งข้อความ ──
for (const btn of $$('[data-share]')) {
  btn.addEventListener('click', async () => {
    const text = btn.dataset.share
    if (navigator.share && matchMedia('(pointer:coarse)').matches) {
      try {
        return await navigator.share({ text })
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    const label = btn.textContent
    await navigator.clipboard.writeText(text)
    btn.textContent = 'คัดลอกแล้ว วางส่งต่อได้เลย'
    setTimeout(() => (btn.textContent = label), 4000)
  })
}
for (const btn of navigator.canShare ? $$('[data-share-photos]') : []) {
  // โหลดรูปไว้ก่อน เพราะเบราว์เซอร์ยอมให้แชร์เฉพาะช่วงสั้นๆ หลังแตะปุ่ม
  Promise.all(btn.dataset.sharePhotos.split(' ').map(async (url, i) => {
    const blob = await (await fetch(url)).blob()
    return new File([blob], `photo-${i + 1}.${blob.type.split('/')[1]}`, { type: blob.type })
  })).then((files) => {
    if (!navigator.canShare({ files })) return
    btn.hidden = false
    btn.addEventListener('click', () => navigator.share({ files }).catch(() => {}))
  }).catch(() => {})
}

// ── สถานะการบันทึกลง GitHub (มีเฉพาะตอนเปิดจาก Codespaces) ──
const saveNote = document.querySelector('[data-github-save]')
if (saveNote) {
  let since
  const check = async () => {
    const s = await fetch('/github-save').then((r) => r.json()).catch(() => ({ state: 'failed' }))
    since ??= s.now
    const saved = s.state === 'saved' && s.at >= since
    const bad = { failed: 'ยังบันทึกลง GitHub ไม่ได้ อย่าเพิ่งปิด Codespace แอพจะลองใหม่เอง', conflict: 'หยุดบันทึกแล้ว เพราะอีกเครื่องบันทึกข้อมูลใหม่กว่าไปก่อน ปิด Codespace นี้แล้วเปิดใหม่ก่อนกรอกต่อ สิ่งที่กรอกในเครื่องนี้หลังจากนั้นจะเก็บแยกไว้ ไม่อยู่ในแอพ' }[s.state]
    saveNote.textContent = bad ?? (saved ? `บันทึกลง GitHub แล้ว ${new Date(s.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : 'กำลังบันทึกลง GitHub...')
    if (s.copy) saveNote.textContent += ` · ข้อมูลที่เคยกรอกในเครื่องนี้บางส่วนไม่ได้อยู่ในแอพ เพราะอีกเครื่องบันทึกไปก่อน เก็บแยกไว้ใน GitHub ที่สาขา ${s.copy} ให้ Claude ช่วยรวมได้`
    saveNote.classList.toggle('error', !!(bad || s.copy))
    // หยุดถามเมื่อบันทึกครบแล้ว เพื่อให้ Codespace หลับเองเมื่อไม่มีใครใช้
    if (!saved && s.state !== 'conflict') setTimeout(check, document.hidden ? 60000 : 4000)
  }
  check()
}

// ── ติดตั้งเป็นแอปในเครื่อง: Chrome มีปุ่มให้กด, iPhone ต้องกดเองจากเมนูแชร์, เบราว์เซอร์ใน LINE ติดตั้งไม่ได้ ──
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone
if (!installed && !location.pathname.startsWith('/t/') && !localStorage.getItem('install-later')) {
  const offer = (text, label, run) => {
    document.querySelector('.install')?.remove()
    const bar = document.createElement('div')
    bar.className = 'install'
    const icon = Object.assign(document.createElement('img'), { src: '/icon-192.png', alt: '', width: 44, height: 44 })
    const words = Object.assign(document.createElement('p'), { textContent: text })
    const later = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: 'ไว้ทีหลัง' })
    later.addEventListener('click', () => {
      localStorage.setItem('install-later', '1')
      bar.remove()
    })
    bar.append(icon, words)
    if (label) {
      const yes = Object.assign(document.createElement('button'), { type: 'button', className: 'btn primary', textContent: label })
      yes.addEventListener('click', () => run(bar))
      bar.append(yes)
    }
    bar.append(later)
    document.getElementById('main').prepend(bar)
  }
  const iphone = /iPhone|iPad/.test(navigator.userAgent)
  if (/\bLine\//.test(navigator.userAgent)) {
    offer(`เปิดใน ${iphone ? 'Safari' : 'Chrome'} เพื่อติดตั้งแอพไว้ในเครื่องนี้`, 'เปิด', () => {
      const url = new URL(location.href)
      url.searchParams.set('openExternalBrowser', '1')
      location.href = url
    })
  } else if (iphone) offer('ติดตั้งแอพไว้ในเครื่องนี้: กดปุ่มแชร์ของเบราว์เซอร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”')
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer('ติดตั้งแอพไว้ในเครื่องนี้ แล้วเปิดจากไอคอนได้เลย', 'ติดตั้ง', async (bar) => {
      bar.remove()
      await e.prompt()
    })
  })
}
