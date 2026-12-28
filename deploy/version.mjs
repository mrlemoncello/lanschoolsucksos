// Run before pushing a change: gives the site a new version number, so open copies offer the update.
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
process.chdir(new URL('..', import.meta.url).pathname)
const own = /^(cloudflare|deploy)\/|^\.|^(README\.md|wrangler\.jsonc|version\.json)$/
const files = {}
for (const f of execSync('git ls-files -co --exclude-standard').toString().trim().split('\n').sort()) {
  if (own.test(f) || f === 'theme/update.js') continue
  try { files[f] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8) } catch { /* deleted */ }
}
const src = readFileSync('theme/update.js', 'utf8')
const code = src.replace(/var VERSION = .*/, '').replace(/var FILES = .*/, '')
const version = createHash('sha256').update(JSON.stringify(files) + code).digest('hex').slice(0, 7)
writeFileSync('theme/update.js', src.replace(/var VERSION = .*/, `var VERSION = '${version}'`).replace(/var FILES = .*/, 'var FILES = ' + JSON.stringify(files)))
writeFileSync('version.json', JSON.stringify({ version, files }) + '\n')
console.log('version', version, Object.keys(files).length, 'files')
