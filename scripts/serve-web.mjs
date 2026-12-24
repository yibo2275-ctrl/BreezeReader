import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exec } from 'node:child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(__dirname, '..', 'dist', 'build', 'h5')
const host = '127.0.0.1'
const port = 4173

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
}

if (!fs.existsSync(path.join(webRoot, 'index.html'))) {
  console.error('未找到网页版构建产物 dist/build/h5，请先运行 npm run build:h5')
  process.exit(1)
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0]
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '')
  let filePath = path.join(webRoot, safePath === '/' || safePath === '\\' ? 'index.html' : safePath)

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(webRoot, 'index.html')
  }

  const ext = path.extname(filePath).toLowerCase()
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' })
  fs.createReadStream(filePath).pipe(res)
})

server.listen(port, host, () => {
  const url = `http://${host}:${port}/`
  console.log(`\n  清风阅读 · 私人网页版已启动`)
  console.log(`  访问地址: ${url}`)
  console.log(`  按 Ctrl+C 或关闭此窗口即可停止服务\n`)
  if (process.platform === 'win32') {
    exec(`start "" "${url}"`)
  }
})
