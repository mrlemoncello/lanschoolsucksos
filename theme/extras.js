// Settings shared by the added features, plus wallpapers, widgets, the lock screen and notices.
// Other files, and the apps in theme/apps, use window.LSO.
;(function () {
  var html = document.documentElement
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    if (kids) el.append.apply(el, kids)
    return el
  }

  // ---- Settings ----
  var KEY = 'ls:settings'
  var year = new Date().getFullYear() + 1
  var settings = {
    wall: 'default',
    season: 'auto',
    widgets: { weather: true, battery: true, countdown: true, todo: true },
    countdown: { name: 'New Year’s Day', date: year + '-01-01' },
    city: { name: 'Portland, Michigan', lat: 42.8648, lon: -84.9125 },
    imperial: true,
    name: '',
    picture: '', // a small image, kept as text
    pin: null, // { salt, hash }
    lockOnOpen: false,
    todo: [],
    shareActivity: true,
  }
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')) } catch (e) { /* storage is off or damaged */ }
  var watchers = []
  var LSO = window.LSO = {
    get: function (k) { return settings[k] },
    // Returns false if the browser would not keep it.
    set: function (changes) {
      Object.assign(settings, changes)
      var kept = true
      try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch (e) { kept = false }
      watchers.forEach(function (f) { f(changes) })
      return kept
    },
    watch: function (f) { watchers.push(f) },
    // A date as 2026-12-31, in this computer's time zone.
    day: function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) },
    // Whole days from today to a date like that.
    daysTo: function (day) {
      var p = day.split('-'), t = new Date()
      return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5)
    },
  }
  function ready(then) {
    if (document.querySelector('.desktop') && !document.getElementById('ls-intro') && !document.querySelector('.ls-lock')) then()
    else setTimeout(ready, 1000, then)
  }

  LSO.ready = ready

  // ---- Notices, at the top right ----
  var stack = make('div', { className: 'ls-notes' })
  LSO.notes = function () {
    if (!stack.isConnected) document.querySelector('.desktop').append(stack)
    return stack
  }
  LSO.notify = function (title, text, label, act) {
    ready(function () {
      var note = make('div', { className: 'ls-bat-note' }, [make('div', {}, [make('b', { textContent: title }), make('span', { textContent: text })])])
      note.setAttribute('role', 'status')
      if (label) note.append(make('button', { type: 'button', textContent: label, onclick: function () { note.remove(); act() } }))
      note.append(make('button', { type: 'button', textContent: 'Close', onclick: function () { note.remove() } }))
      LSO.notes().append(note)
      setTimeout(function () { note.remove() }, 20000)
    })
  }

  // ---- Wallpapers ----
  var glows = function (base, spots) {
    return spots.map(function (s) { return 'radial-gradient(ellipse at ' + s[0] + ', ' + s[1] + ', transparent ' + s[2] + ')' }).concat(base).join(', ')
  }
  LSO.walls = {
    default: { name: 'Dunes' },
    ocean: { name: 'Midnight Ocean', css: glows('linear-gradient(160deg, #0b192c, #050a14)', [['20% 25%', '#0e7490aa', '54%'], ['80% 78%', '#1e40afaa', '56%']]) },
    aurora: { name: 'Aurora', css: glows('linear-gradient(180deg, #04101c, #0a2030)', [['30% 20%', '#34d399aa', '46%'], ['65% 30%', '#22d3ee88', '44%'], ['85% 12%', '#a78bfa88', '40%']]) },
    sunset: { name: 'Sunset', css: 'linear-gradient(180deg, #2b1055 0%, #7b2d6b 38%, #e0595b 68%, #fbb161 100%)' },
    grape: { name: 'Grape', css: glows('linear-gradient(150deg, #1c0b3a, #0c0620)', [['75% 20%', '#a855f7bb', '50%'], ['20% 80%', '#ec489988', '52%']]) },
    forest: { name: 'Forest', css: glows('linear-gradient(170deg, #0c1f17, #04100b)', [['25% 15%', '#16a34a88', '50%'], ['80% 85%', '#84cc1666', '46%']]) },
    candy: { name: 'Candy', css: glows('linear-gradient(140deg, #f9a8d4, #a5b4fc)', [['80% 15%', '#fde68acc', '48%'], ['15% 85%', '#67e8f9cc', '50%']]) },
    ember: { name: 'Ember', css: glows('linear-gradient(160deg, #1d0a06, #0a0302)', [['50% 105%', '#f97316cc', '60%'], ['15% 90%', '#dc262699', '45%']]) },
    black: { name: 'Black', css: 'linear-gradient(#000, #000)' },
  }
  var rule = make('style'), photo = null
  document.head.append(rule)
  function paint() {
    var css = settings.wall === 'photo' ? photo && 'url("' + photo + '") center / cover no-repeat #000' : (LSO.walls[settings.wall] || {}).css
    rule.textContent = css ? ':root .wallpaper > i[data-t][data-t] { background: ' + css + '; }' : ''
  }
  // Photos are too big for the settings, so they go in the browser's database.
  function store(mode, act) {
    return new Promise(function (ok, no) {
      var r = indexedDB.open('ls-photos', 1)
      r.onupgradeneeded = function () { r.result.createObjectStore('photos') }
      r.onerror = function () { no(r.error) }
      r.onsuccess = function () {
        var t = r.result.transaction('photos', mode), q = act(t.objectStore('photos'))
        t.oncomplete = function () { r.result.close(); ok(q.result) }
        t.onerror = t.onabort = function () { r.result.close(); no(t.error) }
      }
    })
  }
  // Redraws a picture file to fit, and gives back a canvas. `square` crops it to a square.
  function shrink(file, max, square) {
    return createImageBitmap(file).then(function (img) {
      var sw = img.width, sh = img.height, side = Math.min(sw, sh)
      if (square) sw = sh = side
      var k = Math.min(1, max / Math.max(sw, sh)), c = make('canvas', { width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k)) })
      c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, c.width, c.height)
      return c
    })
  }
  LSO.shrink = shrink
  function show(blob) {
    if (photo) URL.revokeObjectURL(photo)
    photo = URL.createObjectURL(blob)
  }
  // Resolves to false if the photo could only be used until the page closes.
  LSO.setPhoto = function (file) {
    return shrink(file, 2560).then(function (c) {
      return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', .88) })
    }).then(function (blob) {
      show(blob)
      LSO.set({ wall: 'photo' })
      return store('readwrite', function (s) { return s.put(blob, 'wallpaper') }).then(function () { return true }, function () { return false })
    })
  }
  LSO.setPicture = function (file) {
    return shrink(file, 192, true).then(function (c) { return LSO.set({ picture: c.toDataURL('image/jpeg', .85) }) })
  }
  LSO.photo = function () { return photo }
  paint()
  LSO.watch(function (c) { if ('wall' in c) paint() })
  store('readonly', function (s) { return s.get('wallpaper') }).then(function (blob) {
    if (blob && !photo) { show(blob); paint() }
  }, function () { /* no database here */ })

  // ---- Widgets ----
  var box = make('div', { className: 'ls-widgets' }), face = {}
  box.setAttribute('aria-label', 'More widgets')
  function widget(id, title, click) {
    var w = make(click ? 'button' : 'div', { className: 'widget ls-w-' + id }, [make('b', { textContent: title }), make('div', { className: 'ls-w-body' })])
    if (click) { w.type = 'button'; w.onclick = click }
    face[id] = w
    box.append(w)
    return w.lastChild
  }
  var big = function (text, small) { return [make('span', { className: 'ls-w-big', textContent: text }), make('span', { className: 'ls-w-small', textContent: small })] }

  var sky = widget('weather', 'Weather', function () { LSO.launch('weather') }), asked = 0
  var SKIES = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' }
  function weather() {
    if (!settings.widgets.weather) return
    var c = settings.city, mine = ++asked, place = c.name.split(',')[0]
    face.weather.firstChild.textContent = place
    if (!sky.firstChild) sky.replaceChildren.apply(sky, big('–', 'Loading…'))
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + c.lat + '&longitude=' + c.lon + '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto&temperature_unit=' + (settings.imperial ? 'fahrenheit' : 'celsius'))
      .then(function (r) { return r.json() }).then(function (d) {
        if (mine !== asked) return
        sky.replaceChildren.apply(sky, big(Math.round(d.current.temperature_2m) + '°', SKIES[d.current.weather_code] || '').concat(
          make('span', { className: 'ls-w-small', textContent: 'High ' + Math.round(d.daily.temperature_2m_max[0]) + '°  Low ' + Math.round(d.daily.temperature_2m_min[0]) + '°' })))
      }).catch(function () { if (mine === asked) sky.replaceChildren.apply(sky, big('–', 'Weather isn’t available')) })
  }

  var power = widget('battery', 'Battery'), cell = null
  function battery() {
    if (!cell) return power.replaceChildren.apply(power, big('–', navigator.getBattery ? 'Checking…' : 'This browser doesn’t share it'))
    var p = Math.round(cell.level * 100), ring = make('div', { className: 'ls-ring' }, [make('span', { textContent: p + '%' })])
    ring.style.setProperty('--p', p + '%')
    ring.dataset.state = cell.charging ? 'charging' : p <= 20 ? 'low' : ''
    power.replaceChildren(ring, make('span', { className: 'ls-w-small', textContent: cell.charging ? (p === 100 ? 'Fully charged' : 'Charging') : 'On battery' }))
  }
  if (navigator.getBattery) navigator.getBattery().then(function (b) {
    cell = b
    b.addEventListener('levelchange', battery)
    b.addEventListener('chargingchange', battery)
    battery()
  }).catch(function () { /* stays on the dash */ })

  var until = widget('countdown', 'Countdown', function () { LSO.launch('customize') })
  function countdown() {
    var c = settings.countdown, n = c.date ? LSO.daysTo(c.date) : NaN
    face.countdown.firstChild.textContent = c.name || 'Countdown'
    until.replaceChildren.apply(until, isNaN(n) ? big('–', 'Pick a date in Customize') : n === 0 ? big('Today', '🎉') : n > 0 ? big(n, n === 1 ? 'day to go' : 'days to go') : big(-n, n === -1 ? 'day ago' : 'days ago'))
  }

  var list = widget('todo', 'To-Do')
  function todo(typing) {
    var rows = settings.todo.map(function (t, i) {
      var tick = make('input', { type: 'checkbox', checked: t.done, onchange: function () { t.done = tick.checked; LSO.set({ todo: settings.todo }) } })
      var gone = make('button', { type: 'button', textContent: '×', onclick: function () { settings.todo.splice(i, 1); LSO.set({ todo: settings.todo }) } })
      gone.setAttribute('aria-label', 'Remove ' + t.text)
      return make('div', { className: 'ls-todo' }, [make('label', {}, [tick, make('span', { textContent: t.text })]), gone])
    })
    var add = make('input', { placeholder: 'Add something', maxLength: 80, onkeydown: function (e) {
      e.stopPropagation() // so typing doesn't set off the desktop's shortcuts
      if (e.key !== 'Enter' || !add.value.trim()) return
      settings.todo.push({ text: add.value.trim(), done: false })
      LSO.set({ todo: settings.todo })
      list.querySelector('.ls-todo-add').focus()
      list.firstChild.scrollTop = 1e6
    } })
    add.className = 'ls-todo-add'
    add.setAttribute('aria-label', 'Add something to do')
    list.replaceChildren(make('div', { className: 'ls-todos' }, rows), add)
  }

  function widgets() {
    var any = false
    Object.keys(face).forEach(function (id) { face[id].hidden = !settings.widgets[id]; any = any || settings.widgets[id] })
    box.hidden = !any
    battery(); countdown(); todo(); weather()
  }
  widgets()
  setInterval(countdown, 60000)
  setInterval(weather, 30 * 60000)
  LSO.watch(function (c) {
    if (c.widgets) widgets()
    if (c.countdown) countdown()
    if (c.todo) todo()
    if (c.city || 'imperial' in c) weather()
  })

  // ---- Lock screen ----
  // For looks: anyone who knows their way around a browser can get past it.
  function digest(salt, pin) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin)).then(function (d) {
      return Array.from(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2) }).join('')
    })
  }
  LSO.setPin = function (pin) {
    if (!pin) return Promise.resolve(LSO.set({ pin: null }))
    var salt = String(Math.random()).slice(2)
    return digest(salt, pin).then(function (h) { return LSO.set({ pin: { salt: salt, hash: h } }) })
  }
  LSO.lock = function () {
    if (document.querySelector('.ls-lock')) return
    var day = make('small'), time = make('time'), pin = settings.pin
    function tick() {
      var d = new Date()
      day.textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
      time.textContent = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '')
    }
    tick()
    var clock = setInterval(tick, 1000)
    var name = settings.name || 'Guest', face = settings.picture
      ? make('img', { className: 'ls-face', src: settings.picture, alt: '' })
      : make('i', { className: 'ls-face', textContent: name[0].toUpperCase() })
    var back = make('div', { className: 'wallpaper lk-wall' }, [make('i'), make('i')])
    back.firstChild.dataset.t = 'light'
    back.lastChild.dataset.t = 'dark'
    var note = make('em'), field, user
    note.setAttribute('role', 'status')
    function open() {
      clearInterval(clock)
      removeEventListener('keydown', keys, true)
      screen.dataset.leaving = 'true'
      setTimeout(function () { screen.remove() }, 300)
    }
    if (pin) {
      field = make('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', placeholder: 'Enter PIN' })
      field.setAttribute('aria-label', 'PIN')
      user = make('form', { onsubmit: function (e) {
        e.preventDefault()
        digest(pin.salt, field.value).then(function (h) {
          if (h === pin.hash) return open()
          field.value = ''
          note.textContent = 'Wrong PIN'
          user.dataset.shake = 'true'
          setTimeout(function () { user.dataset.shake = 'false' }, 450)
        })
      } }, [field, make('button', { type: 'submit', textContent: '→', ariaLabel: 'Unlock' })])
    } else {
      field = user = make('button', { type: 'button', className: 'lk-tap', textContent: 'Click to Unlock', onclick: open })
    }
    var screen = make('div', { className: 'power lock ls-lock' }, [back, make('div', { className: 'lk-clock' }, [day, time]), make('div', { className: 'lk-user' }, [face, make('b', { textContent: name }), user, note])])
    screen.setAttribute('role', 'dialog')
    screen.setAttribute('aria-label', 'Lock screen')
    // Keep the desktop's shortcuts, and the Tab key, from reaching behind the lock.
    function keys(e) {
      if (e.key === 'Tab') e.preventDefault()
      if (!screen.contains(e.target)) { e.stopImmediatePropagation(); field.focus() }
    }
    addEventListener('keydown', keys, true)
    document.body.append(screen)
    field.focus()
  }

  // ---- Menus ----
  // Adds to the desktop's right-click menu and the Apple menu when they open.
  function item(label, act) {
    return make('button', { type: 'button', className: 'ctx-item ls-item', onclick: function () {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      act()
    } }, [make('span', { className: 'ctx-check' }), make('span', { className: 'ctx-label', textContent: label })])
  }
  function place() {
    var desk = document.querySelector('.desktop')
    if (!desk) return
    if (box.parentNode !== desk) desk.append(box)
    var menu = document.querySelector('.ctx')
    if (!menu || menu.querySelector('.ls-item')) return
    var labels = Array.from(menu.querySelectorAll('.ctx-label'), function (l) { return l.textContent })
    if (labels.indexOf('Clean Up') >= 0 && labels.indexOf('New Folder') >= 0) menu.append(make('div', { className: 'ctx-sep' }), item('Change Wallpaper…', function () { LSO.launch('customize') }))
    else if (labels.some(function (l) { return /^Shut Down/.test(l) })) menu.append(make('div', { className: 'ctx-sep' }), item('Lock Screen', LSO.lock), item('Customize…', function () { LSO.launch('customize') }), item('Take the Tour', LSO.tour))
  }
  new MutationObserver(place).observe(document.getElementById('root'), { childList: true, subtree: true })

  // ---- What someone is doing, for their Hangout profile ----
  // Music counts while a song plays; then games; then things to watch. Only windows that aren't minimized count.
  LSO.activity = function () {
    var win = function (app) { return document.querySelector('.windows .win[data-app=' + app + ']:not([data-state=minimized], [data-state=closing])') }
    var song = document.querySelector('.am-pill:not([data-empty=true]) .am-pill-mid'), pause = document.querySelector('.am-playbtn[aria-label=Pause]')
    if (song && pause) {
      var by = song.querySelector('.am-link-pill, small'), title = song.querySelector('b')
      return { kind: 'listening', name: (title.firstChild ? title.firstChild.textContent : '') + (by && by.textContent ? ' by ' + by.textContent : '') }
    }
    var mine = LSO.openApps()
    if (mine.indexOf('snake') >= 0) return { kind: 'playing', name: 'Snake' }
    if (win('chess')) return { kind: 'playing', name: 'Chess' }
    if (win('game')) return { kind: 'playing', name: win('game').getAttribute('aria-label') || 'a game' }
    if (mine.indexOf('arcade') >= 0) return { kind: 'playing', name: 'Arcade' }
    if (win('movies')) return { kind: 'watching', name: 'Movies' }
    if (mine.indexOf('youtube') >= 0) return { kind: 'watching', name: 'YouTube' }
    if (mine.indexOf('spotify') >= 0) return { kind: 'listening', name: 'Spotify' }
    return null
  }

  // ---- Homework reminders: once a day, for anything due by tomorrow ----
  LSO.homework = function () {
    try { var l = JSON.parse(localStorage.getItem('ls:homework') || '[]'); return Array.isArray(l) ? l : [] } catch (e) { return [] }
  }
  function remind() {
    var today = LSO.day(new Date()), due, last
    try { last = localStorage.getItem('ls:reminded') } catch (e) { return }
    if (last === today) return
    due = LSO.homework().filter(function (h) { return !h.done && LSO.daysTo(h.due) <= 1 })
    if (!due.length) return
    localStorage.setItem('ls:reminded', today)
    var n = LSO.daysTo(due[0].due), when = n < 0 ? 'is overdue' : n === 0 ? 'is due today' : 'is due tomorrow'
    LSO.notify('Homework', due.length === 1 ? due[0].title + ' ' + when + '.' : due.length + ' things are due by tomorrow.', 'Open', function () { LSO.launch('homework') })
  }
  ready(remind)
  setInterval(remind, 10 * 60000)
})()
