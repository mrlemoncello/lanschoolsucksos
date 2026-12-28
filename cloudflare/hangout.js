// The Hangout app's server: text and voice channels, profiles, who is online and doing what, and roles.
// Each open copy of the app keeps one WebSocket. What a socket needs to remember is attached to it, because Cloudflare
// puts the whole object to sleep between messages and only the attachments and the database survive that.

// What a role can allow. The owner can do everything.
export const CAN = {
  send: 1, // write messages
  voice: 2, // join voice channels
  locked: 4, // write in locked channels
  messages: 8, // delete anyone's messages, see reports, ignore slow mode
  members: 16, // time out and ban
  channels: 32, // add, change and delete channels
  roles: 64, // make roles and give them out
}
const ALL = 127
const PEOPLE_IN_VOICE = 10
const KEEP_POSTS = 5000 // in each channel
const PAGE = 50
const EMOJI = ['👍', '❤️', '😂', '🔥', '💀', '😮', '😢', '🎉']

class Refused extends Error {}
const no = (message) => { throw new Refused(message) }
const now = () => Math.floor(Date.now() / 1000)
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const int = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0)

export class Hangout {
  // `accounts` is the accounts server, which has the database, the users and the sign-ins.
  constructor(accounts, ctx) {
    this.a = accounts
    this.ctx = ctx
    this.sql = ctx.storage.sql
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS h_people (user INTEGER PRIMARY KEY, bio TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', face BLOB, faced INTEGER NOT NULL DEFAULT 0, quiet INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS h_channels (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL, slow INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS h_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, color TEXT NOT NULL, pos INTEGER NOT NULL, perms INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS h_has (user INTEGER NOT NULL, role INTEGER NOT NULL, PRIMARY KEY (user, role)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS h_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, channel INTEGER NOT NULL, user INTEGER NOT NULL, body TEXT NOT NULL, sent INTEGER NOT NULL, reply INTEGER NOT NULL DEFAULT 0, reactions TEXT NOT NULL DEFAULT '[]');
      CREATE INDEX IF NOT EXISTS h_posts_channel ON h_posts (channel, id);
      CREATE TABLE IF NOT EXISTS h_reports (post INTEGER NOT NULL, user INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (post, user)) WITHOUT ROWID;
    `)
    // The first role, at position 0, is the one everyone has.
    if (!this.a.row('SELECT id FROM h_roles LIMIT 1')) {
      this.sql.exec("INSERT INTO h_roles (name, color, pos, perms) VALUES ('Everyone', '', 0, ?), ('Moderator', '#f0883e', 1, ?)", CAN.send | CAN.voice, CAN.send | CAN.voice | CAN.locked | CAN.messages | CAN.members)
      const add = (kind, name, topic, locked) => this.sql.exec('INSERT INTO h_channels (kind, name, topic, pos, locked) VALUES (?, ?, ?, (SELECT COUNT(*) FROM h_channels), ?)', kind, name, topic, locked)
      add('text', 'rules', 'Be kind. Don’t share personal information.', 1)
      add('text', 'announcements', 'News about the site', 1)
      add('text', 'general', 'Chat, hang out and have fun', 0)
      add('text', 'music', 'What are you listening to?', 0)
      add('text', 'games', 'Snake scores, chess and everything else', 0)
      add('voice', 'Lounge', '', 0)
      add('voice', 'Gaming', '', 0)
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  // ---- Requests that aren't on a socket: opening one, and profile pictures ----

  async request(c) {
    if (c.at('GET', 'socket')) {
      if (c.request.headers.get('upgrade') !== 'websocket') return null
      this.a.limit('socket:' + c.ip, 400, 60) // a whole school can share one address
      for (const ws of this.ctx.getWebSockets()) { const o = ws.deserializeAttachment(); if (!o?.u && Date.now() - (o?.at ?? 0) > 30000) ws.close(4001, 'Sign in first.') }
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server)
      server.serializeAttachment({ u: 0, at: Date.now() })
      return new Response(null, { status: 101, webSocket: client })
    }
    if (c.at('GET', 'face', '#')) {
      const r = this.a.row('SELECT face FROM h_people WHERE user = ? AND face IS NOT NULL', Number(c.path[1]))
      return r && new Response(r.face, { headers: { 'access-control-allow-origin': '*', 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'public, max-age=604800, immutable' } })
    }
    return null
  }

  // ---- Sockets ----

  // Every signed-in socket, with what is attached to it.
  sockets() {
    const list = []
    for (const ws of this.ctx.getWebSockets()) {
      const s = ws.deserializeAttachment()
      if (s?.u && ws.readyState === 1) list.push([ws, s])
    }
    return list
  }
  tell(ws, data) { try { ws.send(JSON.stringify(data)) } catch { /* it is closing */ } }
  all(data, except) {
    const text = JSON.stringify(data)
    for (const [ws] of this.sockets()) if (ws !== except) try { ws.send(text) } catch { /* it is closing */ }
  }

  async message(ws, raw) {
    let m
    try {
      if (typeof raw !== 'string' || raw.length > 120000) no('That is too large.')
      m = JSON.parse(raw)
      const s = ws.deserializeAttachment() ?? { u: 0 }
      if (m?.op === 'hello' && !s.u) return await this.hello(ws, m)
      if (!s.u) return ws.close(4001, 'Sign in first.')
      const me = this.a.row('SELECT * FROM users WHERE id = ?', s.u)
      if (!me || me.banned) return ws.close(4003, 'This account has been banned.')
      const act = Object.hasOwn(ACTIONS, m?.op) ? ACTIONS[m.op] : no('That request was not understood.')
      this.a.limit('hangout:' + me.id, 240, 60, 'You’re doing that too fast.')
      const answer = act.call(this, me, m, ws, s)
      this.tell(ws, { re: m.id, ok: answer ?? true })
    } catch (e) {
      // `status` marks the accounts server's own refusals.
      if (!(e instanceof Refused) && !e.status && !(e instanceof SyntaxError)) console.error(e)
      this.tell(ws, { re: m?.id, error: e instanceof Refused || e.status ? e.message : 'Something went wrong on the server.' })
    }
  }

  async hello(ws, m) {
    const token = /^[0-9a-f]{64}$/.test(m.token) ? m.token : null
    const user = token && await this.a.whose(token)
    if (!user) return ws.close(4001, 'Sign in first.')
    if (this.sockets().filter(([, s]) => s.u === user.id).length >= 6) return ws.close(4008, 'Hangout is open in too many places.')
    this.sql.exec('INSERT INTO h_people (user, seen) VALUES (?1, ?2) ON CONFLICT (user) DO UPDATE SET seen = ?2', user.id, now())
    const s = { u: user.id, c: crypto.randomUUID(), st: 'online', act: this.activity(m.act), v: 0, m: 0 }
    ws.serializeAttachment(s)
    const { can } = this.rank(user)
    this.tell(ws, {
      ev: 'ready', me: user.id, conn: s.c, can, channels: this.channels(), roles: this.roles(), people: this.people(), online: this.online(),
      emoji: EMOJI, last: Object.fromEntries(this.a.all('SELECT channel, MAX(id) AS id FROM h_posts GROUP BY channel').map((r) => [r.channel, r.id])),
    })
    this.all({ ev: 'person', person: this.person(user.id) }, ws)
    this.sync(ws)
  }

  closed(ws) {
    const s = ws.deserializeAttachment()
    if (!s?.u) return
    ws.serializeAttachment({ u: 0 })
    this.sql.exec('UPDATE h_people SET seen = ? WHERE user = ?', now(), s.u)
    this.sync()
  }

  // Closes everything a person has open: they were banned, or signed out everywhere.
  drop(user, reason) {
    for (const [ws, s] of this.sockets()) if (s.u === user) { this.closed(ws); ws.close(4001, reason) }
  }

  // ---- What everyone sees ----

  channels() { return this.a.all('SELECT * FROM h_channels ORDER BY pos, id') }
  roles() { return this.a.all('SELECT * FROM h_roles ORDER BY pos DESC, id') }
  shape(r) {
    return { id: r.id, username: r.username, display: r.display, owner: r.role === 'owner', bio: r.bio, note: r.note, color: r.color, faced: r.faced, quiet: r.quiet > now() ? r.quiet : 0, seen: r.seen, since: r.created, roles: r.roles ? r.roles.split(',').map(Number) : [] }
  }
  // `where` is always one of the fixed texts below.
  select(where, ...values) {
    return this.a.all('SELECT u.id, u.username, u.display, u.role, u.created, p.bio, p.note, p.color, p.faced, p.quiet, p.seen, (SELECT GROUP_CONCAT(role) FROM h_has WHERE user = u.id) AS roles FROM h_people p JOIN users u ON u.id = p.user ' + where, ...values).map((r) => this.shape(r))
  }
  people() { return this.select('WHERE u.banned = 0 ORDER BY p.seen DESC LIMIT 500') }
  person(id) { return this.select('WHERE u.id = ?', id)[0] }
  // Who is here, what they're doing, and who is in which voice channel.
  online() {
    const here = {}, voice = {}
    for (const [, s] of this.sockets()) {
      const old = here[s.u]
      if (!old || (s.act && !old.act) || (old.st === 'idle' && s.st !== 'idle')) here[s.u] = { st: s.st, act: s.act ?? old?.act ?? null }
      if (s.v) (voice[s.v] ??= []).push({ c: s.c, u: s.u, m: s.m })
    }
    return { here, voice }
  }
  sync(except) { this.all({ ev: 'online', online: this.online() }, except) }

  activity(a) {
    const kind = ['playing', 'listening', 'watching'].includes(a?.kind) ? a.kind : null
    const name = str(a?.name, 80)
    return kind && name ? { kind, name } : null
  }

  // ---- Permissions ----

  // What someone can do, and how high their highest role is.
  rank(user) {
    if (user.role === 'owner') return { can: ALL, top: Infinity }
    const mine = this.a.all('SELECT r.pos, r.perms FROM h_roles r WHERE r.pos = 0 OR r.id IN (SELECT role FROM h_has WHERE user = ?)', user.id)
    return { can: mine.reduce((all, r) => all | r.perms, 0), top: Math.max(0, ...mine.map((r) => r.pos)) }
  }
  need(me, bit) {
    const r = this.rank(me)
    return r.can & bit ? r : no('You don’t have permission to do that.')
  }
  // Someone this person outranks. Nobody can act on themselves, an equal, or the owner.
  below(top, me, id) {
    const u = this.a.row('SELECT * FROM users WHERE id = ?', int(id)) ?? no('That person is gone.')
    if (u.id === me.id) no('You can’t do that to yourself.')
    if (this.rank(u).top >= top) no('You can only do that to people with a lower role than yours.')
    return u
  }
  talking(me) {
    const until = this.a.row('SELECT quiet FROM h_people WHERE user = ?', me.id)?.quiet ?? 0
    if (until > now()) no('You’re timed out for ' + Math.ceil((until - now()) / 60) + ' more min.')
  }
  channel(id) { return this.a.row('SELECT * FROM h_channels WHERE id = ?', int(id)) ?? no('That channel is gone.') }
  post(id) { return this.a.row('SELECT * FROM h_posts WHERE id = ?', int(id)) ?? no('That message is gone.') }

  // Roles changed, so tell each person what they can do now, and take them out of voice if that is no longer allowed.
  changed() {
    for (const [ws, s] of this.sockets()) {
      const u = this.a.row('SELECT * FROM users WHERE id = ?', s.u)
      const { can } = this.rank(u)
      if (s.v && !(can & CAN.voice)) this.unvoice(ws, s)
      this.tell(ws, { ev: 'roles', roles: this.roles(), people: this.people(), can })
    }
    this.sync()
  }
  unvoice(ws, s) {
    s.v = 0
    ws.serializeAttachment(s)
    this.tell(ws, { ev: 'unvoice' })
  }

  view(p) {
    const r = p.reply ? this.a.row('SELECT id, user, body FROM h_posts WHERE id = ?', p.reply) : null
    return { id: p.id, channel: p.channel, user: p.user, body: p.body, sent: p.sent, reply: p.reply ? (r ? { id: r.id, user: r.user, body: r.body.slice(0, 120) } : { id: 0 }) : null, reactions: JSON.parse(p.reactions) }
  }
}

// Each thing the app can ask for. `me` is the person's row in users; `s` is what is attached to their socket.
const ACTIONS = {
  history(me, m) {
    const c = this.channel(m.channel)
    const list = this.a.all('SELECT * FROM h_posts WHERE channel = ? AND id < ? ORDER BY id DESC LIMIT ?', c.id, int(m.before) || Number.MAX_SAFE_INTEGER, PAGE).reverse()
    // Writers who are not in the app's list of people, such as anyone since banned.
    const ids = [...new Set(list.map((p) => p.user))]
    return { posts: list.map((p) => this.view(p)), people: ids.map((id) => this.person(id)).filter(Boolean), more: list.length === PAGE }
  },

  send(me, m) {
    const c = this.channel(m.channel)
    if (c.kind !== 'text') no('That is a voice channel.')
    const { can } = this.need(me, CAN.send)
    this.talking(me)
    if (c.locked && !(can & CAN.locked)) no('This channel is locked.')
    const body = str(m.body, 2000)
    if (!body) no('Write something first.')
    if (c.slow && !(can & CAN.messages)) {
      const last = this.a.row('SELECT MAX(sent) AS t FROM h_posts WHERE channel = ? AND user = ?', c.id, me.id).t ?? 0
      const wait = last + c.slow - now()
      if (wait > 0) no('Slow mode is on. Wait ' + wait + ' s.')
    }
    this.a.limit('hangout-send:' + me.id, 8, 8, 'You’re sending messages too fast.')
    const reply = int(m.reply) && this.a.row('SELECT id FROM h_posts WHERE id = ? AND channel = ?', int(m.reply), c.id)?.id
    const p = this.a.row('INSERT INTO h_posts (channel, user, body, sent, reply) VALUES (?, ?, ?, ?, ?) RETURNING *', c.id, me.id, body, now(), reply || 0)
    if (p.id % 100 === 0) this.sql.exec('DELETE FROM h_posts WHERE channel = ?1 AND id <= (SELECT id FROM h_posts WHERE channel = ?1 ORDER BY id DESC LIMIT 1 OFFSET ?2)', c.id, KEEP_POSTS)
    this.all({ ev: 'post', post: this.view(p) })
  },

  delete(me, m) {
    const p = this.post(m.post)
    if (p.user !== me.id) {
      const { top } = this.need(me, CAN.messages)
      const writer = this.a.row('SELECT * FROM users WHERE id = ?', p.user)
      if (writer && this.rank(writer).top >= top) no('You can only delete messages from people with a lower role than yours.')
    }
    this.sql.exec('DELETE FROM h_posts WHERE id = ?', p.id)
    this.sql.exec('DELETE FROM h_reports WHERE post = ?', p.id)
    this.all({ ev: 'gone', id: p.id, channel: p.channel })
  },

  react(me, m) {
    const p = this.post(m.post)
    this.need(me, CAN.send)
    this.talking(me)
    if (!EMOJI.includes(m.emoji)) no('That reaction can’t be used.')
    const list = JSON.parse(p.reactions)
    const r = list.find((x) => x.emoji === m.emoji)
    if (!r) list.push({ emoji: m.emoji, users: [me.id] })
    else if (r.users.includes(me.id)) r.users = r.users.filter((u) => u !== me.id)
    else r.users.push(me.id)
    p.reactions = JSON.stringify(list.filter((x) => x.users.length))
    this.sql.exec('UPDATE h_posts SET reactions = ? WHERE id = ?', p.reactions, p.id)
    this.all({ ev: 'edit', post: this.view(p) })
  },

  profile(me, m) {
    this.a.limit('hangout-profile:' + me.id, 12, 60)
    if ('display' in m) {
      const name = str(m.display, 40)
      if (!name) no('Your name can’t be empty.')
      this.sql.exec('UPDATE users SET display = ? WHERE id = ?', name, me.id)
      this.a.forget()
    }
    if ('bio' in m) this.sql.exec('UPDATE h_people SET bio = ? WHERE user = ?', str(m.bio, 190), me.id)
    if ('note' in m) this.sql.exec('UPDATE h_people SET note = ? WHERE user = ?', str(m.note, 60), me.id)
    if ('color' in m) this.sql.exec('UPDATE h_people SET color = ? WHERE user = ?', /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '', me.id)
    if ('face' in m) {
      let bytes = null
      if (m.face) {
        const text = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]{100,90000})$/.exec(m.face)?.[1] ?? no('That picture can’t be used.')
        bytes = Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0))
        if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) no('That picture can’t be used.')
      }
      this.sql.exec('UPDATE h_people SET face = ?, faced = ? WHERE user = ?', bytes, bytes ? Date.now() : 0, me.id)
    }
    this.all({ ev: 'person', person: this.person(me.id) })
  },

  presence(me, m, ws, s) {
    s.st = ['online', 'idle', 'dnd'].includes(m.st) ? m.st : 'online'
    s.act = this.activity(m.act)
    ws.serializeAttachment(s)
    this.sync()
  },

  // ---- Voice: the sound goes straight between browsers; this only introduces them to each other ----

  voice(me, m, ws, s) {
    const id = int(m.channel)
    let others = []
    if (id) {
      const c = this.channel(id)
      if (c.kind !== 'voice') no('That is a text channel.')
      this.need(me, CAN.voice)
      this.talking(me)
      // Only one voice channel at a time, even with the app open twice.
      for (const [w, o] of this.sockets()) if (o.u === me.id && o.v && w !== ws) this.unvoice(w, o)
      others = this.sockets().filter(([w, o]) => o.v === id && w !== ws).map(([, o]) => o.c)
      if (others.length >= PEOPLE_IN_VOICE) no('That channel is full.')
    }
    s.v = id
    s.m = m.muted ? 1 : 0
    ws.serializeAttachment(s)
    this.sync()
    return { others }
  },
  mute(me, m, ws, s) {
    s.m = m.muted ? 1 : 0
    ws.serializeAttachment(s)
    this.sync()
  },
  signal(me, m, ws, s) {
    const to = this.sockets().find(([, o]) => o.c === m.to && o.v && o.v === s.v)
    if (!s.v || !to || JSON.stringify(m.data ?? null).length > 60000) return
    this.tell(to[0], { ev: 'signal', from: s.c, user: me.id, data: m.data })
  },

  // ---- Channels ----

  saveChannel(me, m) {
    this.need(me, CAN.channels)
    const kind = m.kind === 'voice' ? 'voice' : 'text'
    const name = kind === 'text' ? str(m.name, 30).toLowerCase().replace(/\s+/g, '-') : str(m.name, 30)
    if (!name) no('Give the channel a name.')
    const slow = Math.min(3600, int(m.slow)), locked = m.locked ? 1 : 0
    if (m.channel) this.sql.exec('UPDATE h_channels SET name = ?, topic = ?, slow = ?, locked = ? WHERE id = ?', name, str(m.topic, 120), slow, locked, this.channel(m.channel).id)
    else {
      if (this.channels().length >= 50) no('There can be up to 50 channels.')
      this.sql.exec('INSERT INTO h_channels (kind, name, topic, pos, slow, locked) VALUES (?, ?, ?, (SELECT COALESCE(MAX(pos), 0) + 1 FROM h_channels), ?, ?)', kind, name, str(m.topic, 120), slow, locked)
    }
    this.all({ ev: 'channels', channels: this.channels() })
  },
  deleteChannel(me, m) {
    this.need(me, CAN.channels)
    const c = this.channel(m.channel)
    if (c.kind === 'text' && this.channels().filter((x) => x.kind === 'text').length === 1) no('Keep at least one text channel.')
    for (const [ws, s] of this.sockets()) if (s.v === c.id) this.unvoice(ws, s)
    this.sql.exec('DELETE FROM h_reports WHERE post IN (SELECT id FROM h_posts WHERE channel = ?)', c.id)
    this.sql.exec('DELETE FROM h_posts WHERE channel = ?', c.id)
    this.sql.exec('DELETE FROM h_channels WHERE id = ?', c.id)
    this.all({ ev: 'channels', channels: this.channels() })
    this.sync()
  },
  moveChannel(me, m) {
    this.need(me, CAN.channels)
    const c = this.channel(m.channel)
    const list = this.channels()
    const same = list.filter((x) => x.kind === c.kind)
    const other = same[same.findIndex((x) => x.id === c.id) + (m.up ? -1 : 1)]
    if (!other) return
    const order = list.map((x) => (x.id === c.id ? other.id : x.id === other.id ? c.id : x.id))
    order.forEach((id, i) => this.sql.exec('UPDATE h_channels SET pos = ? WHERE id = ?', i, id))
    this.all({ ev: 'channels', channels: this.channels() })
  },

  // ---- Roles. People can only touch roles under their own highest one, and can't give what they don't have. ----

  saveRole(me, m) {
    const { can, top } = this.need(me, CAN.roles)
    const name = str(m.name, 30)
    if (!name) no('Give the role a name.')
    const color = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : ''
    const perms = int(m.perms) & ALL
    if (m.role) {
      const r = this.a.row('SELECT * FROM h_roles WHERE id = ?', int(m.role)) ?? no('That role is gone.')
      if (r.pos >= top) no('That role isn’t under yours.')
      if ((perms ^ r.perms) & ~can) no('You can only change permissions you have yourself.')
      this.sql.exec('UPDATE h_roles SET name = ?, color = ?, perms = ? WHERE id = ?', r.pos ? name : r.name, r.pos ? color : '', perms, r.id)
    } else {
      if (perms & ~can) no('You can only give permissions you have yourself.')
      if (this.roles().length >= 30) no('There can be up to 30 roles.')
      // New roles start at the bottom, just above Everyone.
      this.sql.exec('UPDATE h_roles SET pos = pos + 1 WHERE pos > 0')
      this.sql.exec('INSERT INTO h_roles (name, color, pos, perms) VALUES (?, ?, 1, ?)', name, color, perms)
    }
    this.changed()
  },
  deleteRole(me, m) {
    const { top } = this.need(me, CAN.roles)
    const r = this.a.row('SELECT * FROM h_roles WHERE id = ?', int(m.role)) ?? no('That role is gone.')
    if (!r.pos) no('Everyone has that role, so it can’t be deleted.')
    if (r.pos >= top) no('That role isn’t under yours.')
    this.sql.exec('DELETE FROM h_has WHERE role = ?', r.id)
    this.sql.exec('DELETE FROM h_roles WHERE id = ?', r.id)
    this.changed()
  },
  moveRole(me, m) {
    const { top } = this.need(me, CAN.roles)
    const r = this.a.row('SELECT * FROM h_roles WHERE id = ?', int(m.role)) ?? no('That role is gone.')
    const other = m.up ? this.a.row('SELECT * FROM h_roles WHERE pos > ? ORDER BY pos LIMIT 1', r.pos) : this.a.row('SELECT * FROM h_roles WHERE pos < ? AND pos > 0 ORDER BY pos DESC LIMIT 1', r.pos)
    if (!r.pos || !other) return
    if (r.pos >= top || other.pos >= top) no('That role isn’t under yours.')
    this.sql.exec('UPDATE h_roles SET pos = ? WHERE id = ?', other.pos, r.id)
    this.sql.exec('UPDATE h_roles SET pos = ? WHERE id = ?', r.pos, other.id)
    this.changed()
  },
  giveRole(me, m) {
    const { top } = this.need(me, CAN.roles)
    const r = this.a.row('SELECT * FROM h_roles WHERE id = ? AND pos > 0', int(m.role)) ?? no('That role is gone.')
    if (r.pos >= top) no('That role isn’t under yours.')
    // People can wear a lower role themselves, but only give roles to those under them.
    const u = int(m.user) === me.id ? me : this.below(top, me, m.user)
    if (m.on) this.sql.exec('INSERT OR IGNORE INTO h_has VALUES (?, ?)', u.id, r.id)
    else this.sql.exec('DELETE FROM h_has WHERE user = ? AND role = ?', u.id, r.id)
    this.changed()
  },

  // ---- Moderation ----

  timeout(me, m) {
    const u = this.below(this.need(me, CAN.members).top, me, m.user)
    const minutes = Math.min(10080, int(m.minutes))
    this.sql.exec('UPDATE h_people SET quiet = ? WHERE user = ?', minutes ? now() + minutes * 60 : 0, u.id)
    if (minutes) for (const [ws, s] of this.sockets()) if (s.u === u.id && s.v) this.unvoice(ws, s)
    this.all({ ev: 'person', person: this.person(u.id) })
    this.sync()
  },
  ban(me, m) {
    const u = this.below(this.need(me, CAN.members).top, me, m.user)
    this.sql.exec('UPDATE users SET banned = ? WHERE id = ?', m.on ? 1 : 0, u.id)
    if (m.on) {
      this.a.signOutEverywhere(u.id, 'This account has been banned.')
      this.all({ ev: 'left', user: u.id })
    }
  },
  banned(me) {
    this.need(me, CAN.members)
    return this.a.all('SELECT id, username, display FROM users WHERE banned = 1 ORDER BY display LIMIT 200')
  },
  report(me, m) {
    const p = this.post(m.post)
    this.a.limit('report:' + me.id, 10, 600)
    this.sql.exec('INSERT OR IGNORE INTO h_reports VALUES (?, ?, ?)', p.id, me.id, now())
    for (const [ws, s] of this.sockets()) if (this.rank(this.a.row('SELECT * FROM users WHERE id = ?', s.u)).can & CAN.messages) this.tell(ws, { ev: 'report' })
  },
  reports(me) {
    this.need(me, CAN.messages)
    return this.a.all('SELECT p.*, COUNT(*) AS times FROM h_reports r JOIN h_posts p ON p.id = r.post GROUP BY p.id ORDER BY MAX(r.at) DESC LIMIT 100').map((p) => ({ ...this.view(p), times: p.times }))
  },
  dismiss(me, m) {
    this.need(me, CAN.messages)
    this.sql.exec('DELETE FROM h_reports WHERE post = ?', int(m.post))
  },
}
