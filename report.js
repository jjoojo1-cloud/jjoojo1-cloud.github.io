/* ปุ่มดาวน์โหลด Excel ในหน้ารายงานและหน้าข้อมูลทั้งหมด: ขอข้อมูลจากเซิร์ฟเวอร์ สร้างไฟล์ในเครื่องผู้ใช้ แล้วบันทึกหรือส่งต่อ */
import { dataSheets, unpack } from './data-sheets.js'
import { xlsx } from './xlsx.js'

const box = document.createElement('div')
box.setAttribute('role', 'status')
document.querySelector('main > .title').after(box)

function show(kind, text, button) {
  box.className = `msg ${kind}`
  box.replaceChildren(text)
  if (!button) return
  const row = document.createElement('div')
  row.className = 'actions'
  row.append(button)
  box.append(row)
}

let url
function deliver(file) {
  URL.revokeObjectURL(url)
  url = URL.createObjectURL(file)
  const save = Object.assign(document.createElement('a'), { href: url, download: file.name })
  // บน iPhone แอพที่เพิ่มไว้หน้าจอโฮมเปิดไฟล์ดาวน์โหลดแล้วกลับมาหน้าเดิมไม่ได้ จึงใช้เมนูส่งต่อ ซึ่งมีทั้ง LINE และบันทึกไปยังไฟล์
  // Android ไม่ให้ส่งต่อไฟล์ .xlsx จากเว็บ (canShare เป็นเท็จ) แต่ดาวน์โหลดได้ตามปกติ
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files: [file] })) {
    save.click()
    return show('good', `ดาวน์โหลดแล้ว: ${file.name}`)
  }
  const share = document.createElement('button')
  share.type = 'button'
  share.className = 'btn'
  share.textContent = 'ส่งต่อหรือบันทึกไฟล์'
  share.onclick = () => navigator.share({ files: [file] }).catch((e) => e.name === 'AbortError' || save.click())
  show('good', `ไฟล์พร้อมแล้ว: ${file.name}`, share)
}

for (const button of document.querySelectorAll('[data-export]')) {
  button.addEventListener('click', async () => {
    const label = button.textContent
    button.disabled = true
    button.textContent = 'กำลังสร้างไฟล์…'
    try {
      const res = await fetch(button.dataset.export)
      if (res.redirected) return location.reload() // หมดเวลาเข้าสู่ระบบ
      if (!res.ok) throw new Error(String(res.status))
      const { file, sheets, tables } = await res.json()
      const blob = await xlsx(sheets ?? dataSheets(unpack(tables)))
      deliver(new File([blob], file, { type: blob.type }))
    } catch (e) {
      console.error(e)
      show('bad', 'สร้างไฟล์ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองกดอีกครั้ง')
    } finally {
      button.disabled = false
      button.textContent = label
    }
  })
}
