// A guided tour that points at real things on the desktop. People can follow along or just press Next.
;(function () {
  var $ = function (s) { return document.querySelector(s) }
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    if (kids) el.append.apply(el, kids.filter(Boolean))
    return el
  }
  var phone = function () { return innerWidth < 1100 }
  // at: what to point at. go: moves to the next step by itself once this is true. before: gets the desktop ready.
  var STEPS = [
    { title: 'Welcome to LanschoolsucksOS', text: 'It’s a whole computer in a web page. This quick tour shows you around. It takes about a minute.' },
    { title: 'The Dock', text: 'Your main apps live here. Click one to open it, and click its red button to close it.', at: '.dock' },
    { title: 'Try it: open Launchpad', text: 'Click the first icon. Launchpad has every app, including games.', at: '.dock [aria-label="Launchpad"]', go: function () { return $('.lp-grid') } },
    { title: 'Every app', text: 'Scroll for more, or type to search. Snake, Homework and YouTube are all in here.', at: '.lp-search' , before: function () { if (!$('.lp-grid')) $('.dock [aria-label="Launchpad"]').click() } },
    { title: 'Hangout', text: 'Chat in channels, talk in voice, and make a profile that shows what you’re playing or listening to.', at: '#ls-hangout', before: escape },
    { title: 'Widgets', text: 'Weather, battery, a countdown and a to-do list. Type in the To-Do box and press Enter to add something.', at: '.ls-widgets', skip: function () { return phone() || !$('.ls-widgets') || $('.ls-widgets').hidden } },
    { title: 'Search anything', text: 'Click here, or press Alt and Space, to find apps and files fast.', at: '[aria-label="Spotlight search"]' },
    { title: 'Battery', text: 'Click it for time left and Low Power Mode.', at: '.ls-bat' },
    { title: 'The Apple menu', text: 'Settings, Lock Screen and Customize are in here. You can replay this tour from here too.', at: '.menubar button' },
    { title: 'Make it yours', text: 'Customize changes your wallpaper, widgets, lock screen and the season.', end: ['Open Customize', function () { LSO.launch('customize') }] },
  ]
  function escape() { if ($('.lp-grid')) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) }

  var hole = null, card, n, timer
  function stop() {
    if (!hole) return
    clearInterval(timer)
    hole.remove()
    card.remove()
    hole = null
    removeEventListener('keydown', keys, true)
    try { localStorage.setItem('ls:toured', '1') } catch (e) { /* storage is off */ }
  }
  function keys(e) { if (e.key === 'Escape' && !$('.lp-grid')) stop() }
  function step(to, back) {
    while (STEPS[to] && STEPS[to].skip && STEPS[to].skip()) to += back ? -1 : 1
    if (!STEPS[to]) return stop()
    n = to
    var s = STEPS[n]
    if (s.before) s.before()
    var next = make('button', { type: 'button', className: 'main', textContent: s.end ? s.end[0] : n ? 'Next' : 'Start Tour', onclick: function () { if (s.end) { stop(); s.end[1]() } else step(n + 1) } })
    card.replaceChildren(make('small', { textContent: (n + 1) + ' of ' + STEPS.length }), make('b', { textContent: s.title }), make('p', { textContent: s.text }), make('div', {}, [
      make('button', { type: 'button', textContent: s.end ? 'Done' : 'Skip', onclick: stop }), n > 0 && make('button', { type: 'button', textContent: 'Back', onclick: function () { step(n - 1, true) } }), next]))
    place()
    next.focus({ preventScroll: true })
  }
  // Follows the target, because the dock and windows move.
  function place() {
    var s = STEPS[n], el = s.at && $(s.at), r = el && el.getBoundingClientRect()
    if (s.go && s.go()) return step(n + 1)
    if (r && !r.width) r = null
    hole.style.cssText = r ? 'left:' + (r.left - 8) + 'px;top:' + (r.top - 6) + 'px;width:' + (r.width + 16) + 'px;height:' + (r.height + 12) + 'px' : 'left:50%;top:50%;width:0;height:0'
    var w = card.offsetWidth, h = card.offsetHeight, x = (innerWidth - w) / 2, y = (innerHeight - h) / 2
    if (r) {
      x = r.left + r.width / 2 - w / 2
      if (r.bottom + h + 24 < innerHeight) y = r.bottom + 18
      else if (r.top - h - 18 > 0) y = r.top - h - 18
      else { x = r.right + 24; y = r.top }
    }
    card.style.left = Math.max(10, Math.min(x, innerWidth - w - 10)) + 'px'
    card.style.top = Math.max(10, Math.min(y, innerHeight - h - 10)) + 'px'
  }
  LSO.tour = function () {
    if (hole) return
    hole = make('div', { className: 'ls-hole' })
    card = make('div', { className: 'ls-tour' })
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-label', 'Tour')
    document.body.append(hole, card)
    addEventListener('keydown', keys, true)
    step(0)
    timer = setInterval(place, 150)
  }
  // Offered once to everyone.
  var toured
  try { toured = localStorage.getItem('ls:toured') } catch (e) { toured = '1' }
  if (!toured) LSO.ready(function () {
    try { localStorage.setItem('ls:toured', '1') } catch (e) { /* storage is off */ }
    LSO.tour()
  })
})()
