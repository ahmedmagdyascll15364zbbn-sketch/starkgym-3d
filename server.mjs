import fs from 'node:fs'
import fsp from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { Readable } from 'node:stream'
import serverEntry from './dist/server/server.js'

const PORT = Number(process.env.PORT || 8080)
const HOST = '0.0.0.0'
const CLIENT_DIR = path.resolve(process.cwd(), 'dist/client')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
}

function getSafeFilePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0])
  if (decoded === '/' || decoded.includes('\0')) return null
  const candidate = path.resolve(CLIENT_DIR, `.${decoded}`)
  if (!candidate.startsWith(CLIENT_DIR + path.sep)) return null
  return candidate
}

async function tryServeStatic(req, res, urlPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false
  const filePath = getSafeFilePath(urlPath)
  if (!filePath) return false
  try {
    const stat = await fsp.stat(filePath)
    if (!stat.isFile()) return false
    const ext = path.extname(filePath).toLowerCase()
    const contentType = MIME_TYPES[ext] || 'application/octet-stream'
    const isImmutable = urlPath.startsWith('/assets/')
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': isImmutable
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600',
    })
    if (req.method === 'HEAD') {
      res.end()
      return true
    }
    fs.createReadStream(filePath).pipe(res)
    return true
  } catch {
    return false
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = req.url || '/'
    if (await tryServeStatic(req, res, reqUrl)) return

    const proto = req.headers['x-forwarded-proto'] || 'http'
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`
    const fullUrl = new URL(reqUrl, `${proto}://${host}`)

    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v)
      } else {
        headers.set(key, value)
      }
    }

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
    const webRequest = new Request(fullUrl, {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: hasBody ? 'half' : undefined,
    })

    const response = await serverEntry.fetch(webRequest)
    res.statusCode = response.status
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        const existing = res.getHeader('set-cookie')
        if (existing) {
          const list = Array.isArray(existing) ? existing : [String(existing)]
          res.setHeader('set-cookie', [...list, value])
        } else {
          res.setHeader('set-cookie', [value])
        }
      } else {
        res.setHeader(key, value)
      }
    })

    if (response.body) {
      Readable.fromWeb(response.body).pipe(res)
    } else {
      res.end()
    }
  } catch (err) {
    console.error('Server error:', err)
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    }
    res.end('Internal Server Error')
  }
})

server.listen(PORT, HOST, () => {
  console.log(`StarkGym production server listening on http://${HOST}:${PORT}`)
})
