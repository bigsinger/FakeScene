import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { zipSync, unzipSync } from 'fflate'
const files = {}
function collect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) collect(path)
    else if (entry.isFile()) files[relative('dist', path).replaceAll('\\', '/')] = readFileSync(path)
  }
}
collect('dist')
for (const name of ['Start-FakeScene.cmd', 'scripts/start.mjs']) files[name] = readFileSync(name)
if (!files['index.html'] || !files['THIRD_PARTY_NOTICES.txt']) throw Error('Run npm run build first')
const data = zipSync(files)
const check = unzipSync(data)
for (const [name, bytes] of Object.entries(files)) if (!bytes.equals(check[name])) throw Error(name)
mkdirSync('release', { recursive: true })
writeFileSync('release/FakeScene-1.0.0.zip', data)
console.log(Object.keys(files).length, 'files,', data.length, 'bytes')
