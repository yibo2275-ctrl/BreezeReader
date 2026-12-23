import type { ChapterContent, PageParagraphSlice, PageSlice } from '@/types/ebook'

export interface PaginateConfig {
  viewportWidth: number
  viewportHeight: number
  fontSize: number
  lineHeight: number
  paragraphSpacing: number
  paddingX: number
}

function getCharVisualWidth(ch: string, fontSize: number): number {
  const code = ch.charCodeAt(0)
  // ASCII & Latin
  if (code <= 0x007f) {
    if (ch === ' ') return fontSize * 0.34
    if ('ilI1|.,:;\'"!'.includes(ch)) return fontSize * 0.36
    if ('mwMW@'.includes(ch)) return fontSize * 0.78
    return fontSize * 0.56
  }
  // Full-width CJK & punctuation
  return fontSize * 1.02
}

function wrapParagraph(text: string, maxWidth: number, fontSize: number, indentPx: number): string[] {
  const lines: string[] = []
  let currentLine = ''
  let currentWidth = indentPx

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const w = getCharVisualWidth(ch, fontSize)
    if (currentWidth + w > maxWidth && currentLine.length > 0) {
      lines.push(currentLine)
      currentLine = ch
      currentWidth = w
    } else {
      currentLine += ch
      currentWidth += w
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine)
  }
  return lines
}

/**
 * 确定性精准分页引擎：按视口宽高、字号、行距、段距将整章切分为独立页，
 * 避免 DOM 抖动并保证 H5 / Android / iOS 三端一致。
 */
export function paginateChapter(chapter: ChapterContent, config: PaginateConfig): PageSlice[] {
  const contentWidth = Math.max(180, config.viewportWidth - config.paddingX * 2)
  const contentHeight = Math.max(200, config.viewportHeight)
  const linePx = Math.round(config.fontSize * config.lineHeight)
  const titleFontSize = Math.round(config.fontSize * 1.28)
  const titleLinePx = Math.round(titleFontSize * 1.45)
  const indentPx = config.fontSize * 2

  const pages: PageSlice[] = []
  let currentLines: PageParagraphSlice[] = []
  let usedHeight = 0

  const flushPage = () => {
    if (currentLines.length === 0) return
    const excerpt = currentLines
      .filter((l) => !l.isTitle)
      .map((l) => l.text)
      .join('')
      .slice(0, 60)

    pages.push({
      pageIndex: pages.length,
      chapterIndex: chapter.index,
      chapterTitle: chapter.title,
      lines: currentLines,
      excerpt: excerpt || chapter.title
    })
    currentLines = []
    usedHeight = 0
  }

  // Chapter title on first page
  const titleLines = wrapParagraph(chapter.title, contentWidth, titleFontSize, 0)
  for (let i = 0; i < titleLines.length; i++) {
    currentLines.push({
      paragraphIndex: -1,
      text: titleLines[i],
      isFirstLineOfParagraph: i === 0,
      isTitle: true
    })
    usedHeight += titleLinePx
  }
  usedHeight += Math.round(config.paragraphSpacing * 1.4)

  // Paragraphs
  for (let pIdx = 0; pIdx < chapter.paragraphs.length; pIdx++) {
    const para = chapter.paragraphs[pIdx]
    const wrapped = wrapParagraph(para, contentWidth, config.fontSize, indentPx)

    for (let lIdx = 0; lIdx < wrapped.length; lIdx++) {
      const extraSpace = lIdx === 0 && currentLines.length > 0 && !currentLines[currentLines.length - 1].isTitle
        ? config.paragraphSpacing
        : 0

      if (usedHeight + extraSpace + linePx > contentHeight && currentLines.length > 0) {
        flushPage()
      }

      if (lIdx === 0 && currentLines.length > 0 && !currentLines[currentLines.length - 1].isTitle) {
        usedHeight += config.paragraphSpacing
      }

      currentLines.push({
        paragraphIndex: pIdx,
        text: wrapped[lIdx],
        isFirstLineOfParagraph: lIdx === 0
      })
      usedHeight += linePx
    }
  }

  flushPage()

  if (pages.length === 0) {
    pages.push({
      pageIndex: 0,
      chapterIndex: chapter.index,
      chapterTitle: chapter.title,
      lines: [{ paragraphIndex: 0, text: '（本章暂无内容）', isFirstLineOfParagraph: true }],
      excerpt: chapter.title
    })
  }

  return pages
}
