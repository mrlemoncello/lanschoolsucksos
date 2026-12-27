// Homework: assignments with due dates, kept in this browser. Reminders are in theme/extras.js.
;(function () {
  var LSO = parent.LSO
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    if (kids) el.append.apply(el, kids)
    return el
  }
  document.head.append(make('link', { rel: 'stylesheet', href: new URL('ui.css', document.currentScript.src).href }), make('style', { textContent:
    'body{display:flex;flex-direction:column;overflow:hidden}form{padding:16px 20px;border-bottom:1px solid #ffffff1a}main{flex:1;overflow:auto;padding:6px 20px 20px}' +
    'h2{margin:18px 0 6px;font-size:13px;color:#a9b2c3}h2.bad{color:#ff7b72}' +
    '.item{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:11px;background:#1c1c22}.item+.item{margin-top:6px}' +
    '.item label{flex:1;min-width:0;display:flex;align-items:center;gap:12px;cursor:pointer}.item span{min-width:0;overflow-wrap:anywhere}.item small{display:block}' +
    '.done span{opacity:.55;text-decoration:line-through}.item button{padding:3px 10px;background:none;color:#a9b2c3}.item button:hover{background:#3a3a46}' +
    '.none{padding:60px 0;text-align:center;color:#a9b2c3}' }))
  var items = LSO.homework(), note = make('small', { className: 'bad' })
  function save() {
    try { localStorage.setItem('ls:homework', JSON.stringify(items)); note.textContent = '' } catch (e) { note.textContent = 'This browser isn’t saving, so this list will be lost when you close the page.' }
    draw()
  }
  var title = make('input', { placeholder: 'What’s due?', required: true, maxLength: 120, className: 'grow' }), subject = make('input', { placeholder: 'Class', maxLength: 30, size: 12 })
  var tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  var due = make('input', { type: 'date', required: true, value: LSO.day(tomorrow) })
  title.setAttribute('aria-label', 'Assignment')
  subject.setAttribute('aria-label', 'Class')
  due.setAttribute('aria-label', 'Due date')
  var form = make('form', { className: 'row', onsubmit: function (e) {
    e.preventDefault()
    if (!title.value.trim() || !due.value) return
    items.push({ title: title.value.trim(), subject: subject.value.trim(), due: due.value, done: false })
    title.value = ''
    title.focus()
    save()
  } }, [title, subject, due, make('button', { className: 'main', textContent: 'Add' }), note])
  var main = make('main')
  function group(h) {
    if (h.done) return 'Done'
    var n = LSO.daysTo(h.due)
    return n < 0 ? 'Overdue' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? 'This Week' : 'Later'
  }
  function draw() {
    items.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0 })
    main.replaceChildren()
    ;['Overdue', 'Today', 'Tomorrow', 'This Week', 'Later', 'Done'].forEach(function (g) {
      var mine = items.filter(function (h) { return group(h) === g })
      if (!mine.length) return
      main.append(make('h2', { textContent: g, className: g === 'Overdue' ? 'bad' : '' }))
      mine.forEach(function (h) {
        var p = h.due.split('-'), date = new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
        var box = make('input', { type: 'checkbox', checked: h.done, onchange: function () { h.done = box.checked; save() } })
        var gone = make('button', { type: 'button', textContent: 'Delete', onclick: function () { items.splice(items.indexOf(h), 1); save() } })
        main.append(make('div', { className: 'item' + (h.done ? ' done' : '') }, [make('label', {}, [box, make('span', {}, [h.title, make('small', { textContent: (h.subject ? h.subject + ' · ' : '') + date })])]), gone]))
      })
    })
    if (!items.length) main.append(make('div', { className: 'none', textContent: 'Nothing due. Add an assignment above, and you’ll get a reminder the day before.' }))
  }
  document.body.append(form, main)
  draw()
  title.focus()
})()
