// Snake, with a leaderboard kept by the accounts server.
;(function () {
  var LSO = parent.LSO, N = 20, PX = 24
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    if (kids) el.append.apply(el, kids)
    return el
  }
  document.head.append(make('link', { rel: 'stylesheet', href: new URL('ui.css', document.currentScript.src).href }), make('style', { textContent:
    'body{display:flex;flex-direction:row;overflow:hidden}.play{flex:1;min-width:0;display:grid;grid-template-rows:auto 1fr;gap:10px;padding:14px}.play .row{justify-content:space-between}' +
    '.board{position:relative;min-height:0;display:grid;place-items:center}canvas{max-width:100%;max-height:100%;border-radius:12px;background:#0b0b0f;box-shadow:0 0 0 1px #ffffff26;touch-action:none}' +
    '.over{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;text-align:center}.over b{font-size:24px}.over>*{text-shadow:0 1px 8px #000}' +
    'aside{width:230px;padding:16px;border-left:1px solid #ffffff1a;overflow:auto}ol{list-style:none;padding:0;margin-top:12px}li{display:flex;gap:9px;padding:6px 8px;border-radius:8px}li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}li.me{background:#0a84ff40}aside p{margin-top:12px}' +
    '@media(max-width:560px){body{flex-direction:column;overflow:auto}aside{width:auto;border:0}}' }))
  var canvas = make('canvas', { width: N * PX, height: N * PX }), ctx = canvas.getContext('2d')
  var points = make('b', { textContent: 'Score 0' }), record = make('small')
  var title = make('b'), hint = make('span', { className: 'dim' }), go = make('button', { type: 'button', className: 'main' }), over = make('div', { className: 'over' }, [title, hint, go])
  var top = make('ol'), note = make('p', { className: 'dim' })
  document.body.append(
    make('div', { className: 'play' }, [make('div', { className: 'row' }, [points, record]), make('div', { className: 'board' }, [canvas, over])]),
    make('aside', {}, [make('h2', { textContent: 'Leaderboard' }), top, note]))

  var best = 0
  try { best = Number(localStorage.getItem('ls:snake')) || 0 } catch (e) { /* storage is off */ }
  var snake, way, turns, food, score, timer = 0, playing = false
  function drawBest() { record.textContent = 'Your best: ' + best }
  drawBest()

  function drop() {
    var free = []
    for (var i = 0; i < N * N; i++) if (!snake.some(function (s) { return s[0] === i % N && s[1] === Math.floor(i / N) })) free.push(i)
    var p = free[Math.floor(Math.random() * free.length)]
    food = free.length ? [p % N, Math.floor(p / N)] : null
  }
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (food) { ctx.fillStyle = '#ff453a'; ctx.beginPath(); ctx.arc((food[0] + .5) * PX, (food[1] + .5) * PX, PX * .38, 0, 7); ctx.fill() }
    snake.forEach(function (s, i) {
      ctx.fillStyle = i ? '#30d158' : '#7dffa0'
      ctx.beginPath(); ctx.roundRect(s[0] * PX + 1, s[1] * PX + 1, PX - 2, PX - 2, 6); ctx.fill()
    })
  }
  function start() {
    snake = [[7, 10], [6, 10], [5, 10]]
    way = [1, 0]
    turns = []
    score = 0
    points.textContent = 'Score 0'
    drop()
    draw()
    run()
  }
  function run() { playing = true; over.hidden = true; clearTimeout(timer); timer = setTimeout(step, 130) }
  function show(t, h, label, act) { playing = false; clearTimeout(timer); title.textContent = t; hint.textContent = h; go.textContent = label; go.onclick = act; over.hidden = false; go.focus() }
  function step() {
    if (turns.length) way = turns.shift()
    var head = [snake[0][0] + way[0], snake[0][1] + way[1]], ate = food && head[0] === food[0] && head[1] === food[1]
    var body = ate ? snake : snake.slice(0, -1) // the tail moves out of the way
    if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || body.some(function (s) { return s[0] === head[0] && s[1] === head[1] })) return end('Game Over')
    snake = [head].concat(body)
    if (ate) { score++; points.textContent = 'Score ' + score; drop() }
    draw()
    if (!food) return end('You Win!')
    timer = setTimeout(step, Math.max(62, 130 - score * 1.6))
  }
  function end(text) {
    var fresh = score > best
    if (fresh) { best = score; try { localStorage.setItem('ls:snake', best) } catch (e) { /* storage is off */ } drawBest() }
    show(text, (fresh ? 'New best: ' : 'Score: ') + score, 'Play Again', start)
    scores(score || undefined)
  }
  function turn(x, y) {
    var last = turns[turns.length - 1] || way
    if (playing && turns.length < 3 && last[0] !== x && last[1] !== y) turns.push([x, y]) // never straight back
  }
  var KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }
  addEventListener('keydown', function (e) {
    var k = KEYS[e.key] || KEYS[e.key.toLowerCase()]
    if (k) { e.preventDefault(); turn(k[0], k[1]) }
    else if (e.key === ' ' && playing) { e.preventDefault(); pause() }
  })
  function pause() { if (playing) show('Paused', '', 'Resume', run) }
  addEventListener('blur', pause)
  var from
  canvas.addEventListener('pointerdown', function (e) { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointermove', function (e) {
    if (!from) return
    var x = e.clientX - from[0], y = e.clientY - from[1]
    if (Math.max(Math.abs(x), Math.abs(y)) < 24) return
    Math.abs(x) > Math.abs(y) ? turn(Math.sign(x), 0) : turn(0, Math.sign(y))
    from = [e.clientX, e.clientY]
  })
  canvas.addEventListener('pointerup', function () { from = null })

  // ---- Leaderboard ----
  // Asks for the list, sending a score first if there is one.
  function scores(send) {
    var token
    try { token = localStorage.getItem('browos:cloud-token') } catch (e) { /* storage is off */ }
    if (!token) { note.textContent = 'Sign in with the Messages app to put your scores here.'; return }
    parent.LSO_ACCOUNTS('/api/scores/snake', {
      method: send ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: send ? JSON.stringify({ score: send }) : undefined,
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d } }) }).then(function (r) {
      if (!r.ok) { note.textContent = r.status === 401 ? 'Sign in with the Messages app to put your scores here.' : r.d.error; return }
      top.replaceChildren.apply(top, r.d.top.map(function (p, i) {
        return make('li', { className: p.me ? 'me' : '', title: p.username }, [make('small', { textContent: i + 1 }), make('span', { textContent: p.display }), make('b', { textContent: p.score })])
      }))
      note.textContent = r.d.top.length ? '' : 'No scores yet. Be the first!'
      // A best score from before signing in, or from a time the server couldn't be reached.
      if (!send && best > r.d.best) scores(best)
    }).catch(function () { note.textContent = 'The leaderboard isn’t available on this network. You can still play.' })
  }
  snake = [[7, 10], [6, 10], [5, 10]]
  draw()
  show('Snake', 'Arrow keys or WASD to turn, Space to pause. You can swipe too.', 'Play', start)
  scores()
})()
