import { unzipSync, strFromU8 } from 'fflate'
import type { ChapterContent } from '@/types/ebook'
import type { ParsedBookResult } from './txtParser'

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

function resolvePath(baseDir: string, relativePath: string): string {
  const cleanRel = relativePath.split('#')[0]
  const combined = baseDir ? `${baseDir}/${cleanRel}` : cleanRel
  const parts = combined.split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') {
      stack.pop()
    } else {
      stack.push(part)
    }
  }
  return stack.join('/')
}

function getDirName(filePath: string): string {
  const idx = filePath.lastIndexOf('/')
  return idx === -1 ? '' : filePath.slice(0, idx)
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  if (typeof btoa === 'function') {
    return btoa(binary)
  }
  return ''
}

function extractParagraphsFromXhtml(html: string): { title?: string; paragraphs: string[] } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const headingMatch = html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i)
  const rawTitle = (headingMatch?.[1] || titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim()

  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  let body = bodyMatch ? bodyMatch[1] : html

  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, '')

  const text = decodeHtmlEntities(body)
  const paragraphs = text
    .split('\n')
    .map((line) => line.replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)

  return {
    title: decodeHtmlEntities(rawTitle).trim() || undefined,
    paragraphs
  }
}

function parseNcxTitles(ncxXml: string, ncxDir: string): Map<string, string> {
  const map = new Map<string, string>()
  const navPointRegex = /<navPoint[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content[^>]*src=["']([^"']+)["']/gi
  let match: RegExpExecArray | null
  while ((match = navPointRegex.exec(ncxXml)) !== null) {
    const label = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '')).trim()
    const href = resolvePath(ncxDir, decodeURIComponent(match[2]))
    if (label && href && !map.has(href)) {
      map.set(href, label)
    }
  }
  return map
}

function parseNavXhtmlTitles(navHtml: string, navDir: string): Map<string, string> {
  const map = new Map<string, string>()
  const linkRegex = /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = linkRegex.exec(navHtml)) !== null) {
    const href = resolvePath(navDir, decodeURIComponent(match[1]))
    const label = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, '')).trim()
    if (label && href && !map.has(href)) {
      map.set(href, label)
    }
  }
  return map
}

