// Wallpaper, season, widgets, lock screen and updates. The settings themselves live in theme/extras.js.
;(function () {
  var LSO = parent.LSO, body = document.body
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    if (kids) el.append.apply(el, kids)
    return el
  }
  document.head.append(make('link', { rel: 'stylesheet', href: new URL('ui.css', document.currentScript.src).href }), make('style', { textContent:
    '.walls{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:12px}' +
    '.walls button{padding:0;background:none;text-align:center;font-size:12.5px}' +
    '.walls i{display:block;height:72px;margin-bottom:5px;border-radius:11px;box-shadow:inset 0 0 0 1px #ffffff2e}' +
    '.walls [aria-pressed=true] i{outline:3px solid #0a84ff;outline-offset:2px}' +
    '.face{width:56px;height:56px;border-radius:50%;object-fit:cover;background:#3a3a46;display:grid;place-items:center;font-size:22px;font-style:normal}' +
    'label.row{cursor:pointer}' }))
  var section = function (title, kids) { return make('section', {}, [make('h2', { textContent: title })].concat(kids)) }
  var say = function () { var s = make('small'); s.setAttribute('role', 'status'); return s }
  // A button that opens the file chooser for a picture.
  function chooser(label, use, note) {
    var file = make('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
      var f = file.files[0]
      file.value = ''
      if (!f) return
      note.className = ''
      note.textContent = 'Working…'
      use(f).catch(function () { note.className = 'bad'; note.textContent = 'That picture could not be opened. Try a JPG or PNG.' })
    } })
    return [make('button', { type: 'button', textContent: label, onclick: function () { file.click() } }), file]
  }

  // ---- Wallpaper ----
  var walls = make('div', { className: 'walls' }), wallNote = say()
  function drawWalls() {
    var now = LSO.get('wall'), list = Object.keys(LSO.walls).map(function (id) { return [id, LSO.walls[id].name, LSO.walls[id].css] })
    var base = new URL('../wallpaper.jpg', document.querySelector('script').src).href
    list[0][2] = 'url("' + base + '") center / cover'
    if (LSO.photo()) list.push(['photo', 'Your picture', 'url("' + LSO.photo() + '") center / cover'])
    walls.replaceChildren.apply(walls, list.map(function (w) {
      var i = make('i')
      i.style.background = w[2]
      var b = make('button', { type: 'button', onclick: function () { LSO.set({ wall: w[0] }); drawWalls() } }, [i, w[1]])
      b.setAttribute('aria-pressed', now === w[0])
      return b
    }))
  }
  drawWalls()
  var wallpaper = section('Wallpaper', [walls, make('div', { className: 'row' }, chooser('Upload a picture…', function (f) {
    return LSO.setPhoto(f).then(function (kept) {
      wallNote.textContent = kept ? '' : 'This browser won’t save it, so it lasts until you close the page.'
      drawWalls()
    })
  }, wallNote).concat(wallNote))])

  // ---- Season ----
  var names = { auto: 'Automatic', snow: 'Snow', petals: 'Spring petals', fireflies: 'Summer fireflies', leaves: 'Fall leaves', fireworks: 'Fireworks', none: 'Nothing' }
  var pick = make('select', { onchange: function () { LSO.set({ season: pick.value }) } }, Object.keys(names).map(function (k) { return make('option', { value: k, textContent: names[k] }) }))
  pick.value = LSO.get('season')
  pick.setAttribute('aria-label', 'Season')
  var season = section('Season', [make('div', { className: 'row' }, [pick, make('small', { textContent: 'Automatic follows the time of year, with fireworks on New Year’s Eve and New Year’s Day.' })])])

  // ---- Widgets ----
  var titles = { weather: 'Weather', battery: 'Battery', countdown: 'Countdown', todo: 'To-Do' }
  var toggles = make('div', { className: 'row' }, Object.keys(titles).map(function (k) {
    var box = make('input', { type: 'checkbox', checked: LSO.get('widgets')[k], onchange: function () {
      var w = Object.assign({}, LSO.get('widgets'))
      w[k] = box.checked
      LSO.set({ widgets: w })
    } })
    return make('label', { className: 'row' }, [box, titles[k]])
  }))
  toggles.style.gap = '22px'
  var count = LSO.get('countdown')
  var what = make('input', { value: count.name, maxLength: 24, className: 'grow' }), when = make('input', { type: 'date', value: count.date })
  what.setAttribute('aria-label', 'Countdown name')
  when.setAttribute('aria-label', 'Countdown date')
  what.oninput = when.onchange = function () { LSO.set({ countdown: { name: what.value.trim(), date: when.value } }) }
  var city = make('input', { className: 'grow', placeholder: 'Search for a city' }), cityNote = make('small', { textContent: 'Now: ' + LSO.get('city').name }), found = make('div', { className: 'row' })
  city.setAttribute('aria-label', 'City')
  var search = make('form', { className: 'row', onsubmit: function (e) {
    e.preventDefault()
    if (city.value.trim().length < 2) return
    fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(city.value.trim())).then(function (r) { return r.json() }).then(function (d) {
      if (!d.results) { found.replaceChildren(make('small', { textContent: 'No city found.' })); return }
      found.replaceChildren.apply(found, d.results.map(function (c) {
        var name = c.name + ', ' + (c.admin1 || c.country || '')
        return make('button', { type: 'button', textContent: name, onclick: function () {
          LSO.set({ city: { name: name, lat: c.latitude, lon: c.longitude } })
          cityNote.textContent = 'Now: ' + name
          city.value = ''
          found.replaceChildren()
        } })
      }))
    }).catch(function () { found.replaceChildren(make('small', { textContent: 'The city search isn’t available right now.' })) })
  } }, [make('span', { textContent: 'Weather for' }), city, make('button', { textContent: 'Search' })])
  var units = make('input', { type: 'checkbox', checked: LSO.get('imperial'), onchange: function () { LSO.set({ imperial: units.checked }) } })
  var widgets = section('Widgets', [toggles, make('div', { className: 'row' }, [make('span', { textContent: 'Count down to' }), what, when]), search, found, make('div', { className: 'row' }, [cityNote, make('label', { className: 'row' }, [units, 'Use Fahrenheit'])])])

  // ---- Lock screen ----
  var face = make('div'), lockNote = say()
  function drawFace() {
    var pic = LSO.get('picture')
    face.replaceChildren(pic ? make('img', { className: 'face', src: pic, alt: 'Your picture' }) : make('i', { className: 'face', textContent: (LSO.get('name') || 'Guest')[0].toUpperCase() }))
  }
  drawFace()
  var name = make('input', { value: LSO.get('name'), placeholder: 'Your name', maxLength: 30, className: 'grow', oninput: function () { LSO.set({ name: name.value.trim() }); drawFace() } })
  name.setAttribute('aria-label', 'Your name')
  var pin = make('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', placeholder: 'New PIN', maxLength: 12 }), off = make('button', { type: 'button', textContent: 'Remove PIN', onclick: function () { LSO.setPin(''); drawPin('PIN removed.') } })
  pin.setAttribute('aria-label', 'New PIN')
  function drawPin(text) { off.hidden = !LSO.get('pin'); lockNote.className = ''; lockNote.textContent = text || (LSO.get('pin') ? 'A PIN is set.' : 'No PIN. Anyone can click to unlock.') }
  drawPin()
  var pinForm = make('form', { className: 'row', onsubmit: function (e) {
    e.preventDefault()
    if (!/^\d{4,12}$/.test(pin.value)) { lockNote.className = 'bad'; lockNote.textContent = 'Use 4 to 12 numbers.'; return }
    LSO.setPin(pin.value).then(function () { pin.value = ''; drawPin('PIN saved.') })
  } }, [pin, make('button', { textContent: 'Set PIN' }), off, lockNote])
  var start = make('input', { type: 'checkbox', checked: LSO.get('lockOnOpen'), onchange: function () { LSO.set({ lockOnOpen: start.checked }) } })
  var lock = section('Lock Screen', [
    make('div', { className: 'row' }, [face, name].concat(chooser('Choose picture…', function (f) { return LSO.setPicture(f).then(function () { drawFace(); drawPin() }) }, lockNote))),
    pinForm,
    make('div', { className: 'row' }, [make('label', { className: 'row' }, [start, 'Lock when the site opens']), make('button', { type: 'button', className: 'main', textContent: 'Lock Now', onclick: function () { LSO.lock() } })]),
    make('small', { textContent: 'The lock is for looks. It doesn’t protect your files from someone who really wants in.' }),
  ])

  // ---- Updates ----
  var updNote = say()
  updNote.textContent = 'Version ' + LSO.version
  var busy = function (text, work) { return function () {
    updNote.textContent = text
    work().then(function (t) { updNote.textContent = t }, function () { updNote.textContent = 'That didn’t work. Check your connection and try again.' })
  } }
  var updates = section('Updates', [make('div', { className: 'row' }, [
    make('button', { type: 'button', textContent: 'Check for Updates', onclick: busy('Checking…', function () { return LSO.checkUpdate().then(function (yes) { return yes ? 'There’s an update. Click Update in the menu bar.' : 'You have the newest version, ' + LSO.version + '.' }) }) }),
    make('button', { type: 'button', textContent: 'Reload Every File', onclick: busy('Getting fresh files. This can take a minute…', function () { return LSO.update(true).then(function () { return 'Done.' }) }) }),
    updNote,
  ]), make('small', { textContent: 'Reload Every File is for when something looks old or broken. It keeps your saved files and settings.' })])

  body.append(wallpaper, season, widgets, lock, updates)
})()
