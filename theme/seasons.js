// What drifts over the wallpaper, by time of year, and the glow around the edge.
;(function () {
  var html = document.documentElement
  var canvas = document.createElement('canvas'), glow = document.createElement('div')
  canvas.id = 'ls-snow'
  glow.id = 'ls-glow'
  canvas.setAttribute('aria-hidden', 'true')
  var ctx = canvas.getContext('2d'), w, h, last = 0, time = 0, scene, bits = []
  var any = function (a, b) { return a + Math.random() * (b - a) }
  var one = function (list) { return list[Math.floor(Math.random() * list.length)] }

  // The season for a date. New Year's is December 31 and January 1.
  function season(d) {
    var m = d.getMonth(), day = d.getDate()
    if ((m === 11 && day === 31) || (m === 0 && day === 1)) return 'fireworks'
    return m === 11 || m < 2 ? 'snow' : m < 5 ? 'petals' : m < 8 ? 'fireflies' : 'leaves'
  }

  // Each scene: how many pieces, how a piece starts, and how it moves and is drawn.
  function drift(f, step, sway) {
    f.y += f.v * step
    f.x += Math.sin(time + f.d) * sway * step
    f.a += f.spin * step
    if (f.y > h + 20) { f.y = -20; f.x = Math.random() * w }
  }
  function falling(colors, small, large, speed) {
    return function () { return { x: Math.random() * w, y: Math.random() * h, r: any(small, large), v: any(speed, speed * 2.4), d: Math.random() * 90, a: any(0, 6), spin: any(-.03, .03), c: one(colors) } }
  }
  var SCENES = {
    none: { count: 0 },
    snow: {
      count: 90,
      start: falling(['rgba(255,255,255,.75)'], .8, 3, .4),
      draw: function (f, step) {
        drift(f, step, .4)
        ctx.fillStyle = f.c
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill()
      },
    },
    leaves: {
      count: 32,
      start: falling(['#d9480f', '#e8890c', '#b45309', '#c2410c', '#eab308'], 6, 11, .6),
      draw: function (f, step) {
        drift(f, step, 1)
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a)
        ctx.scale(1, .45 + .55 * Math.abs(Math.cos(time + f.d))) // turns over as it falls
        ctx.fillStyle = f.c; ctx.globalAlpha = .85
        ctx.beginPath(); ctx.moveTo(-f.r, 0); ctx.quadraticCurveTo(0, -f.r, f.r, 0); ctx.quadraticCurveTo(0, f.r, -f.r, 0); ctx.fill()
        ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.moveTo(-f.r * 1.3, 0); ctx.lineTo(f.r * .7, 0); ctx.stroke()
        ctx.restore()
      },
    },
    petals: {
      count: 40,
      start: falling(['#fbcfe8', '#f9a8d4', '#fdf2f8'], 4, 7, .4),
      draw: function (f, step) {
        drift(f, step, .9)
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a)
        ctx.fillStyle = f.c; ctx.globalAlpha = .8
        ctx.beginPath(); ctx.ellipse(0, 0, f.r, f.r * .55, 0, 0, 7); ctx.fill()
        ctx.restore()
      },
    },
    fireflies: {
      count: 34,
      start: falling(['#fde68a', '#d9f99d'], 1.5, 2.6, 0),
      draw: function (f, step) {
        f.x += Math.sin(time * 1.3 + f.d) * .7 * step
        f.y += Math.cos(time + f.d * 2) * .5 * step
        ctx.globalAlpha = Math.max(0, Math.sin(time * 2 + f.d)) * .9
        ctx.fillStyle = f.c; ctx.shadowColor = f.c; ctx.shadowBlur = 12
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill()
        ctx.shadowBlur = 0; ctx.globalAlpha = 1
      },
    },
    fireworks: {
      count: 0,
      // Now and then a rocket goes up; when it slows it bursts into sparks.
      each: function (step) {
        if (Math.random() < .035 * step && bits.length < 600) bits.push({ x: any(.12, .88) * w, y: h, vx: any(-.6, .6), vy: -Math.sqrt(any(.5, .85) * h * .16), life: 1, c: one(['#ff5e5b', '#ffd23f', '#4cc9f0', '#b388ff', '#7ae582', '#ffffff']), rocket: true })
        bits.slice().forEach(function (f) {
          if (!f.rocket || f.vy < -.6) return
          f.life = 0
          for (var i = 0, n = 60; i < n; i++) {
            var a = i / n * Math.PI * 2, v = any(1.6, 4.4)
            bits.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: f.c })
          }
        })
        bits = bits.filter(function (f) { return f.life > 0 })
      },
      draw: function (f, step) {
        f.x += f.vx * step
        f.y += f.vy * step
        f.vy += (f.rocket ? .08 : .035) * step
        if (!f.rocket) { f.vx *= .985; f.life -= .011 * step }
        ctx.globalAlpha = Math.max(0, f.life)
        ctx.fillStyle = f.c
        ctx.beginPath(); ctx.arc(f.x, f.y, f.rocket ? 2.2 : 2.8, 0, 7); ctx.fill()
        ctx.globalAlpha = 1
      },
    },
  }
  function choose() {
    var want = LSO.get('season')
    if (want === 'auto') want = season(new Date())
    if (scene === SCENES[want]) return
    scene = SCENES[want] || SCENES.none
    bits = Array.from({ length: scene.count }, scene.start)
  }
  function size() { w = canvas.width = innerWidth; h = canvas.height = innerHeight }
  size()
  addEventListener('resize', size)
  choose()
  LSO.season = season
  LSO.watch(function (c) { if (c.season) choose() })
  setInterval(choose, 60000) // so midnight on New Year's Eve is noticed

  // Off when the system, or Reduce Motion in Settings, or Low Power Mode asks for less movement.
  var calm = matchMedia('(prefers-reduced-motion: reduce)')
  ;(function draw(now) {
    requestAnimationFrame(draw)
    if (now - last < 30) return // about 30fps, to stay light on slow laptops
    var step = Math.min((now - last) / 16.7, 4) || 1
    last = now
    // They live inside the desktop, so windows and the dock stay in front. Put them back if the desktop redraws it.
    var desk = document.querySelector('.desktop')
    if (!desk) return
    if (canvas.parentNode !== desk) desk.append(canvas, glow)
    ctx.clearRect(0, 0, w, h)
    if (calm.matches || html.dataset.motion === 'reduced' || 'lowPower' in html.dataset) return
    time += .01 * step
    if (scene.each) scene.each(step)
    bits.forEach(function (f) { scene.draw(f, step) })
  })(0)
})()
