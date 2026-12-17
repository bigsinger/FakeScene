import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = existsSync(join(root, 'package.json')) && existsSync(join(root, 'src'))
const site = source ? join(root, 'dist') : root
const host = '127.0.0.1'
const portFile = join(root, '.fakescene-port.local')
const installId = createHash('sha256').update(root).digest('hex').slice(0, 20)
const windows = process.platform === 'win32'

function npm(...args) {
  const run = spawnSync(windows ? 'npm.cmd' : 'npm', args, { cwd: root, stdio: 'inherit', shell: windows })
  if (run.status !== 0) throw Error('npm ' + args.join(' ') + ' 执行失败，请检查 Node.js 版本和网络。')
}
function modified(path) {
  const stat = statSync(path)
  if (!stat.isDirectory()) return stat.mtimeMs
  return Math.max(...readdirSync(path).map((name) => modified(join(path, name))))
}
function prepare() {
  if (source) {
    const built = join(site, 'index.html')
    const inputs = [
      'src',
      'index.html',
      'package.json',
      'package-lock.json',
      'vite.config.ts',
      'Start-FakeScene.cmd',
      'scripts/start.mjs',
    ]
    if (!existsSync(built) || inputs.some((name) => modified(join(root, name)) > statSync(built).mtimeMs)) {
      if (!existsSync(join(root, 'node_modules/vite/package.json'))) npm('ci', '--no-fund', '--no-audit')
      npm('run', 'build')
    }
  }
  if (!existsSync(join(site, 'index.html')) || !existsSync(join(site, 'assets')))
    throw Error('发行包不完整，请将文件全部解压到同一目录。')
}
function open(url) {
  console.log('FakeScene  ' + url)
  if (process.argv.includes('--no-open')) return
  const [cmd, ...args] = windows
    ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', url]
  const browser = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true })
  browser.on('error', () => console.warn('请在浏览器中打开上方地址。'))
  browser.unref()
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
}
async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 12)) throw Error('请先安装 Node.js 22.12 或更高版本。')
  const saved = existsSync(portFile) ? readFileSync(portFile, 'utf8').trim() : null
  const port = Number(process.env.FAKESCENE_PORT ?? saved ?? 0)
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw Error('无效端口，请检查 FAKESCENE_PORT 或 .fakescene-port.local')
  prepare()
  const server = createServer((req, res) => {
    if (req.headers.host !== host + ':' + server.address().port || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(403).end()
      return
    }
    const path = req.url.split('?')[0]
    if (path === '/__fakescene') {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end(installId)
      return
    }
    const name = path === '/' ? 'index.html' : path.slice(1)
    const mime = types[extname(name)]
    if (!mime || !/^(index\.html|THIRD_PARTY_NOTICES\.txt|assets\/[\w.-]+)$/.test(name)) {
      res.writeHead(404).end()
      return
    }
    const file = createReadStream(join(site, name))
    file.once('error', () => {
      if (!res.headersSent) res.writeHead(404)
      res.end()
    })
    file.once('open', () => {
      res.writeHead(200, {
        'Content-Type': mime,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      })
      file.pipe(res)
    })
    res.once('close', () => file.destroy())
  })
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(port, host, resolve))
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    const url = 'http://' + host + ':' + port + '/'
    const running = await fetch(url + '__fakescene', { redirect: 'error', signal: AbortSignal.timeout(1200) })
      .then((r) => r.text())
      .catch(() => null)
    if (running !== installId)
      throw Error(
        '端口 ' +
          port +
          ' 被其他程序占用。请关闭占用程序后再启动，或设置 FAKESCENE_PORT。更换端口会切换浏览器存储空间。',
      )
    console.log('已在运行，复用现有服务。')
    open(url)
    return
  }
  const actual = server.address().port
  if (!process.env.FAKESCENE_PORT && saved !== String(actual)) {
    try {
      writeFileSync(portFile, actual + '\n')
    } catch {
      console.warn('无法记录端口，请将文件解压到可写目录。')
    }
  }
  open('http://' + host + ':' + actual + '/')
  console.log('保持窗口运行。按 Ctrl+C 停止服务。')
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
