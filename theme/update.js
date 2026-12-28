// Tells people when there is a new version, and gets it without them having to clear their browser.
// version.json lists every file with a short fingerprint. `node deploy/version.mjs` rewrites it, and VERSION and FILES here.
;(function () {
  var VERSION = 'b6ee54a'
  var FILES = {"System/Library/Chess/Stockfish.js":"5243fd9b","System/Library/Chess/Stockfish.wasm":"a8fbc05e","System/Library/ExtensionKit/Runtime.js":"26d65e27","System/Library/WebKit/CoreServices.js":"1a772f6c","System/Library/WebKit/WebCore.js":"4a7b6a53","System/Library/WebKit/WebInspector.js":"c2638778","System/Library/WebKit/WebKit.js":"43a287ee","System/Library/WebKit/WebKit.wasm":"c8740c34","apple-touch-icon.png":"c4246f82","assets/AccountSignIn-MwasKcm5.js":"8c2bd5d0","assets/AppStore-dmJDDbgm.js":"db088af6","assets/Calendar-DgmDQPtn.js":"3599ffc6","assets/Camera-CBbGGUq1.js":"c610b396","assets/Chess-CdyOLSrp.css":"4a11b7fb","assets/Chess-YB1MSORZ.js":"af92170e","assets/Claude-CPxKKDiv.js":"0675f0b8","assets/CoreNetwork-mUGU56Gd.js":"78912607","assets/FaceTime-DpTjzVfq.js":"91e8f897","assets/Messages-XOr36T_l.js":"3d5d1aef","assets/MoviePlayer-D-7yP-8s.js":"a9f63598","assets/Movies-DajChdh0.js":"79d6ef39","assets/Music-DL-PpXA5.js":"91ae68ad","assets/Photos-D3FEtDGY.js":"4edb1c33","assets/SafariWindow-CPF9UIZ_.js":"d2916459","assets/Terminal-DDzJWKNf.js":"166c0a79","assets/WebCore-CFkXmdlZ.js":"ee2f5ab9","assets/appstore-CqWMIxmb.png":"ebf20fef","assets/brain.head.profile-B1bHtVOh.svg":"a5ae9524","assets/calendar-hV3WE-00.png":"4f489c73","assets/camera-CrZelIdk.png":"fa9b9306","assets/chess-BVA326Zi.png":"4de351b9","assets/claude-BqjP5GSN.png":"4b9f9eb4","assets/dark-3k-C1eOzwOa.webp":"8aeab6c3","assets/dark-6k-k1C4BHaX.webp":"fcd6365f","assets/doc-DNU38q45.svg":"fab9201c","assets/drive-C_HF9mK3.svg":"3291026e","assets/facetime-DFZoiifv.webp":"49ae6e2d","assets/finder-_O-gMbg1.png":"a507cb7d","assets/folder-download-Brj9pwMO.svg":"64714924","assets/index-Cuvj1ZSJ.js":"c86ef4ff","assets/index-gCD0nqiT.css":"d7b2f8ef","assets/inter-cyrillic-ext-opsz-normal-CfYZpDVp.woff2":"e3a8d2d7","assets/inter-cyrillic-opsz-normal-BFQXbQ-f.woff2":"e1dea13a","assets/inter-greek-ext-opsz-normal-BmPQvyvo.woff2":"e0f32d9e","assets/inter-greek-opsz-normal-BM0NlUE_.woff2":"93c5ac80","assets/inter-latin-ext-opsz-normal-DpK-iCPk.woff2":"5e6d4fe9","assets/inter-latin-opsz-normal-BwkfbSeq.woff2":"2c295d99","assets/inter-vietnamese-opsz-normal-Ci9T9ieq.woff2":"935ab355","assets/launchpad-L4yK1sA2.png":"369be41e","assets/light-3k-BbXVT4H-.webp":"cad8cae8","assets/light-6k-CDBa9CyE.webp":"54b3a0dc","assets/messages-BxblpK5G.webp":"26386c3a","assets/movies-BhvBwC27.png":"45661309","assets/music-s5Rfmyiw.png":"af77d0d3","assets/musicApi-CtUC1fps.js":"7750c238","assets/notes-DyDWxOaT.png":"7fa85c70","assets/photos-CAmWho6n.png":"93ccbeea","assets/proxy-dUHtBMk1.js":"ab9a7b58","assets/rolldown-runtime-CogR6ga-.js":"53a8edb5","assets/safari-CImw1jSS.png":"682f33ec","assets/settings-BJjtnMB_.png":"2215580e","assets/store-BtTUwsmt.js":"6c9ffb23","assets/terminal-BRl0fkEb.svg":"de120d78","assets/trash-Bt3T-1KF.png":"a9e27b1b","assets/trash-full-FwA2DhmN.png":"fa755752","chess/puzzles.json":"a9d7bcf7","favicon.png":"a995afff","fonts/README.md":"a579dc88","fonts/SF-Pro-Italic.woff2":"f24cf8aa","fonts/SF-Pro.woff2":"a8b7328b","games.json":"5ea61ee3","icon-192.png":"1dab0770","icon-512.png":"63318af2","index.html":"62a0a1a1","index.svg":"0d1a42b7","launchd.js":"b9131bc5","manifest.webmanifest":"5d95990e","og.png":"c0e4886a","theme/accounts.js":"b9b3368b","theme/apps.js":"40bfbd61","theme/apps/apps.css":"786d6f37","theme/apps/arcade.js":"646d14f4","theme/apps/canvas.js":"0717ef81","theme/apps/customize.js":"18a4a0a5","theme/apps/hangout.css":"24caca62","theme/apps/hangout.js":"3f288e29","theme/apps/homework.js":"6aebfe10","theme/apps/snake.js":"34586a6c","theme/apps/ui.css":"42037aff","theme/apps/weather.js":"2d1c9a9b","theme/battery.js":"dff54aa7","theme/extras.js":"1613972e","theme/icons/arcade.png":"5c8b0de4","theme/icons/canvas.png":"e12ce9e3","theme/icons/chatgpt.png":"4fae20ea","theme/icons/chess.png":"fbd70be1","theme/icons/customize.png":"fcc059b4","theme/icons/discord.png":"c9c35804","theme/icons/duolingo.png":"7904f9e9","theme/icons/gemini.png":"08a8ebcf","theme/icons/github.png":"49255f31","theme/icons/hangout.png":"c2a38a59","theme/icons/homework.png":"6d3f633e","theme/icons/launcher.png":"9f24edf0","theme/icons/notion.png":"c1104c6b","theme/icons/powerschool.png":"8f953873","theme/icons/reddit.png":"9eeee872","theme/icons/schoology.png":"689af6b1","theme/icons/snake.png":"b5dc71d3","theme/icons/spotify.png":"d435234a","theme/icons/statusapp.png":"106fbece","theme/icons/tiktok.png":"83bb0ee8","theme/icons/twitter.png":"6f6bb2b3","theme/icons/weather.png":"04bc824b","theme/icons/youtube.png":"4fc657e4","theme/logo.png":"9a849e41","theme/seasons.js":"d9b45333","theme/theme.css":"ca551c77","theme/theme.js":"96641234","theme/tour.js":"a8c71f15","theme/wallpaper.jpg":"2dd97e3d"}
  var root = new URL('../', document.currentScript.src).href
  var latest = null, pill = null, working = false
  LSO.version = VERSION

  LSO.checkUpdate = function () {
    return fetch(root + 'version.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw Error('no version file')
      return r.json()
    }).then(function (v) {
      if (!v.version || v.version === VERSION) return false
      if (!latest) LSO.notify('Update Available', 'There’s a new version of LanschoolsucksOS.', 'Update', update)
      latest = v
      place()
      return true
    })
  }
  // Fetches files past the browser's saved copies, which replaces those copies.
  function refresh(names) {
    var self = '', queue = names.slice()
    function next() {
      var name = queue.shift()
      if (!name) return
      return fetch(root + name, { cache: 'reload' }).then(function (r) {
        if (!r.ok) throw Error(name + ' ' + r.status)
        return r.text()
      }).then(function (t) { if (name === 'theme/update.js') self = t }).then(next)
    }
    return Promise.all([next(), next(), next(), next()]).then(function () { return self })
  }
  LSO.update = function (everything) {
    if (working) return Promise.reject(Error('busy'))
    working = true
    return LSO.checkUpdate().then(function () {
      var files = latest ? latest.files : FILES
      return refresh(Object.keys(files).filter(function (f) { return files[f] !== FILES[f] || (everything && !/^(System|chess|fonts)\//.test(f)) }).concat('theme/update.js', 'index.html', 'index.svg'))
    }).then(function (self) {
      // Some hosts pass out the old file for a while after an update.
      if (latest && self.indexOf("VERSION = '" + latest.version + "'") < 0) {
        LSO.notify('Almost Ready', 'The new version is still being sent out. Try again in a little while.')
        return
      }
      location.reload()
    }).finally(function () { working = false; draw() })
  }
  function update() {
    var done = LSO.update()
    draw()
    done.catch(function () { LSO.notify('Update Failed', 'Check your connection and try again.') })
  }
  function draw() {
    if (!pill) return
    pill.textContent = working ? 'Updating…' : 'Update'
    pill.disabled = working
  }
  // A button in the menu bar, for as long as there is something to get.
  function place() {
    var bar = document.querySelector('.mb-right')
    if (!latest || !bar || (pill && pill.parentNode === bar)) return
    pill = pill || Object.assign(document.createElement('button'), { type: 'button', className: 'ls-update', onclick: update })
    draw()
    bar.prepend(pill)
  }
  new MutationObserver(place).observe(document.getElementById('root'), { childList: true, subtree: true })
  function look() { if (!document.hidden) LSO.checkUpdate().catch(function () { /* offline, or a host without the file */ }) }
  setTimeout(look, 5000)
  setInterval(look, 15 * 60000)
})()
