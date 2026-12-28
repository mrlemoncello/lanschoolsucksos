# LanschoolsucksOS

A desktop that runs in the browser.

Changes to the built apps in `assets/`: the name, account requests go to this site's own server (`theme/accounts.js`),
and the ads are switched off. The theme is in `theme/`:

- `theme.css`: colors, dock, menu bar, windows, start screen
- `theme.js`: start screen, on-screen name
- `extras.js`: wallpapers, widgets, lock screen, reminders and the settings the apps share
- `seasons.js`: snow, petals, fireflies, leaves and fireworks
- `update.js`: the Update button
- `apps.js`: the extra apps (the list is at the top) and their windows
- `tour.js`: the guided tour
- `apps/`: Hangout, Customize, Homework, Snake, Weather, Art Studio and Arcade
- `battery.js`: the menu bar battery, its menu and Low Power Mode
- `accounts.js`: points accounts at the Cloudflare server
- `icons/`, `logo.png`, `wallpaper.jpg`: pictures

`index.html`, `index.svg`, the manifest and the icons were edited to match.

It has to be served from a website (https, or localhost). Opening `index.html` as a file will not work.

    python3 -m http.server 8000

Then open http://localhost:8000. Accounts need the Cloudflare server too, so to run both together:

    npx wrangler dev

## Accounts

`cloudflare/worker.js` replaces the original account server: sign-up and sign-in, Messages, FaceTime, synced data (Music
library, chess history) and online chess. It runs on Cloudflare Workers with a SQLite Durable Object, so there is no
database to create. Deploying this repository to Cloudflare (`npx wrangler deploy`) puts up the website and the accounts
together. **The first account created becomes the owner**, so sign up before sharing the link. The owner can type `!help`
in Global Chat for the moderation commands.

The website can be on any host. The Cloudflare address it uses is `SERVER`, at the top of `theme/accounts.js`.

The Movies app shows the website set at the top of `assets/Movies-DajChdh0.js`.

Music and Safari still load their content through the original servers.

## Amazon S3

In AWS CloudShell, this makes the bucket the first time and updates the site after that:

    curl -fsSL https://raw.githubusercontent.com/speedgame333-maker/lanschoolsucksos/main/deploy/s3.sh | bash

## Updates

Run `node deploy/version.mjs` before pushing a change. It gives the site a new version number, and open copies then show an
Update button in the menu bar.
