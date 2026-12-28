// Hangout: channels, voice, profiles and roles. The server's side is cloudflare/hangout.js, which decides what is allowed;
// this only hides what someone can't do.
;(function () {
  var LSO = parent.LSO, SERVER = parent.LSO_SERVER, here = document.currentScript.src
  var CAN = { send: 1, voice: 2, locked: 4, messages: 8, members: 16, channels: 32, roles: 64 }
  var ABOUT = { send: 'Send messages and react', voice: 'Join voice channels', locked: 'Write in locked channels', messages: 'Delete messages and see reports', members: 'Time out and ban people', channels: 'Add, change and delete channels', roles: 'Make roles and give them to people' }
  var make = function (tag, props, kids) {
    var el = Object.assign(document.createElement(tag), props)
    if (kids) el.append.apply(el, kids.filter(function (k) { return k != null && k !== false }))
    return el
  }
  var btn = function (text, act, cls, label) {
    var b = make('button', { type: 'button', textContent: text, onclick: act, className: cls || '' })
    if (label) { b.title = label; b.setAttribute('aria-label', label) }
    return b
  }
  ;['ui.css', 'hangout.css'].forEach(function (f) { document.head.append(make('link', { rel: 'stylesheet', href: new URL(f, here).href })) })
  function saved(key, or) { try { return JSON.parse(localStorage.getItem('ls:hangout-' + key)) || or } catch (e) { return or } }
  function save(key, v) { try { localStorage.setItem('ls:hangout-' + key, JSON.stringify(v)) } catch (e) { /* storage is off */ } }
  function token() { try { return localStorage.getItem('browos:cloud-token') } catch (e) { return null } }

  // ---- What the app knows ----
  var ws = null, using = null, calls = {}, count = 0, tries = 0, again = 0
  var me = 0, conn = '', can = 0, emoji = [], channels = [], roles = [], people = {}, online = { here: {}, voice: {} }
  var posts = {}, more = {}, last = {}, read = saved('read', {}), blocked = saved('blocked', []), channel = saved('channel', 0), reply = null, state = saved('state', 'online')
  function person(id) { return people[id] || { id: id, display: 'Someone', username: '', roles: [], bio: '', note: '', color: '' } }
  function is(name) { return (can & CAN[name]) > 0 }
  function top(p) { return p.owner ? Infinity : Math.max.apply(null, [0].concat(roles.filter(function (r) { return p.roles.indexOf(r.id) >= 0 }).map(function (r) { return r.pos }))) }
  function under(p) { return p.id !== me && top(p) < top(person(me)) }
  function tint(p) {
    var r = roles.filter(function (r) { return r.pos && r.color && p.roles.indexOf(r.id) >= 0 })[0]
    return r ? r.color : p.owner ? '#ffd60a' : ''
  }

  // ---- Talking to the server ----
  function ask(op, data) {
    return new Promise(function (ok, no) {
      if (!ws || ws.readyState !== 1) return no(Error('Not connected. Trying again…'))
      calls[++count] = [ok, no]
      ws.send(JSON.stringify(Object.assign({ op: op, id: count }, data)))
    })
  }
  function connect() {
    clearTimeout(again)
    using = token()
    if (!using) return gate('Sign in to chat', 'Hangout uses the same account as Messages. Sign in or make one there, and this opens by itself.', 'Open Messages', function () { parent.document.querySelector('[data-dock-app=messages]').click() })
    if (!me) gate('Hangout', 'Connecting…')
    var s = ws = new WebSocket(SERVER.replace(/^http/, 'ws').replace(/\/$/, '') + '/api/hangout/socket')
    s.onopen = function () { s.send(JSON.stringify({ op: 'hello', token: using, act: activity() })) }
    s.onmessage = function (e) {
      if (s !== ws || e.data === 'pong') return
      var d = JSON.parse(e.data)
      if (d.re) {
        var c = calls[d.re]
        delete calls[d.re]
        if (c) d.error ? c[1](Error(d.error)) : c[0](d.ok)
      } else if (EVENTS[d.ev]) EVENTS[d.ev](d)
    }
    s.onclose = function (e) {
      if (s !== ws) return
      ws = null
      hangUp()
      Object.keys(calls).forEach(function (k) { calls[k][1](Error('The connection was lost.')) })
      calls = {}
      if (e.code >= 4000) { me = 0; return gate('Hangout', e.reason || 'Sign in again.', 'Try Again', connect) }
      if (!me && tries > 1) gate('Can’t reach Hangout', 'It isn’t available on this network right now. The rest of LanschoolsucksOS still works.', 'Try Again', connect)
      else warn('Reconnecting…')
      again = setTimeout(connect, Math.min(30000, 1000 * Math.pow(2, tries++)))
    }
  }
  setInterval(function () {
    if (token() !== using) { // signed in, signed out, or switched accounts
      var old = ws
      ws = null
      hangUp()
      if (old) old.close()
      me = 0
      posts = {}
      connect()
    } else if (ws && ws.readyState === 1) ws.send('ping')
  }, 2500)

  var EVENTS = {
    ready: function (d) {
      tries = 0
      me = d.me; conn = d.conn; can = d.can; emoji = d.emoji; channels = d.channels; roles = d.roles; online = d.online; last = d.last
      people = {}
      d.people.forEach(function (p) { people[p.id] = p })
      posts = {}
      if (!text(channel)) channel = (channels.filter(function (c) { return c.name === 'general' })[0] || channels.filter(function (c) { return c.kind === 'text' })[0]).id
      if (state !== 'online') tellPresence(true)
      frame()
      go(channel)
    },
    person: function (d) { people[d.person.id] = d.person; drawAll() },
    left: function (d) { delete people[d.user]; drawAll() },
    online: function (d) { online = d.online; drawSides(); trackVoice() },
    channels: function (d) { channels = d.channels; if (!text(channel)) go(channels.filter(function (c) { return c.kind === 'text' })[0].id); else drawAll() },
    roles: function (d) { roles = d.roles; can = d.can; d.people.forEach(function (p) { people[p.id] = p }); drawAll(); if (redo) redo() },
    post: function (d) {
      var p = d.post, list = posts[p.channel]
      last[p.channel] = p.id
      if (list) list.push(p)
      if (p.channel === channel) drawPosts(p.user === me)
      if (p.channel === channel && !document.hidden) seen()
      drawChannels()
      if (p.user !== me && blocked.indexOf(p.user) < 0 && state !== 'dnd' && pings(p) && (p.channel !== channel || !LSO.isOpen('hangout') || document.hidden))
        LSO.notify(person(p.user).display + ' in #' + (text(p.channel) || {}).name, p.body.slice(0, 90), 'Open', function () { LSO.launch('hangout'); go(p.channel) })
    },
    edit: function (d) { swap(d.post.channel, d.post.id, d.post) },
    gone: function (d) { swap(d.channel, d.id, null) },
    signal: function (d) { heard(d) },
    unvoice: function () { hangUp(); drawChannels() },
    report: function () { LSO.notify('Hangout', 'Someone reported a message.', 'See Reports', function () { LSO.launch('hangout'); server('Reports') }) },
  }
  function swap(ch, id, post) {
    if (!posts[ch]) return
    posts[ch] = posts[ch].map(function (p) { return p.id === id ? post : p }).filter(Boolean)
    if (ch === channel) drawPosts()
  }
  function text(id) { return channels.filter(function (c) { return c.id === id && c.kind === 'text' })[0] }
  function pings(p) {
    var name = person(me).username
    return (p.reply && p.reply.user === me) || new RegExp('(^|[^\\w@])@' + name.replace(/\./g, '\\.') + '(?![\\w])', 'i').test(p.body)
  }

  // ---- Presence: what this person has open, if they share it ----
  function activity() { return LSO.get('shareActivity') === false ? null : LSO.activity() }
  var told = ''
  function tellPresence(now) {
    var a = activity(), key = JSON.stringify([state, a])
    if (key === told && !now) return
    told = key
    ask('presence', { st: state, act: a }).catch(function () { told = '' })
  }
  setInterval(function () { if (me && ws) tellPresence() }, 5000)
  var VERB = { playing: 'Playing ', listening: 'Listening to ', watching: 'Watching ' }

  // ---- Pieces ----
  function face(p, size, dot) {
    var i = make('i', { className: 'face ' + (size || ''), textContent: p.faced ? '' : (p.display || '?')[0].toUpperCase() })
    if (p.faced) i.style.backgroundImage = 'url("' + SERVER.replace(/\/$/, '') + '/api/hangout/face/' + p.id + '?v=' + p.faced + '")'
    i.style.backgroundColor = p.color || 'hsl(' + (p.id * 67) % 360 + ' 45% 42%)'
    if (dot) i.dataset.st = (online.here[p.id] || {}).st || 'off'
    return i
  }
  function name(p) {
    var b = make('b', { textContent: p.display + (p.owner ? ' 👑' : '') })
    b.style.color = tint(p)
    return b
  }
  function warn(t) { if (note) { note.textContent = t; clearTimeout(warn.t); warn.t = setTimeout(function () { note.textContent = '' }, 6000) } }
  function oops(e) { warn(e.message) }

  // ---- Layout ----
  var side, listBox, callBox, mineBox, head, feed, box, note, replying, folk
  function gate(title, words, label, act) {
    closeDialog()
    document.body.replaceChildren(make('div', { className: 'gate' }, [make('h1', { textContent: title }), make('p', { className: 'dim', textContent: words }), label && btn(label, act, 'main')]))
    note = null
  }
  function frame() {
    side = make('nav')
    listBox = make('div', { className: 'list' })
    callBox = make('div', { className: 'call', hidden: true })
    mineBox = make('div', { className: 'mine' })
    side.append(listBox, callBox, mineBox)
    head = make('header')
    feed = make('div', { className: 'posts' })
    feed.onscroll = function () { if (feed.scrollTop < 60 && more[channel]) older() }
    note = make('div', { className: 'warn bad' })
    note.setAttribute('role', 'status')
    replying = make('div', { className: 'replying', hidden: true })
    box = make('textarea', { maxLength: 2000, rows: 1, onkeydown: function (e) {
      if (e.key === 'Escape' && reply) setReply(null)
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
      e.preventDefault()
      var body = box.value.trim()
      if (!body) return
      var to = reply
      box.value = ''
      setReply(null)
      ask('send', { channel: channel, body: body, reply: to ? to.id : 0 }).catch(function (err) { if (!box.value) box.value = body; oops(err) })
    }, oninput: function () { box.style.height = '42px'; box.style.height = Math.min(140, box.scrollHeight + 2) + 'px' } })
    folk = make('div', { className: 'people' })
    folk.dataset.open = innerWidth > 860
    document.body.replaceChildren(side, make('main', {}, [head, feed, make('div', { className: 'write' }, [note, replying, box])]), folk)
  }
  function drawAll() { if (!me || !note) return; drawSides(); drawHead(); drawPosts() }
  function drawSides() { if (!me || !note) return; drawChannels(); drawMine(); drawPeople() }

  function drawChannels() {
    listBox.replaceChildren()
    ;[['text', 'Text Channels'], ['voice', 'Voice Channels']].forEach(function (k) {
      listBox.append(make('h3', {}, [k[1], is('channels') && btn('+', function () { editChannel({ kind: k[0] }) }, '', 'Add a channel')]))
      channels.filter(function (c) { return c.kind === k[0] }).forEach(function (c) {
        var inside = online.voice[c.id] || []
        var b = make('button', { type: 'button', className: 'chan', onclick: function () { c.kind === 'text' ? go(c.id) : call && call.id === c.id ? null : join(c) } }, [c.kind === 'text' ? '#' : '🔊', make('span', { textContent: c.name }), c.locked ? '🔒' : '', inside.length ? make('small', { textContent: inside.length + '/10' }) : ''])
        b.dataset.on = c.id === channel || !!(call && call.id === c.id)
        b.dataset.new = c.kind === 'text' && c.id !== channel && (last[c.id] || 0) > (read[c.id] || 0)
        listBox.append(b)
        inside.forEach(function (v) {
          var p = person(v.u), row = make('button', { type: 'button', className: 'invoice', onclick: function () { card(p.id) } }, [face(p, 'tiny'), make('span', { textContent: p.display + (v.m ? ' 🔇' : '') })])
          row.dataset.loud = !!(call && call.loud[v.c])
          row.dataset.conn = v.c
          listBox.append(row)
        })
      })
    })
    if (can & (CAN.roles | CAN.channels | CAN.members | CAN.messages)) listBox.append(btn('⚙ Server Settings', function () { server() }, 'chan'))
  }
  function drawMine() {
    var p = person(me), a = (online.here[me] || {}).act
    mineBox.replaceChildren(make('button', { type: 'button', onclick: function () { card(me) } }, [face(p, '', true), make('span', { className: 'who' }, [name(p), make('small', { textContent: a ? VERB[a.kind] + a.name : p.note || '@' + p.username })])]), btn('⚙', edit, 'icon', 'Edit your profile'))
    callBox.hidden = !call
    if (call) callBox.replaceChildren(make('b', { textContent: 'In ' + call.name }), make('div', { className: 'row' }, [call.mic ? btn(call.muted ? 'Unmute' : 'Mute', mute) : make('small', { textContent: 'Listening only' }), btn('Leave', leave, 'danger')]))
  }
  function drawPeople() {
    var groups = {}, order = ['Owner'].concat(roles.filter(function (r) { return r.pos }).map(function (r) { return r.name + '\n' + r.id }), ['Online', 'Offline'])
    Object.keys(people).forEach(function (id) {
      var p = people[id], r = roles.filter(function (r) { return r.pos && p.roles.indexOf(r.id) >= 0 })[0]
      var g = !online.here[id] ? 'Offline' : p.owner ? 'Owner' : r ? r.name + '\n' + r.id : 'Online'
      ;(groups[g] = groups[g] || []).push(p)
    })
    folk.replaceChildren()
    order.forEach(function (g) {
      if (!groups[g]) return
      folk.append(make('h3', { textContent: g.split('\n')[0] + ' — ' + groups[g].length }))
      groups[g].sort(function (a, b) { return a.display.localeCompare(b.display) }).forEach(function (p) {
        var a = (online.here[p.id] || {}).act, under = a ? VERB[a.kind] + a.name : p.note
        folk.append(make('button', { type: 'button', className: 'person' + (g === 'Offline' ? ' off' : ''), onclick: function () { card(p.id) } }, [face(p, '', true), make('span', { className: 'who' }, [name(p), under && make('small', { textContent: under })])]))
      })
    })
  }
  function drawHead() {
    var c = text(channel)
    if (!c) return
    head.replaceChildren(btn('☰', function () { side.dataset.open = side.dataset.open !== 'true' }, 'icon menu', 'Channels'), make('b', { textContent: '# ' + c.name }), c.slow ? make('span', { className: 'tag', textContent: 'Slow mode ' + c.slow + 's' }) : '', make('small', { textContent: c.topic }),
      is('channels') ? btn('Edit', function () { editChannel(c) }) : '', btn('👥', function () { folk.dataset.open = folk.dataset.open !== 'true' }, 'icon', 'Show or hide people'))
    var ok = is('send') && (!c.locked || is('locked'))
    box.disabled = !ok
    box.placeholder = ok ? 'Message #' + c.name : c.locked ? 'Only some roles can write here' : 'You can’t send messages'
    box.setAttribute('aria-label', box.placeholder)
  }

  // ---- Messages ----
  function go(id) {
    channel = id
    save('channel', id)
    setReply(null)
    side.dataset.open = false
    seen()
    drawAll()
    if (posts[id]) return drawPosts(true)
    ask('history', { channel: id }).then(function (h) {
      h.people.forEach(function (p) { if (!people[p.id]) strangers[p.id] = p })
      posts[id] = h.posts
      more[id] = h.more
      if (id === channel) drawPosts(true)
    }).catch(oops)
  }
  var strangers = {}, loading = false
  function older() {
    var id = channel
    if (loading) return
    loading = true
    ask('history', { channel: id, before: posts[id][0].id }).then(function (h) {
      h.people.forEach(function (p) { if (!people[p.id]) strangers[p.id] = p })
      posts[id] = h.posts.concat(posts[id])
      more[id] = h.more
      var from = feed.scrollHeight - feed.scrollTop
      if (id === channel) { drawPosts(); feed.scrollTop = feed.scrollHeight - from }
    }).catch(oops).then(function () { loading = false })
  }
  function seen() { if (last[channel]) { read[channel] = last[channel]; save('read', read) } }
  function setReply(p) {
    reply = p
    replying.hidden = !p
    if (p) { replying.replaceChildren(make('span', { textContent: 'Replying to ' + writer(p.user).display }), btn('×', function () { setReply(null) }, 'icon', 'Cancel reply')); box.focus() }
  }
  function writer(id) { return people[id] || strangers[id] || person(id) }
  // Turns links into links and @names into highlights. Everything else stays plain text.
  function rich(body) {
    var el = make('div', { className: 'text' })
    body.split(/(https?:\/\/[^\s<>"]+|@[A-Za-z0-9_.]{3,20})/).forEach(function (t, i) {
      if (i % 2 === 0) return el.append(t)
      if (t[0] !== '@') return el.append(make('a', { href: t, textContent: t, target: '_blank', rel: 'noopener noreferrer' }))
      var hit = Object.keys(people).filter(function (id) { return people[id].username.toLowerCase() === t.slice(1).toLowerCase() })[0]
      el.append(hit ? make('mark', { textContent: '@' + people[hit].display }) : t)
    })
    return el
  }
  function drawPosts(down) {
    var list = posts[channel], low = down || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80, prev = null, at = feed.scrollTop
    if (!list) return feed.replaceChildren(make('div', { className: 'empty', textContent: 'Loading…' }))
    if (!list.length) return feed.replaceChildren(make('div', { className: 'empty', textContent: 'Nothing here yet. Say hi!' }))
    feed.replaceChildren.apply(feed, list.map(function (p) {
      var w = writer(p.user), hide = blocked.indexOf(p.user) >= 0
      var first = !prev || prev.user !== p.user || p.sent - prev.sent > 300 || p.reply
      prev = p
      var when = new Date(p.sent * 1000), today = LSO.day(when) === LSO.day(new Date())
      var row = make('div', { className: 'post' + (first ? ' first' : '') + (!hide && p.user !== me && pings(p) ? ' ping' : '') })
      if (first) {
        var f = face(w)
        f.onclick = function () { card(p.user) }
        var n = make('button', { type: 'button', className: 'name', textContent: w.display + (w.owner ? ' 👑' : ''), onclick: function () { card(p.user) } })
        n.style.color = tint(w)
        row.append(f, make('div', {}, [p.reply && make('div', { className: 'quote', textContent: p.reply.id ? '↪ ' + writer(p.reply.user).display + ': ' + p.reply.body : '↪ Deleted message' }), n, make('time', { textContent: (today ? '' : when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ') + when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) })]))
      }
      if (hide) { row.append(make('div', { className: 'dim', textContent: 'Message from someone you blocked' })); return row }
      row.append(make('div', {}, [rich(p.body), p.reactions.length ? make('div', { className: 'reacts' }, p.reactions.map(function (r) {
        var b = btn(r.emoji + ' ' + r.users.length, function () { react(p, r.emoji) })
        b.title = r.users.map(function (u) { return writer(u).display }).join(', ')
        b.setAttribute('aria-pressed', r.users.indexOf(me) >= 0)
        return b
      })) : null]))
      var mine = p.user === me
      row.append(make('div', { className: 'tools' }, (is('send') ? emoji.slice(0, 5).map(function (e) { return btn(e, function () { react(p, e) }, '', 'React with ' + e) }).concat(btn('Reply', function () { setReply(p) })) : []).concat(
        mine || (is('messages') && under(w)) ? btn('Delete', function () { ask('delete', { post: p.id }).catch(oops) }, 'danger') : [],
        mine ? [] : btn('Report', function () { ask('report', { post: p.id }).then(function () { warn('Reported. The moderators will see it.') }).catch(oops) }))))
      return row
    }))
    feed.scrollTop = low ? feed.scrollHeight : at
  }
  function react(p, e) { ask('react', { post: p.id, emoji: e }).catch(oops) }

  // ---- Dialogs ----
  var dialog = null, redo = null
  function closeDialog() { if (dialog) { dialog.remove(); dialog = redo = null } }
  function show(kids, wide) {
    var old = dialog
    dialog = make('dialog', { className: wide ? 'wide' : '' }, kids)
    dialog.addEventListener('close', closeDialog)
    dialog.onclick = function (e) { if (e.target === dialog) closeDialog() }
    document.body.append(dialog)
    dialog.showModal()
    if (old) old.remove()
  }
  function problem() { var p = make('small', { className: 'bad' }); p.setAttribute('role', 'alert'); p.fail = function (e) { p.textContent = e.message }; return p }

  function card(id) {
    redo = null
    var p = writer(id), h = online.here[id], bad = problem(), a = h && h.act
    var strip = make('div', { className: 'banner' })
    strip.style.background = p.color || 'linear-gradient(120deg, #3b4a78, #6b4a86)'
    var title = make('h2', { textContent: p.display + (p.owner ? ' 👑' : '') })
    var since = p.since ? new Date(p.since * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : ''
    var mod = []
    if (is('members') && under(p) && people[id]) mod.push(make('div', { className: 'row' }, [
      p.quiet ? btn('End Timeout', function () { ask('timeout', { user: id, minutes: 0 }).then(closeDialog, bad.fail) }) : btn('Time Out 10 Min', function () { ask('timeout', { user: id, minutes: 10 }).then(closeDialog, bad.fail) }),
      !p.quiet && btn('1 Day', function () { ask('timeout', { user: id, minutes: 1440 }).then(closeDialog, bad.fail) }, '', 'Time out for 1 day'),
      sure('Ban', 'Really Ban?', function () { ask('ban', { user: id, on: 1 }).then(closeDialog, bad.fail) }),
    ]))
    var wear = roles.filter(function (r) { return r.pos })
    var give = is('roles') && (id === me || under(p)) && people[id]
    show([strip, make('div', { className: 'body' }, [
      face(p, 'huge', true),
      make('div', {}, [title, make('small', { textContent: '@' + p.username })]),
      p.note && make('p', { textContent: p.note }),
      a && make('div', { className: 'act' }, [make('small', { textContent: VERB[a.kind].trim() }), make('div', { textContent: a.name })]),
      p.bio && make('div', {}, [make('small', { textContent: 'About me' }), make('p', { textContent: p.bio })]),
      make('div', { className: 'roles' }, wear.filter(function (r) { return give && r.pos < top(person(me)) || p.roles.indexOf(r.id) >= 0 }).map(function (r) {
        var on = p.roles.indexOf(r.id) >= 0, el
        if (give && r.pos < top(person(me))) {
          el = btn((on ? '' : '+ ') + r.name, function () { ask('giveRole', { user: id, role: r.id, on: on ? 0 : 1 }).then(function () { var d = dialog; setTimeout(function () { if (d && dialog === d) card(id) }, 60) }, bad.fail) }, 'role', (on ? 'Take away ' : 'Give ') + r.name)
          el.setAttribute('aria-pressed', on)
        } else el = make('span', { className: 'role', textContent: r.name })
        el.style.setProperty('--c', r.color || '#a9b2c3')
        return el
      })),
      since && make('small', { textContent: 'Joined ' + since }),
      id === me ? make('div', { className: 'row' }, [btn('Edit Profile', edit, 'main')]) : make('div', { className: 'row' }, [
        btn('Message', function () { message(p, bad) }, 'main'),
        btn(blocked.indexOf(id) >= 0 ? 'Unblock' : 'Block', function () {
          blocked = blocked.indexOf(id) >= 0 ? blocked.filter(function (b) { return b !== id }) : blocked.concat(id)
          save('blocked', blocked)
          drawPosts()
          volumes()
          card(id)
        }),
      ]),
    ].concat(mod, bad))])
  }
  // A button that asks once more before doing something that can't be undone.
  function sure(label, check, act) {
    var b = btn(label, function () { if (b.textContent === check) return act(); b.textContent = check; setTimeout(function () { b.textContent = label }, 4000) }, 'danger')
    return b
  }
  function message(p, bad) {
    parent.LSO_ACCOUNTS('/api/messages/dm', { method: 'POST', headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' }, body: JSON.stringify({ username: p.username }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw Error(d.error) }) })
      .then(function () { closeDialog(); parent.document.querySelector('[data-dock-app=messages]').click() }).catch(bad.fail)
  }
  function edit() {
    redo = null
    var p = person(me), bad = problem(), pic, preview = make('div', {}, [face(p, 'huge')])
    var display = make('input', { value: p.display, maxLength: 40 }), bio = make('textarea', { value: p.bio, maxLength: 190 }), status = make('input', { value: p.note, maxLength: 60, placeholder: 'What’s up?' })
    var color = make('input', { type: 'color', value: p.color || '#4a5a8c' }), share = make('input', { type: 'checkbox', checked: LSO.get('shareActivity') !== false })
    var how = make('select', {}, [['online', 'Online'], ['idle', 'Idle'], ['dnd', 'Do Not Disturb']].map(function (o) { return make('option', { value: o[0], textContent: o[1] }) }))
    how.value = state
    var file = make('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
      var f = file.files[0]
      if (f) LSO.shrink(f, 160, true).then(function (c) {
        pic = c.toDataURL('image/jpeg', .82)
        var i = make('i', { className: 'face huge' })
        i.style.backgroundImage = 'url(' + pic + ')'
        preview.replaceChildren(i)
      }).catch(function () { bad.fail(Error('That picture could not be opened. Try a JPG or PNG.')) })
    } })
    var field = function (t, el) { return make('label', {}, [t, el]) }
    show([make('div', { className: 'body' }, [
      make('h2', { textContent: 'Your Profile' }),
      make('div', { className: 'row' }, [preview, btn('Change Picture…', function () { file.click() }), file]),
      field('Name', display), field('About me', bio), field('Status', status), field('Show me as', how), field('Profile color', color),
      make('label', { className: 'row' }, [share, 'Show what I’m playing, watching or listening to']),
      make('small', { textContent: 'Everyone in Hangout can see your profile. Don’t put your address, phone number or school on it.' }),
      make('div', { className: 'row' }, [btn('Save', function () {
        var d = { display: display.value, bio: bio.value, note: status.value }
        if (color.value !== (p.color || '#4a5a8c')) d.color = color.value
        if (pic) d.face = pic
        LSO.set({ shareActivity: share.checked })
        state = how.value
        save('state', state)
        tellPresence()
        ask('profile', d).then(closeDialog, bad.fail)
      }, 'main'), btn('Cancel', closeDialog)]), bad,
    ])])
  }
  function editChannel(c) {
    redo = null
    var bad = problem(), title = make('input', { value: c.name || '', maxLength: 30 }), topic = make('input', { value: c.topic || '', maxLength: 120 }), locked = make('input', { type: 'checkbox', checked: !!c.locked })
    var slow = make('select', {}, [[0, 'Off'], [5, '5 seconds'], [15, '15 seconds'], [30, '30 seconds'], [60, '1 minute'], [300, '5 minutes']].map(function (o) { return make('option', { value: o[0], textContent: o[1] }) }))
    slow.value = c.slow || 0
    var written = c.kind === 'text'
    show([make('div', { className: 'body' }, [
      make('h2', { textContent: c.id ? 'Edit Channel' : written ? 'New Text Channel' : 'New Voice Channel' }),
      make('label', {}, ['Name', title]), written && make('label', {}, ['Topic', topic]), written && make('label', {}, ['Slow mode', slow]),
      written && make('label', { className: 'row' }, [locked, 'Locked: only roles with permission can write']),
      make('div', { className: 'row' }, [
        btn('Save', function () { ask('saveChannel', { channel: c.id, kind: c.kind, name: title.value, topic: topic.value, slow: Number(slow.value), locked: locked.checked }).then(closeDialog, bad.fail) }, 'main'),
        c.id && btn('Move Up', function () { ask('moveChannel', { channel: c.id, up: 1 }).catch(bad.fail) }), c.id && btn('Move Down', function () { ask('moveChannel', { channel: c.id }).catch(bad.fail) }),
        c.id && sure('Delete', 'Delete with all its messages?', function () { ask('deleteChannel', { channel: c.id }).then(closeDialog, bad.fail) }),
      ]), bad,
    ])])
    title.focus()
  }
  function editRole(r) {
    redo = null
    var bad = problem(), title = make('input', { value: r.name || '', maxLength: 30, disabled: r.pos === 0 }), color = make('input', { type: 'color', value: r.color || '#5ac8fa' })
    var ticks = Object.keys(CAN).map(function (k) {
      return { bit: CAN[k], box: make('input', { type: 'checkbox', checked: r.id ? (r.perms & CAN[k]) > 0 : CAN[k] < 4, disabled: !(can & CAN[k]) }), text: ABOUT[k] }
    })
    show([make('div', { className: 'body' }, [
      make('h2', { textContent: r.id ? r.name : 'New Role' }),
      r.pos === 0 ? make('small', { textContent: 'Every member has this. It sets what people without a role can do.' }) : make('div', { className: 'row' }, [make('label', { className: 'grow' }, ['Name', title]), make('label', {}, ['Color', color])]),
      make('div', {}, [make('small', { textContent: 'People with this role can:' })].concat(ticks.map(function (t) { return make('label', { className: 'row' }, [t.box, t.text]) }))),
      make('div', { className: 'row' }, [
        btn('Save', function () {
          var perms = ticks.reduce(function (n, t) { return n | (t.box.checked ? t.bit : 0) }, 0)
          ask('saveRole', { role: r.id, name: title.value, color: color.value, perms: perms }).then(function () { server('Roles') }, bad.fail)
        }, 'main'),
        btn('Back', function () { server('Roles') }),
        r.id && r.pos ? sure('Delete', 'Really Delete?', function () { ask('deleteRole', { role: r.id }).then(function () { server('Roles') }, bad.fail) }) : null,
      ]), bad,
    ])])
  }
  function server(tab) {
    var tabs = [is('roles') && 'Roles', is('channels') && 'Channels', is('messages') && 'Reports', is('members') && 'Banned'].filter(Boolean)
    if (!tabs.length) return
    if (tabs.indexOf(tab) < 0) tab = tabs[0]
    var bad = problem(), page = make('div'), mine = top(person(me))
    var row = function (kids) { return make('div', { className: 'line' }, kids) }
    show([make('div', { className: 'body' }, [make('h2', { textContent: 'Server Settings' }), make('div', { className: 'tabs' }, tabs.map(function (t) {
      var b = btn(t, function () { server(t) })
      b.setAttribute('aria-pressed', t === tab)
      return b
    })), page, bad, make('div', { className: 'row' }, [btn('Done', closeDialog)])])], true)
    redo = null
    if (tab === 'Roles') {
      redo = function () { server('Roles') }
      page.append(make('p', { className: 'dim', textContent: 'Higher roles outrank lower ones. To give someone a role, click their name in the people list.' }))
      roles.forEach(function (r) {
        var ok = r.pos < mine, dot = make('span', { className: 'role', textContent: r.name })
        dot.style.setProperty('--c', r.color || '#a9b2c3')
        page.append(row([make('span', {}, [dot]), ok && r.pos ? btn('↑', function () { ask('moveRole', { role: r.id, up: 1 }).catch(bad.fail) }, 'icon', 'Move ' + r.name + ' up') : null, ok && r.pos ? btn('↓', function () { ask('moveRole', { role: r.id }).catch(bad.fail) }, 'icon', 'Move ' + r.name + ' down') : null, ok ? btn('Edit', function () { editRole(r) }) : null]))
      })
      page.append(make('div', { className: 'row' }, [btn('New Role', function () { editRole({}) }, 'main')]))
    } else if (tab === 'Channels') {
      channels.forEach(function (c) { page.append(row([make('span', { textContent: (c.kind === 'text' ? '# ' : '🔊 ') + c.name }), btn('Edit', function () { editChannel(c) })])) })
    } else if (tab === 'Reports') {
      ask('reports').then(function (list) {
        if (!list.length) page.append(make('p', { className: 'dim', textContent: 'No reports.' }))
        list.forEach(function (p) {
          page.append(row([make('span', {}, [make('b', { textContent: writer(p.user).display }), make('small', { textContent: ' in #' + (text(p.channel) || {}).name + ' · ' + p.times + (p.times === 1 ? ' report' : ' reports') }), make('div', { textContent: p.body })]),
            btn('Ignore', function () { ask('dismiss', { post: p.id }).then(function () { server(tab) }, bad.fail) }), btn('Delete', function () { ask('delete', { post: p.id }).then(function () { server(tab) }, bad.fail) }, 'danger')]))
        })
      }).catch(bad.fail)
    } else {
      ask('banned').then(function (list) {
        if (!list.length) page.append(make('p', { className: 'dim', textContent: 'Nobody is banned.' }))
        list.forEach(function (p) { page.append(row([make('span', { textContent: p.display + ' (@' + p.username + ')' }), btn('Unban', function () { ask('ban', { user: p.id, on: 0 }).then(function () { server(tab) }, bad.fail) })])) })
      }).catch(bad.fail)
    }
  }

  // ---- Voice ----
  // Each person connects straight to every other. Whoever joins calls the people already there.
  var call = null, ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }, sound = null
  function join(c) {
    if (!is('voice')) return warn('You can’t join voice channels.')
    if (saved('voice-ok', false)) return enter(c)
    redo = null
    show([make('div', { className: 'body' }, [
      make('h2', { textContent: 'Before you join voice' }),
      make('p', { textContent: 'Anyone in Hangout can join and hear you. Voice connects people’s computers straight to each other, so someone who knows how could see your IP address, which gives a rough idea of where you are.\n\nDon’t share personal information, and leave if anyone makes you uncomfortable. You can block or report people.' }),
      make('div', { className: 'row' }, [btn('Join ' + c.name, function () { save('voice-ok', true); closeDialog(); enter(c) }, 'main'), btn('Not Now', closeDialog)]),
    ])])
  }
  function enter(c) {
    hangUp()
    var mine = call = { id: c.id, name: c.name, peers: {}, loud: {}, muted: false, mic: null, early: {} }
    sound = sound || new AudioContext()
    sound.resume()
    drawSides()
    var mic = navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) : Promise.reject()
    mic.catch(function () { warn('No microphone, so you can only listen.'); return null }).then(function (stream) {
      if (call !== mine) { if (stream) stream.getTracks().forEach(function (t) { t.stop() }); return }
      call.mic = stream
      if (stream) meter(conn, stream)
      return ask('voice', { channel: c.id, muted: !stream }).then(function (r) {
        if (call !== mine) return
        r.others.forEach(function (id) { peer(id, true) })
        drawSides()
      })
    }).catch(function (e) { if (call === mine) hangUp(); oops(e); drawSides() })
  }
  function peer(id, start) {
    var pc = new RTCPeerConnection(ICE), p = call.peers[id] = { pc: pc, wait: [], audio: null, timer: 0 }
    var send = function (data) { ask('signal', { to: id, data: data }).catch(function () { /* they left */ }) }
    if (call.mic) call.mic.getTracks().forEach(function (t) { pc.addTrack(t, call.mic) })
    else if (start) pc.addTransceiver('audio', { direction: 'recvonly' })
    pc.onicecandidate = function (e) { if (e.candidate) send({ ice: e.candidate }) }
    pc.ontrack = function (e) {
      p.audio = p.audio || make('audio', { autoplay: true })
      p.audio.srcObject = e.streams[0] || new MediaStream([e.track])
      p.audio.play().catch(function () { warn('Click anywhere to hear people.'); addEventListener('pointerdown', function () { p.audio.play() }, { once: true }) })
      meter(id, p.audio.srcObject)
      volumes()
    }
    pc.onconnectionstatechange = function () { if (pc.connectionState === 'failed') warn('Couldn’t connect to someone in voice. Their network or yours may block calls.') }
    if (start) pc.createOffer().then(function (o) { return pc.setLocalDescription(o) }).then(function () { send({ sdp: pc.localDescription }) }).catch(oops)
    p.send = send
    return p
  }
  function heard(d) {
    if (!call || !d.data) return
    var p = call.peers[d.from]
    if (d.data.sdp) {
      if (d.data.sdp.type === 'offer') { if (p) p.pc.close(); p = peer(d.from, false) }
      if (!p) return
      p.pc.setRemoteDescription(d.data.sdp).then(function () {
        p.wait.concat((call && call.early[d.from]) || []).forEach(function (i) { p.pc.addIceCandidate(i).catch(function () {}) })
        p.wait = null
        if (d.data.sdp.type === 'offer') return p.pc.createAnswer().then(function (a) { return p.pc.setLocalDescription(a) }).then(function () { p.send({ sdp: p.pc.localDescription }) })
      }).catch(function () { /* they left while connecting */ })
    } else if (d.data.ice) {
      if (!p) (call.early[d.from] = call.early[d.from] || []).push(d.data.ice)
      else if (p.wait) p.wait.push(d.data.ice)
      else p.pc.addIceCandidate(d.data.ice).catch(function () {})
    }
  }
  // Drops people who have left.
  function trackVoice() {
    if (!call) return
    var inside = (online.voice[call.id] || []).map(function (v) { return v.c })
    Object.keys(call.peers).forEach(function (id) { if (inside.indexOf(id) < 0) { call.peers[id].pc.close(); delete call.peers[id] } })
    volumes()
  }
  function volumes() {
    if (!call) return
    ;(online.voice[call.id] || []).forEach(function (v) { var p = call.peers[v.c]; if (p && p.audio) p.audio.muted = blocked.indexOf(v.u) >= 0 })
  }
  // Lights up a face while that person is talking.
  function meter(id, stream) {
    var mine = call, look = sound.createAnalyser(), data = new Uint8Array(4096), quiet = 5
    look.fftSize = 4096 // long enough that nothing falls between two looks
    sound.createMediaStreamSource(stream).connect(look)
    ;(function tick() {
      if (call !== mine || (id !== conn && !call.peers[id])) return
      look.getByteTimeDomainData(data)
      var peak = data.reduce(function (m, v) { return v > m ? v : m }, 0) - 128
      quiet = peak > 10 && !(id === conn && call.muted) ? 0 : quiet + 1
      var loud = quiet < 5
      if (call.loud[id] !== loud) {
        call.loud[id] = loud
        listBox.querySelectorAll('.invoice').forEach(function (r) { if (r.dataset.conn === id) r.dataset.loud = loud })
      }
      setTimeout(tick, 80)
    })()
  }
  function mute() {
    call.muted = !call.muted
    call.mic.getTracks().forEach(function (t) { t.enabled = !call.muted })
    ask('mute', { muted: call.muted }).catch(oops)
    drawMine()
  }
  function leave() { hangUp(); ask('voice', { channel: 0 }).catch(oops); drawSides() }
  function hangUp() {
    if (!call) return
    Object.keys(call.peers).forEach(function (id) { call.peers[id].pc.close() })
    if (call.mic) call.mic.getTracks().forEach(function (t) { t.stop() })
    call = null
    if (note && me) drawMine()
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && me && note) { seen(); drawChannels() } })
  connect()
})()
