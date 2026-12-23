export type BookFormat = 'txt' | 'epub'

export type ReadingThemeId = 'paper' | 'warm' | 'green' | 'dark' | 'oled'

export type PageTurnMode = 'slide' | 'cover' | 'scroll'

export type FontFamilyId = 'system' | 'serif' | 'sans'

export type NoteColor = 'amber' | 'green' | 'blue' | 'rose'

export interface BookMeta {
  id: string
  title: string
  author: string
  format: BookFormat
  cover?: string
  coverColor: string
  description: string
  totalChapters: number
  totalChars: number
  currentChapterIndex: number
  currentPageIndex: number
  progress: number
  pinned: boolean
  groupId: string
  addedAt: number
  lastReadAt: number
  fileSize: number
  isSample?: boolean
}

export interface ChapterContent {
  index: number
  title: string
  paragraphs: string[]
  charCount: number
}

export interface ChapterOutline {
  index: number
  title: string
  charCount: number
}

export interface Bookmark {
  id: string
  bookId: string
  chapterIndex: number
  chapterTitle: string
  pageIndex: number
  excerpt: string
  createdAt: number
}

export interface ReadingNote {
  id: string
  bookId: string
  chapterIndex: number
  chapterTitle: string
  paragraphIndex: number
  quote: string
  note: string
  color: NoteColor
  createdAt: number
}

export interface BookGroup {
  id: string
  name: string
  createdAt: number
}

export interface ReaderSettings {
  fontSize: number
  lineHeight: number
  paragraphSpacing: number
  paddingX: number
  theme: ReadingThemeId
  pageTurnMode: PageTurnMode
  fontFamily: FontFamilyId
  brightness: number
  keepScreenOn: boolean
  volumeKeyTurn: boolean
  traditionalChinese: boolean
  autoScrollSpeed: number
  dailyGoalMinutes: number
}

export interface DailyReadingStat {
  date: string
  seconds: number
  bookIds: string[]
}

export interface SearchResult {
  chapterIndex: number
  chapterTitle: string
  paragraphIndex: number
  snippet: string
}

export interface PageParagraphSlice {
  paragraphIndex: number
  text: string
  isFirstLineOfParagraph: boolean
  isTitle?: boolean
}

export interface PageSlice {
  pageIndex: number
  chapterIndex: number
  chapterTitle: string
  lines: PageParagraphSlice[]
  excerpt: string
}

export interface ThemePalette {
  id: ReadingThemeId
  name: string
  bg: string
  surface: string
  text: string
  secondaryText: string
  border: string
  accent: string
  isDark: boolean
}

export const READER_THEMES: Record<ReadingThemeId, ThemePalette> = {
  paper: {
    id: 'paper',
    name: '素白',
    bg: '#FAF9F6',
    surface: '#FFFFFF',
    text: '#222423',
    secondaryText: '#757A78',
    border: 'rgba(34, 36, 35, 0.08)',
    accent: '#2C5F4F',
    isDark: false
  },
  warm: {
    id: 'warm',
    name: '羊皮纸',
    bg: '#F4ECD8',
    surface: '#FAF4E6',
    text: '#3B2F23',
    secondaryText: '#7D6C5A',
    border: 'rgba(59, 47, 35, 0.1)',
    accent: '#A36A36',
    isDark: false
  },
  green: {
    id: 'green',
    name: '护眼绿',
    bg: '#DCEAD7',
    surface: '#E8F2E4',
    text: '#1E3224',
    secondaryText: '#556D5B',
    border: 'rgba(30, 50, 36, 0.1)',
    accent: '#2A6B49',
    isDark: false
  },
  dark: {
    id: 'dark',
    name: '夜间灰',
    bg: '#1A1C1E',
    surface: '#24272A',
    text: '#C9CDD1',
    secondaryText: '#7B8188',
    border: 'rgba(255, 255, 255, 0.08)',
    accent: '#59A68B',
    isDark: true
  },
  oled: {
    id: 'oled',
    name: '纯黑',
    bg: '#000000',
    surface: '#141414',
    text: '#A8ADB2',
    secondaryText: '#666B70',
    border: 'rgba(255, 255, 255, 0.08)',
    accent: '#59A68B',
    isDark: true
  }
}

export const COVER_PALETTES = [
  '#2C5F4F',
  '#3A506B',
  '#7D4E57',
  '#8A6240',
  '#4A5859',
  '#5B4B8A',
  '#2E6F7E',
  '#6E5743'
]
