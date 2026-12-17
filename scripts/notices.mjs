import { readFileSync, readdirSync, writeFileSync, copyFileSync } from 'node:fs'

const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const deps = Object.entries(packages).filter(([dir]) => dir)
const records = deps.map(([dir, p]) => [
  dir.split('node_modules/').at(-1),
  p.version,
  p.license ?? '见上游包',
  p.dev ? 'development' : 'runtime',
])
writeFileSync(
  'docs/dependency-licenses.tsv',
  ['package\tversion\tlicense\tuse', ...records.map((r) => r.join('\t'))].join('\n') + '\n',
)
const sections = [readFileSync('docs/ASSETS.md', 'utf8')]
for (const [dir, p] of deps) {
  if (p.dev) continue
  const name = dir.slice('node_modules/'.length)
  const license = readdirSync(dir).find((n) => /^licen[cs]e(\.|$)/i.test(n))
  if (!license) throw Error('No license in ' + dir)
  sections.push(
    name +
      ' ' +
      p.version +
      ' (' +
      p.license +
      ')\nhttps://www.npmjs.com/package/' +
      name +
      '/v/' +
      p.version +
      '\n\n' +
      readFileSync(dir + '/' + license, 'utf8').trim(),
  )
}
writeFileSync('THIRD_PARTY_NOTICES', sections.join('\n\n' + '='.repeat(76) + '\n\n') + '\n')
copyFileSync('THIRD_PARTY_NOTICES', 'dist/THIRD_PARTY_NOTICES.txt')