export function parseEpubBuffer(buffer: ArrayBuffer, fileName = '未命名电子书.epub'): ParsedBookResult {
  const files = unzipSync(new Uint8Array(buffer))

  const readFileText = (path: string): string | null => {
    const target = files[path] || files[decodeURIComponent(path)]
    if (!target) return null
    return strFromU8(target)
  }

  // 1. Locate OPF from META-INF/container.xml
  const containerXml = readFileText('META-INF/container.xml')
  let opfPath = ''
  if (containerXml) {
    const match = containerXml.match(/full-path=["']([^"']+)["']/i)
    if (match) opfPath = match[1]
  }
  if (!opfPath) {
    opfPath = Object.keys(files).find((k) => k.toLowerCase().endsWith('.opf')) || ''
  }

  const opfXml = opfPath ? readFileText(opfPath) : null
  const opfDir = getDirName(opfPath)

  const fallbackTitle = fileName.replace(/\.epub$/i, '').trim() || '未命名电子书'

  if (!opfXml) {
    // Fallback: parse all html/xhtml files in alphabetical order
    const htmlKeys = Object.keys(files)
      .filter((k) => /\.(x?html?|htm)$/i.test(k))
      .sort()

    const chapters: ChapterContent[] = []
    for (const key of htmlKeys) {
      const content = readFileText(key)
      if (!content) continue
      const { title, paragraphs } = extractParagraphsFromXhtml(content)
      if (paragraphs.length === 0) continue
      chapters.push({
        index: chapters.length,
        title: title || `第 ${chapters.length + 1} 章`,
        paragraphs,
        charCount: paragraphs.reduce((s, p) => s + p.length, 0)
      })
    }

    return {
      title: fallbackTitle,
      author: '未知作者',
      description: chapters[0]?.paragraphs[0]?.slice(0, 90) || '本地导入 EPUB 电子书',
      chapters,
      totalChars: chapters.reduce((s, c) => s + c.charCount, 0)
    }
  }

  // 2. Metadata
  const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i)
  const creatorMatch = opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i)
  const descMatch = opfXml.match(/<dc:description[^>]*>([\s\S]*?)<\/dc:description>/i)

  const bookTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '')).trim() : fallbackTitle
  const bookAuthor = creatorMatch ? decodeHtmlEntities(creatorMatch[1].replace(/<[^>]+>/g, '')).trim() : '未知作者'
  const bookDesc = descMatch ? decodeHtmlEntities(descMatch[1].replace(/<[^>]+>/g, '')).trim() : ''

  // 3. Manifest
  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>()
  const itemRegex = /<item\s+([^>]+?)\/?>/gi
  let itemMatch: RegExpExecArray | null
  while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
    const attrs = itemMatch[1]
    const id = attrs.match(/id=["']([^"']+)["']/i)?.[1]
    const href = attrs.match(/href=["']([^"']+)["']/i)?.[1]
    const mediaType = attrs.match(/media-type=["']([^"']+)["']/i)?.[1] || ''
    const properties = attrs.match(/properties=["']([^"']+)["']/i)?.[1] || ''
    if (id && href) {
      manifest.set(id, { href: resolvePath(opfDir, decodeURIComponent(href)), mediaType, properties })
    }
  }

  // 4. Cover image
  let coverDataUri: string | undefined
  const metaCoverId =
    opfXml.match(/<meta[^>]*name=["']cover["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    opfXml.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']cover["']/i)?.[1]

  let coverItem = metaCoverId ? manifest.get(metaCoverId) : undefined
  if (!coverItem) {
    for (const item of manifest.values()) {
      if (item.properties.includes('cover-image') || (/cover/i.test(item.href) && item.mediaType.startsWith('image/'))) {
        coverItem = item
        break
      }
    }
  }
  if (coverItem && files[coverItem.href]) {
    const b64 = uint8ToBase64(files[coverItem.href])
    if (b64) {
      coverDataUri = `data:${coverItem.mediaType || 'image/jpeg'};base64,${b64}`
    }
  }

  // 5. TOC titles (EPUB3 nav or EPUB2 ncx)
  let tocTitles = new Map<string, string>()
  for (const item of manifest.values()) {
    if (item.properties.includes('nav')) {
      const navHtml = readFileText(item.href)
      if (navHtml) {
        tocTitles = parseNavXhtmlTitles(navHtml, getDirName(item.href))
        break
      }
    }
  }
  if (tocTitles.size === 0) {
    for (const item of manifest.values()) {
      if (item.mediaType === 'application/x-dtbncx+xml' || item.href.toLowerCase().endsWith('.ncx')) {
        const ncxXml = readFileText(item.href)
        if (ncxXml) {
          tocTitles = parseNcxTitles(ncxXml, getDirName(item.href))
          break
        }
      }
    }
  }

  // 6. Spine reading order
  const spineIds: string[] = []
  const itemrefRegex = /<itemref[^>]*idref=["']([^"']+)["'][^>]*>/gi
  let refMatch: RegExpExecArray | null
  while ((refMatch = itemrefRegex.exec(opfXml)) !== null) {
    spineIds.push(refMatch[1])
  }

  const chapters: ChapterContent[] = []
  for (const idref of spineIds) {
    const item = manifest.get(idref)
    if (!item) continue
    const html = readFileText(item.href)
    if (!html) continue
    const { title, paragraphs } = extractParagraphsFromXhtml(html)
    if (paragraphs.length === 0) continue

    const tocTitle = tocTitles.get(item.href)
    chapters.push({
      index: chapters.length,
      title: tocTitle || title || `第 ${chapters.length + 1} 章`,
      paragraphs,
      charCount: paragraphs.reduce((sum, p) => sum + p.length, 0)
    })
  }

  if (chapters.length === 0) {
    chapters.push({
      index: 0,
      title: '正文',
      paragraphs: ['（该 EPUB 暂未解析出纯文本段落，可能为纯图片扫描版）'],
      charCount: 28
    })
  }

  const totalChars = chapters.reduce((sum, c) => sum + c.charCount, 0)
  return {
    title: bookTitle,
    author: bookAuthor,
    description: bookDesc || chapters[0]?.paragraphs[0]?.slice(0, 90) || '本地导入 EPUB 电子书',
    cover: coverDataUri,
    chapters,
    totalChars
  }
}
