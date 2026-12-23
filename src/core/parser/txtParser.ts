import type { ChapterContent } from '@/types/ebook'
import { decodeTextBuffer } from './encoding'

export interface ParsedBookResult {
  title: string
  author: string
  description: string
  cover?: string
  chapters: ChapterContent[]
  totalChars: number
}

const CHAPTER_HEADING_PATTERNS: RegExp[] = [
  /^\s*(第[零一二三四五六七八九十百千万两0-9]{1,8}[章节回卷集部篇])([\s：:·\-—].*)?$/,
  /^\s*(序章|序言|楔子|引子|前言|后记|尾声|终章|番外[\s\S]{0,20})$/,
  /^\s*(Chapter|CHAPTER|Part|PART|Volume|VOLUME)\s+[0-9IVXivx]+([\s：:·\-—].*)?$/,
  /^\s*([0-9]{1,4})[\.、\s]+([^\s]{1,26})$/
]

function isChapterHeading(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 42) return false
  return CHAPTER_HEADING_PATTERNS.some((re) => re.test(trimmed))
}

function cleanParagraphs(rawLines: string[]): string[] {
  const result: string[] = []
  for (const line of rawLines) {
    const cleaned = line.replace(/\u3000/g, ' ').trim()
    if (cleaned.length > 0) {
      result.push(cleaned)
    }
  }
  return result
}

function extractTitleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.(txt|epub)$/i, '')
    .replace(/《|》/g, '')
    .trim() || '未命名书籍'
}

export function parseTxtContent(text: string, fileName = '未命名书籍.txt'): ParsedBookResult {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const lines = normalized.split('\n')

  const chapters: ChapterContent[] = []
  let currentTitle = '开始阅读'
  let currentLines: string[] = []

  const pushChapter = (title: string, rawLines: string[]) => {
    const paragraphs = cleanParagraphs(rawLines)
    if (paragraphs.length === 0) return
    const charCount = paragraphs.reduce((sum, p) => sum + p.length, 0)
    chapters.push({
      index: chapters.length,
      title: title.trim() || `第 ${chapters.length + 1} 章`,
      paragraphs,
      charCount
    })
  }

  for (const line of lines) {
    if (isChapterHeading(line)) {
      pushChapter(currentTitle, currentLines)
      currentTitle = line.trim()
      currentLines = []
    } else {
      currentLines.push(line)
    }
  }
  pushChapter(currentTitle, currentLines)

  // If no headings found or only 1 massive chapter (> 8000 chars), split into manageable sections
  if (chapters.length === 1 && chapters[0].charCount > 8000) {
    const allParagraphs = chapters[0].paragraphs
    const autoChapters: ChapterContent[] = []
    let buffer: string[] = []
    let bufferChars = 0

    for (const p of allParagraphs) {
      buffer.push(p)
      bufferChars += p.length
      if (bufferChars >= 3000) {
        autoChapters.push({
          index: autoChapters.length,
          title: `第 ${autoChapters.length + 1} 节`,
          paragraphs: buffer,
          charCount: bufferChars
        })
        buffer = []
        bufferChars = 0
      }
    }
    if (buffer.length > 0) {
      autoChapters.push({
        index: autoChapters.length,
        title: `第 ${autoChapters.length + 1} 节`,
        paragraphs: buffer,
        charCount: bufferChars
      })
    }
    chapters.splice(0, chapters.length, ...autoChapters)
  }

  if (chapters.length === 0) {
    chapters.push({
      index: 0,
      title: '正文',
      paragraphs: ['（该文件暂无可显示的文本内容）'],
      charCount: 15
    })
  }

  const totalChars = chapters.reduce((sum, c) => sum + c.charCount, 0)
  const firstExcerpt = chapters[0]?.paragraphs.slice(0, 2).join(' ').slice(0, 90) || '本地导入 TXT 电子书'

  return {
    title: extractTitleFromFileName(fileName),
    author: '本地导入',
    description: firstExcerpt,
    chapters,
    totalChars
  }
}

export function parseTxtBuffer(buffer: ArrayBuffer, fileName = '未命名书籍.txt'): ParsedBookResult {
  const text = decodeTextBuffer(buffer)
  return parseTxtContent(text, fileName)
}
