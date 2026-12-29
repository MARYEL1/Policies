// Progressive enhancement. The examples remain links to real screenshots without JavaScript.
const examples = document.querySelectorAll('.example')
const screenImage = document.querySelector('#screen')
const answer = document.querySelector('#answer')
for (const example of examples) {
  example.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !screenImage || !answer) return
    event.preventDefault()
    if (example.hasAttribute('aria-current')) return
    for (const other of examples) other.removeAttribute('aria-current')
    example.setAttribute('aria-current', 'true')
    screenImage.classList.remove('changing')
    screenImage.src = example.href
    screenImage.alt = example.dataset.alt
    answer.textContent = example.dataset.note
    requestAnimationFrame(() => { requestAnimationFrame(() => { screenImage.classList.add('changing') }) })
  })
}

// These are generic checkboxes. Keep the current choices in this page only.
const list = document.querySelector('#checklist')
if (list) {
  const boxes = Array.from(list.querySelectorAll('input[type="checkbox"]'))
  const status = document.querySelector('#copy-status')
  const field = document.querySelector('#copy-fallback')
  let revision = 0
  const updateCount = () => {
    revision += 1
    field.hidden = true
    field.value = ''
    status.textContent = ''
    const checked = boxes.filter(box => box.checked).length
    document.querySelector('progress').value = checked
    document.querySelector('#done-count').textContent = String(checked)
  }
  document.querySelector('.progress-area').hidden = false
  list.addEventListener('change', updateCount)
  window.addEventListener('pageshow', updateCount)
  updateCount()
  document.querySelector('#print').addEventListener('click', () => window.print())
  document.querySelector('.controls').hidden = false
  document.querySelector('#copy').addEventListener('click', async () => {
    const request = ++revision
    field.hidden = true
    const withSections = list.hasAttribute('data-copy-sections')
    const plain = boxes.map(box => {
      const title = box.closest('label').querySelector('strong').textContent
      const group = withSections ? ' · ' + box.closest('section').querySelector('h2').textContent : ''
      return (box.checked ? '☑ ' : '☐ ') + title + group
    }).join('\n')
    try {
      await navigator.clipboard.writeText(plain)
      if (request === revision) status.textContent = status.dataset.success
    } catch {
      if (request !== revision) return
      field.hidden = false
      field.value = plain
      field.focus()
      field.select()
      status.textContent = status.dataset.fallback
    }
  })
}
