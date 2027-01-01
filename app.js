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
const tempInputs = $$('input[data-temp]')
for (const input of tempInputs) input.value = [...crypto.getRandomValues(new Uint32Array(12))].map((n) => LETTERS[n % LETTERS.length]).join('')
// จำทุกรหัสที่ตั้งไว้เฉพาะหน้าต่างนี้ หลายรหัสของคนเดียวกันอาจรอบันทึกอยู่ จึงต้องลองเปิดลิงก์ดูว่ารหัสไหนเป็นของลิงก์นี้
// key คือรหัสที่ยืดแล้ว
const readTemps = () => [JSON.parse(sessionStorage.getItem('temp') ?? '[]')].flat().filter((x) => x.key)
const keepTemps = (x) => sessionStorage.setItem('temp', JSON.stringify(x))
/** เปิดลิงก์แบบเดียวกับ openInvite() ใน web/invite.js */
async function opens(share, key) {
  try {
    const all = Uint8Array.from(atob(/#i=([\w-]+)/.exec(share)[1].replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const lock = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dorm-app:invite:${key}`)), 'AES-GCM', false, ['decrypt'])
    return !!(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, lock, all.subarray(12)))
  } catch {
    return false
  }
}
async function showTemps() {
  const temps = readTemps()
  const used = []
  for (const el of $$('[data-temp-for]')) {
    // ส่งลิงก์ที่ไม่มีใครรู้รหัสไปก็เปิดไม่ได้ จึงแสดงคู่กันหรือซ่อนคู่กัน
    const pair = [el.previousElementSibling, el.nextElementSibling]
    for (const x of pair) x.hidden = true
    let mine
    for (const t of temps.filter((x) => x.username === el.dataset.tempFor)) if (await opens(pair[0].dataset.share, t.key)) mine = t
    for (const x of pair) x.hidden = !mine
    el.textContent = mine ? `รหัสผ่านชั่วคราว: ${mine.password}` : 'ซ่อนลิงก์และรหัสผ่านชั่วคราวแล้ว ถ้ายังไม่ได้ส่งลิงก์หรือไม่ได้จดรหัสไว้ ให้กด “จัดการบัญชีนี้” แล้วกด “ตั้งรหัสใหม่”'
    if (mine) used.push(mine.key)
  }
  // เปิดลิงก์ไหนไม่ได้และไม่มีอะไรรอบันทึก แปลว่าแอพไม่รับ คนทิ้งไปแล้ว หรือเจ้าตัวเปลี่ยนรหัสเองแล้ว จึงไม่ต้องจำต่อ
  if (!$$('main a[href="/_unsaved"]').length) keepTemps(readTemps().filter((x) => used.includes(x.key) || !temps.some((t) => t.key === x.key)))
}
if (tempInputs.length) showTemps()
if ($$('form[action="/login"], [data-key-form]').length) sessionStorage.removeItem('temp')

/** ส่งทุกช่องยกเว้นรหัสผ่าน เซิร์ฟเวอร์จึงยังไม่บันทึกอะไร แค่บอกว่าช่องไหนผิด ถามไม่ได้ก็ส่งฟอร์มตามปกติ */
async function wrongFields(form) {
  const body = new FormData(form)
  body.delete('key')
  const html = await (await fetch(form.action, { method: 'POST', body })).text()
  return $$('.has-error .error', new DOMParser().parseFromString(html, 'text/html')).map((x) => x.textContent).join(' ')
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
      const wrong = 'check' in form.dataset && (await wrongFields(form).catch(() => ''))
      if (wrong) {
        button.disabled = false
        return showError(form, wrong)
      }
      for (const input of inputs) form.elements[input.dataset.key].value = await deriveKey(username, input.value)
      // หน้าถัดไปแสดงให้เจ้าของบอกผู้ดูแลได้ หายเมื่อปิดหน้าต่าง
      if (fresh?.hasAttribute('data-temp')) keepTemps([...readTemps(), { username: username.trim().toLowerCase(), password: fresh.value, key: form.elements[fresh.dataset.key].value }])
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

// ── ฟอร์มบอกว่าหน้านี้เปิดจากสาขาไหน (requireStaff ใน src/lib/auth.ts) เปิดสองสาขาคนละหน้าต่างแล้วรายการจะได้ไม่ลงผิดสาขา ──
const { branch } = document.body.dataset
if (branch) {
  document.addEventListener('submit', ({ target }) => {
    if (target.getAttribute('method') === 'post' && !target.elements._branch) target.append(Object.assign(document.createElement('input'), { type: 'hidden', name: '_branch', value: branch }))
  }, true)
}

// ── ส่งฟอร์ม: ถามยืนยัน รอย่อรูป กันกดซ้ำ ──
/** ส่งฟอร์มแทนคน iPhone ที่เก่ากว่า iOS 16 ไม่มี requestSubmit จึงกดปุ่มให้แทน */
function submitForm(form, button) {
  if (form.requestSubmit) form.requestSubmit(button)
  else (button ?? form.appendChild(Object.assign(document.createElement('button'), { hidden: true }))).click()
}
for (const form of $$('form:not([data-auth])')) {
  form.addEventListener('submit', async (e) => {
    const button = e.submitter
    const question = button?.dataset.confirm || form.dataset.confirm
    if (question && !confirm(question)) return e.preventDefault()
    const pending = $$('input[data-shrink]', form).map((i) => shrinking.get(i)).filter(Boolean)
    if (pending.length && !form.dataset.ready) {
      e.preventDefault()
      await Promise.all(pending)
      // รอให้เหตุการณ์ submit เดิมจบก่อน ไม่งั้นเบราว์เซอร์เมินการส่งครั้งที่สอง
      await new Promise((r) => setTimeout(r))
      form.dataset.ready = '1'
      if (button?.dataset.confirm) delete button.dataset.confirm
      delete form.dataset.confirm
      submitForm(form, button)
      return
    }
    // หน้ารายการที่ยังไม่ได้บันทึก (web/pages.js) กดลองแล้วปุ่มทิ้งต้องกดไม่ได้ระหว่างนั้น
    const together = form.getAttribute('action') === '/_unsaved' ? document : form
    setTimeout(() => $$('button', together).forEach((b) => (b.disabled = true)))
    // บางฟอร์มมีช่องชื่อ method (วิธีจ่าย) form.method จึงไม่ใช่วิธีส่ง
    if (form.getAttribute('method') === 'post') waiting = setTimeout(() => form.append(Object.assign(document.createElement('p'), { className: 'hint', role: 'status', textContent: 'กำลังบันทึก รอสักครู่ อย่าเพิ่งเปิดหน้าอื่น' })), 1000)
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
// ── ผลของการบันทึกแสดงให้คนเห็นแล้วจริง web/sw.js จึงเลิกเก็บรายการนั้นไว้ในเครื่อง ids มีเฉพาะแอพที่เปิดจากลิงก์ ──
function shown(ids) {
  if (!ids) return
  // เปิดอยู่หลังแอพอื่น คนยังไม่เห็น และมือถืออาจปิดหน้านี้ทิ้งก่อนกลับมา
  if (document.hidden) return document.addEventListener('visibilitychange', () => shown(ids), { once: true })
  fetch('/_shown', { method: 'POST', body: new URLSearchParams({ ids }), keepalive: true }).catch(() => {})
}
shown(document.querySelector('[data-shown]')?.dataset.shown)
// แอพเปิดสำเร็จแล้ว เริ่มนับใหม่ (web/boot.js)
sessionStorage.setItem('boot', '0')
if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {})
// ฟอร์มที่ไม่ผ่านอาจอยู่ล่างจอ เลื่อนไปให้เห็นว่ายังไม่ได้บันทึก
document.querySelector('form .msg.bad')?.scrollIntoView({ block: 'center' })

for (const el of $$('[data-autosubmit]')) el.addEventListener('change', () => submitForm(el.form))
for (const el of $$('[data-print]')) el.addEventListener('click', () => print())

// ── จำสิ่งที่พิมพ์ในฟอร์ม data-keep="งาน:รุ่น" ไว้ในเครื่องนี้จนกว่าจะบันทึก ──
// มือถือปิดหน้าทิ้งได้ทุกเมื่อ เช่นตอนเปิดกล้อง และเบราว์เซอร์เติมกลับให้แค่บางช่อง ยอดรวมจึงผิดโดยไม่มีใครเห็น
// จำเฉพาะช่องที่คนแก้ ช่องอื่นเปิดเมื่อไรได้ค่าล่าสุด จะได้ไม่เอาค่าเก่ากลับมาทับของที่อีกคนเพิ่งบันทึก
// จำรุ่นของร่าง (base) กับค่าในร่าง (was) ตอนที่พิมพ์ไว้ด้วย ถ้าอีกคนเปลี่ยนช่องที่พิมพ์ค้างไว้ บอกค่าที่บันทึกไว้ตอนนี้ (ช่อง seen_draft)
// และส่งของเดิมในช่อง draft กับ seen_draft เซิร์ฟเวอร์จึงถามก่อนบันทึก
// หน้าที่งานจบแล้วบอกด้วย data-kept="งาน" บันทึกเสร็จแล้วกลับมาที่ฟอร์มด้วย ?saved เพราะบางช่องไม่ได้อยู่ในร่าง รุ่นจึงอาจเท่าเดิม
// ที่เก็บนี้ไม่ได้ล็อก ห้ามใช้กับฟอร์มที่มีเลขบัตรหรือรหัสผ่าน
const KEEP = 'keep:'
const KEEP_MS = 2 * 86400000
/** เครื่องที่ปิดหรือไม่มีที่เก็บใช้แอพต่อได้ตามปกติ แค่ไม่จำให้ */
const storage = (use) => {
  try {
    return use(localStorage)
  } catch {
    return null
  }
}
const readKept = (item) => storage((s) => JSON.parse(s.getItem(item)))
/** when(ชื่อเต็ม) บอกว่ารายการไหนไม่ต้องจำแล้ว */
const forget = (when) => storage((s) => Object.keys(s).filter((k) => k.startsWith(KEEP) && when(k)).forEach((k) => s.removeItem(k)))
forget((item) => !(Date.now() - readKept(item)?.at < KEEP_MS))
const saved = new URLSearchParams(location.search).has('saved')
for (const el of $$(saved ? '[data-keep],[data-kept]' : '[data-kept]')) {
  const job = (el.dataset.keep ?? el.dataset.kept).split(':')[0]
  forget((item) => item.split(':')[1] === job)
  // โหลดซ้ำทีหลังต้องไม่ทิ้งสิ่งที่พิมพ์หลังจากนี้
  if (saved) history.replaceState(null, '', location.pathname)
}
// กดกลับมาหรือโหลดซ้ำหน้าที่ได้จากการส่งฟอร์ม เบราว์เซอร์ส่งฟอร์มเดิมซ้ำเอง ต้องแยกออกจากที่คนเพิ่งกดส่ง
// บางเบราว์เซอร์ไม่บอกว่าเป็นการส่งซ้ำ จึงจดไว้ตอนกดส่งด้วย แล้วหน้าถัดไปหยิบออกทันที
// ไม่ใช้ sessionStorage เพราะ Chrome คืนค่าที่ลบไปแล้วเมื่อกดย้อนกลับ
const SENT = 'keep-sent'
const sent = storage((s) => [s.getItem(SENT), s.removeItem(SENT)][0])
const again = /reload|back_forward/.test(performance.getEntriesByType('navigation')[0]?.type)
for (const form of $$('form[action="/logout"],form[action="/_forget"]')) form.addEventListener('submit', (e) => e.defaultPrevented || forget(() => true))

for (const form of $$('form[data-keep]')) {
  const [job, version] = form.dataset.keep.split(':')
  const item = KEEP + job
  const here = form.getAttribute('action')
  /** หน้าที่ส่งแล้วไม่ผ่าน แสดงค่าที่ส่งไป ซึ่งยังไม่อยู่ในร่าง */
  const failed = 'keepTyped' in form.dataset
  const justSent = !again && sent === item
  /** ช่องตามชื่อ รวมช่องที่ซ่อนอยู่ */
  const fields = () => {
    const out = {}
    for (const el of form.elements) if (el.name && !['file', 'hidden', 'password', 'submit', 'button'].includes(el.type)) (out[el.name] ??= []).push(el)
    return out
  }
  const ticks = (el) => el.type === 'checkbox' || el.type === 'radio'
  const value = (el) => (ticks(el) ? el.checked : el.value)
  const original = (el) => (ticks(el) ? el.defaultChecked : el.options ? ([...el.options].find((o) => o.defaultSelected) ?? el.options[0])?.value : el.defaultValue)
  const same = (a, b) => String(a).trim() === String(b).trim()
  const edited = () => Object.values(fields()).flat().filter((el) => !same(value(el), original(el)))
  const now = JSON.parse(form.elements.seen_draft.value)
  let [base, was] = [version, now]
  /** ช่องที่แก้ไว้ก่อนส่งไม่ผ่าน หน้าที่ไม่ผ่านมีค่านั้นเป็นค่าตั้งต้น จึงเทียบไม่เห็นว่าคนแก้ */
  let before = []
  /** ช่องในรายการเดียวกัน (.item) จำไปด้วยกัน ไม่เช่นนั้นราคาจะไปอยู่กับรายการของอีกคน */
  const typed = () => {
    const all = fields()
    const names = new Set([...before, ...edited().flatMap((el) => (el.closest('.item') ? $$('[name]', el.closest('.item')).map((x) => x.name) : el.name))])
    return names.size ? Object.fromEntries([...names].filter((name) => all[name]).map((name) => [name, all[name].map(value)])) : undefined
  }
  /** ไม่มี fields แปลว่าไม่มีอะไรค้าง ลบก่อนเขียน ถ้าที่เก็บเต็มจะได้ไม่เหลือของเก่าให้เข้าใจว่าล่าสุด */
  const put = (list) => storage((s) => [s.removeItem(item), s.setItem(item, JSON.stringify({ at: Date.now(), base, was, fields: list }))])
  const save = () => put(typed())
  form.addEventListener('input', save)
  form.addEventListener('change', save)
  form.addEventListener('submit', (e) => {
    if (e.defaultPrevented) return
    save()
    storage((s) => s.setItem(SENT, item))
  })
  const drop = (e) => {
    e.preventDefault()
    if (readKept(item)?.fields && !confirm('ทุกช่องที่กรอกไว้ในหน้านี้และยังไม่ได้บันทึกจะหายไป กลับไปใช้ที่บันทึกไว้ล่าสุด?')) return
    put()
    location.replace(here)
  }
  for (const el of $$('[data-keep-drop]', form)) el.addEventListener('click', drop)

  /** เอาที่จำไว้กลับมาใส่ แล้วบอกว่ายังไม่ได้บันทึก */
  const restore = ({ at, fields: list }) => {
    for (const btn of $$('[data-add-row]', form)) {
      const row = document.getElementById(btn.dataset.addRow)
      const have = fields()
      const more = Math.max(...$$('[name]', row.content).map(({ name }) => (list[name]?.length ?? 0) - (have[name]?.length ?? 0)))
      for (let i = 0; i < more; i++) row.before(row.content.cloneNode(true))
    }
    for (const [name, all] of Object.entries(fields())) if (list[name]) all.forEach((el, i) => (el[ticks(el) ? 'checked' : 'value'] = list[name][i] ?? ''))
    // ส่งไปแล้วและบันทึกถึงแล้วโดยคนไม่เห็นผล ที่จำไว้ตรงกับร่าง ไม่มีอะไรต้องบอก
    if (!failed && !edited().length) return
    const note = document.createElement('div')
    note.className = 'msg'
    note.setAttribute('role', 'status')
    const when = new Date(at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    note.append(`เอาสิ่งที่พิมพ์ค้างไว้เมื่อ ${when} น. กลับมาให้แล้ว ยังไม่ได้บันทึก${form.querySelector('input[type=file]') ? ' ถ้าเลือกรูปไว้ ต้องเลือกใหม่' : ''}`)
    // แถวที่ไม่มีชื่อของตัวเอง เช่นรายการหักอื่น รวมเป็นเรื่องเดียวทั้งส่วน
    const place = (el) => ((el.closest('.item') ?? el).id || el.closest('.section').id).slice(2)
    const theirs = failed || base === version ? [] : [...new Set(edited().map(place))].filter((x) => now[x] && now[x] !== was[x])
    if (theirs.length) {
      // ช่องอื่นเห็นค่าล่าสุดแล้ว พิมพ์ต่อในหน้านี้จึงไม่ต้องถาม
      was = { ...now, ...Object.fromEntries(theirs.map((x) => [x, was[x]])) }
      form.elements.draft.value = base
      form.elements.seen_draft.value = JSON.stringify(was)
      const list = document.createElement('ul')
      list.append(...theirs.map((x) => Object.assign(document.createElement('li'), { textContent: now[x] })))
      note.append(' หลังจากนั้นมีคนบันทึกร่างนี้ ช่องที่พิมพ์ค้างไว้ ตอนนี้ที่บันทึกไว้คือ', list, 'ช่องอื่นในหน้านี้เป็นค่าล่าสุดแล้ว ถ้าจะใช้ที่พิมพ์ค้างไว้ กดบันทึกแล้วแอพจะถามอีกครั้ง')
    }
    const actions = Object.assign(document.createElement('p'), { className: 'actions' })
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'ทิ้งสิ่งที่พิมพ์ค้างไว้' })
    button.addEventListener('click', drop)
    actions.append(button)
    note.append(actions)
    form.prepend(note)
  }

  // ที่จำไว้ด้วยแอพรุ่นก่อนมีรุ่นของร่างต่อท้ายชื่อ
  const kept = readKept(item) ?? readKept(`${item}:${version}`)
  // เบราว์เซอร์ส่งฟอร์มเดิมซ้ำเอง ค่าในหน้าเก่ากว่าทั้งที่จำไว้และในร่าง เปิดร่างใหม่แล้วใส่ที่จำไว้แทน
  if (failed && kept && !justSent && location.pathname === here) location.replace(here)
  else {
    if (kept?.fields) {
      [base, was] = [kept.base ?? version, kept.was ?? {}]
      if (failed) before = Object.keys(kept.fields)
      // หน้าที่เพิ่งส่งแล้วไม่ผ่านมีค่าล่าสุดอยู่แล้ว
      if (!failed || !justSent) restore(kept)
      if (!failed && form.elements.draft.value === version) [base, was] = [version, now]
    }
    save()
  }

  // กดกลับมาแล้วเบราว์เซอร์แสดงหน้าเดิมจากหน่วยความจำ ทุกช่องยังอยู่ครบรวมรูป
  // แต่ถ้าหลังจากนั้นพิมพ์ต่อในหน้าที่ไม่ผ่าน หรือร่างถูกบันทึกไปแล้ว ส่งหน้าเก่าจะทับของใหม่
  addEventListener('pageshow', async (e) => {
    if (!e.persisted) return
    const newest = readKept(item)?.fields
    // ช่องที่ซ่อนอยู่ไม่ได้ถูกส่ง หน้าที่ไม่ผ่านจึงไม่มีค่า ไม่ถือว่าต่าง จะได้ไม่ทิ้งรูปที่เลือกไว้ในหน้านี้
    const matches = ([name, list]) => {
      const want = newest[name] ?? list.map(original)
      return list.length === want.length && list.every((el, i) => el.disabled || same(value(el), want[i]))
    }
    if (newest && !Object.entries(fields()).every(matches)) return location.replace(here)
    const html = await fetch(here).then((r) => (r.ok ? r.text() : ''), () => '')
    if (html && !html.includes(`data-keep="${form.dataset.keep}"`)) location.replace(here)
  })
}

// ── แท็บที่เปิดอยู่ต้องเห็นทั้งชื่อ แม้แถบยาวกว่าจอ ──
for (const on of $$('.tabs [aria-current]')) on.parentElement.scrollLeft += Math.max(0, on.getBoundingClientRect().right + 3 - on.parentElement.getBoundingClientRect().right)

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
// ทำก่อนตัวอื่นที่ฟังฟอร์มเดียวกัน ยอดรวมจึงไม่นับช่องที่เพิ่งถูกซ่อน
document.addEventListener('change', toggles, true)
// ถ้ารอจนออกจากช่อง ช่องอื่นจะเลื่อนตอนนิ้วกำลังแตะ แล้วการแตะนั้นหายไป
document.addEventListener('input', toggles, true)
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
  const num = (v) => Number(String(v ?? '').replace(/[๐-๙]/g, (d) => d.charCodeAt(0) - 0xe50).replace(/,/g, '')) || 0
  const fmt = (n) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
  const out = (k, v) => $$(`[data-out="${k}"]`).forEach((el) => (el.textContent = v))
  const utility = (k) => {
    const f = settle.elements
    const [prev, now, rate] = [f[k + '_prev'].value, f[k + '_reading'].value, f[k + '_rate'].value]
    if (prev === '' || now === '' || rate === '') {
      out(k + '-units', '')
      return 0
    }
    const own = num(now) - num(prev)
    // หน่วยของมิเตอร์เดิม บวกเมื่อช่องครั้งก่อนเป็นเลขเริ่มของตัวใหม่ เหมือน oldUnits() ใน moveouts.tsx
    const old = own >= 0 && num(prev) === num(settle.dataset[k + 'Start']) ? num(settle.dataset[k + 'Extra']) : 0
    const units = Math.round((own + old) * 100) / 100
    // ปัดเป็นสตางค์ก่อนคูณเหมือน utilityCharge() ในเซิร์ฟเวอร์ ยอดที่ส่งไปเทียบจะได้ไม่ต่างกันหนึ่งสตางค์
    const plain = Math.round(units * Math.round(num(rate) * 100)) / 100
    const min = num(settle.dataset[k + 'Min'])
    out(k + '-units', units < 0 ? 'เลขน้อยกว่าครั้งก่อน' : `${fmt(units)} หน่วย${old ? ` (รวมมิเตอร์เดิม ${fmt(old)} หน่วย)` : ''} × ${rate} บาท${units > 0 && min > plain ? ' คิดขั้นต่ำ' : ''}`)
    return units > 0 ? Math.max(plain, min) : 0
  }
  const { today, room } = settle.dataset
  const { seen, seen_day } = settle.elements
  const finish = settle.querySelector('[value=finalize]')
  const until = (day) => (day < today ? day : today)
  const update = () => {
    const e = utility('electric')
    const w = utility('water')
    const day = settle.elements.date.value
    // ค่าปรับของบิลค้างคิดถึงวันที่ย้ายออก เปลี่ยนวันแล้วต้องให้เซิร์ฟเวอร์คิดใหม่ ห้ามแสดงยอดของวันเดิม
    const old = 'dated' in settle.dataset && until(day) !== until(seen_day.value)
    const damage = $$('[data-cost]', settle).reduce((s, i) => s + (i.disabled ? 0 : Math.round(num(i.value) * 100) / 100), 0)
    const total = e + w + damage + num(settle.dataset.bills)
    const net = num(settle.dataset.held) - total
    const label = net >= 0 ? 'คืนผู้เช่า' : 'ผู้เช่าต้องจ่ายเพิ่ม'
    const amount = fmt(Math.abs(net))
    out('electric', fmt(e))
    out('water', fmt(w))
    out('damage', fmt(damage))
    out('total', old ? '–' : fmt(total))
    out('net', old ? '–' : `${amount} บาท`)
    out('net-label', old ? 'เปลี่ยนวันที่ย้ายออกแล้ว กดบันทึกร่างเพื่อดูยอดใหม่' : label)
    settle.querySelector('[data-early]').hidden = !(day > today)
    seen.value = old ? '' : Math.round(net * 100)
    // ผู้ดูแลไม่มีปุ่มปิดสัญญา
    if (finish) finish.dataset.confirm = `ปิดสัญญาห้อง ${room}? ${old ? 'วันที่ย้ายออกเปลี่ยนไป แอพจะคิดยอดใหม่ให้ดูก่อนปิด' : `${label} ${amount} บาท ห้องจะกลับเป็นห้องว่าง`}`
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
  let sharing = false
  btn.addEventListener('click', async () => {
    // แตะซ้ำตอนเมนูแชร์เปิดอยู่ ไม่ใช่การส่งอีกครั้ง
    if (sharing) return
    const text = btn.dataset.share
    if (navigator.share && matchMedia('(pointer:coarse)').matches) {
      sharing = true
      try {
        await navigator.share({ text })
        return btn.dispatchEvent(new CustomEvent('shared', { bubbles: true }))
      } catch (e) {
        if (e.name === 'AbortError') return
      } finally {
        sharing = false
      }
    }
    const label = btn.textContent
    await navigator.clipboard.writeText(text)
    btn.dispatchEvent(new CustomEvent('shared', { bubbles: true }))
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

// ── ช่องวันที่ของเบราว์เซอร์แสดงปี ค.ศ. ส่วนที่อื่นในแอพเป็น พ.ศ. จึงบอกวันที่ที่เลือกเป็นภาษาไทยใต้ช่อง ──
const dateWords = new Intl.DateTimeFormat('th-TH-u-ca-buddhist', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
for (const input of $$('.field input[type=date]')) {
  const words = document.createElement('p')
  words.className = 'hint'
  input.closest('.control').after(words)
  const show = () => {
    // พิมพ์ปี พ.ศ. ในช่องนี้ได้ เปลี่ยนให้ทันทีเพราะช่องที่มี max จะไม่ยอมให้บันทึก (ฝั่งเซิร์ฟเวอร์คือ ceDate ใน lib/form.ts)
    const ce = input.value.replace(/^2[45]\d\d(?=-)/, (y) => y - 543)
    if (ce !== input.value) input.value = ce
    const day = Date.parse(ce)
    // ปีที่ยังพิมพ์ไม่ครบเป็น 0257
    words.textContent = day > 0 ? `วันที่ ${dateWords.format(day).replace('พ.ศ. ', '')}` : ''
    words.hidden = !words.textContent
  }
  // ฟังทั้งหน้า เพราะเลือกจองหรือเปลี่ยนจำนวนเดือนแล้วสคริปต์อื่นล้างหรือเติมวันในช่องนี้ให้
  for (const type of ['input', 'change', 'pageshow']) addEventListener(type, show)
  show()
}

// ── สถานะการบันทึกลง GitHub (มีเฉพาะตอนเปิดจาก Codespaces) ──
const saveNote = document.querySelector('[data-github-save]')
if (saveNote) {
  let since, timer, asked
  const check = async () => {
    clearTimeout(timer)
    asked = Date.now()
    const s = await fetch('/github-save').then((r) => r.json()).catch(() => ({ state: 'failed' }))
    since ??= s.now
    const saved = s.state === 'saved' && s.at >= since
    const bad = { failed: 'ยังบันทึกลง GitHub ไม่ได้ อย่าเพิ่งปิด Codespace แอพจะลองใหม่เอง', conflict: 'หยุดบันทึกแล้ว เพราะอีกเครื่องบันทึกข้อมูลใหม่กว่าไปก่อน ปิด Codespace นี้แล้วเปิดใหม่ก่อนกรอกต่อ สิ่งที่กรอกในเครื่องนี้หลังจากนั้นจะเก็บแยกไว้ ไม่อยู่ในแอพ', outdated: 'หน้านี้เป็นข้อมูลเก่า เพราะอีกเครื่องบันทึกข้อมูลใหม่กว่าแล้ว ปิด Codespace นี้แล้วเปิดใหม่ก่อนดูหรือกรอกต่อ สิ่งที่กรอกในเครื่องนี้หลังจากนี้จะเก็บแยกไว้ ไม่อยู่ในแอพ' }[s.state]
    saveNote.textContent = bad ?? (saved ? `บันทึกลง GitHub แล้ว ${new Date(s.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : 'กำลังบันทึกลง GitHub...')
    if (s.copy) saveNote.textContent += ` · ข้อมูลที่เคยกรอกในเครื่องนี้บางส่วนไม่ได้อยู่ในแอพ เพราะอีกเครื่องบันทึกไปก่อน เก็บแยกไว้ใน GitHub ที่สาขา ${s.copy} ให้ Claude ช่วยรวมได้`
    saveNote.classList.toggle('error', !!(bad || s.copy))
    // หยุดถามเมื่อบันทึกครบแล้ว เพื่อให้ Codespace หลับเองเมื่อไม่มีใครใช้
    if (!saved && !['conflict', 'outdated'].includes(s.state)) timer = setTimeout(check, document.hidden ? 60000 : 4000)
  }
  check()
  // กลับมาดูหรือกลับมาใช้หน้าที่เปิดค้างไว้ อีกเครื่องอาจบันทึกไปแล้ว
  document.addEventListener('visibilitychange', () => document.hidden || check())
  for (const e of ['focus', 'pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => Date.now() - asked > 15000 && check())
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
