import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  COVER_PALETTES,
  type BookFormat,
  type BookGroup,
  type BookMeta,
  type Bookmark,
  type DailyReadingStat,
  type ReadingNote
} from '@/types/ebook'
import { storageService } from '@/core/storage'
import { parseTxtBuffer } from '@/core/parser/txtParser'
import { parseEpubBuffer } from '@/core/parser/epubParser'
import { getSampleBooks } from '@/utils/sampleBooks'
import { generateId, getTodayKey } from '@/utils/text'

export type SortMode = 'lastRead' | 'addedAt' | 'title'

export const useBookshelfStore = defineStore('bookshelf', () => {
  const books = ref<BookMeta[]>([])
  const groups = ref<BookGroup[]>([])
  const stats = ref<DailyReadingStat[]>([])
  const allNotes = ref<ReadingNote[]>([])
  const allBookmarks = ref<Bookmark[]>([])
  const initialized = ref(false)
  const importing = ref(false)

  const todayStat = computed<DailyReadingStat>(() => {
    const today = getTodayKey()
    return stats.value.find((s) => s.date === today) || { date: today, seconds: 0, bookIds: [] }
  })

  const totalReadingSeconds = computed(() => stats.value.reduce((sum, s) => sum + s.seconds, 0))

  const readingStreakDays = computed(() => {
    const activeDates = new Set(stats.value.filter((s) => s.seconds >= 60).map((s) => s.date))
    let streak = 0
    const cursor = new Date()
    for (let i = 0; i < 365; i++) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`
      if (activeDates.has(key)) {
        streak++
        cursor.setDate(cursor.getDate() - 1)
      } else if (i === 0) {
        cursor.setDate(cursor.getDate() - 1)
      } else {
        break
      }
    }
    return streak
  })

  async function init() {
    if (initialized.value) return
    const [loadedBooks, loadedGroups, loadedStats, seeded] = await Promise.all([
      storageService.getAllBooks(),
      storageService.getKV<BookGroup[]>('groups'),
      storageService.getStats(),
      storageService.getKV<boolean>('samples_seeded')
    ])

    books.value = loadedBooks
    groups.value = loadedGroups || []
    stats.value = loadedStats

    if (!seeded && books.value.length === 0) {
      const samples = getSampleBooks()
      for (const item of samples) {
        await storageService.saveBook(item.meta)
        await storageService.saveBookChapters(item.meta.id, item.chapters)
        books.value.push(item.meta)
      }
      await storageService.setKV('samples_seeded', true)
    }

    await refreshNotesAndBookmarks()
    initialized.value = true
  }

  async function refreshNotesAndBookmarks() {
    const [bms, ns] = await Promise.all([storageService.getBookmarks(), storageService.getNotes()])
    allBookmarks.value = bms
    allNotes.value = ns
  }

  function getSortedBooks(groupId: string, sortMode: SortMode, keyword = ''): BookMeta[] {
    const q = keyword.trim().toLowerCase()
    const filtered = books.value.filter((b) => {
      if (groupId !== 'all' && b.groupId !== groupId) return false
      if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) return false
      return true
    })

    return [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      if (sortMode === 'lastRead') return (b.lastReadAt || b.addedAt) - (a.lastReadAt || a.addedAt)
      if (sortMode === 'addedAt') return b.addedAt - a.addedAt
      return a.title.localeCompare(b.title, 'zh-Hans-CN')
    })
  }

  async function importBookBuffer(fileName: string, buffer: ArrayBuffer): Promise<BookMeta> {
    importing.value = true
    try {
      const lower = fileName.toLowerCase()
      const format: BookFormat = lower.endsWith('.epub') ? 'epub' : 'txt'
      const parsed = format === 'epub' ? parseEpubBuffer(buffer, fileName) : parseTxtBuffer(buffer, fileName)

      const bookId = generateId('book')
      const colorIndex = Math.abs(parsed.title.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)) % COVER_PALETTES.length

      const meta: BookMeta = {
        id: bookId,
        title: parsed.title,
        author: parsed.author,
        format,
        cover: parsed.cover,
        coverColor: COVER_PALETTES[colorIndex],
        description: parsed.description,
        totalChapters: parsed.chapters.length,
        totalChars: parsed.totalChars,
        currentChapterIndex: 0,
        currentPageIndex: 0,
        progress: 0,
        pinned: false,
        groupId: 'all',
        addedAt: Date.now(),
        lastReadAt: 0,
        fileSize: buffer.byteLength
      }

      await storageService.saveBook(meta)
      await storageService.saveBookChapters(bookId, parsed.chapters)
      books.value = [meta, ...books.value]
      return meta
    } finally {
      importing.value = false
    }
  }

  async function deleteBooks(bookIds: string[]) {
    for (const id of bookIds) {
      await storageService.deleteBook(id)
    }
    const idSet = new Set(bookIds)
    books.value = books.value.filter((b) => !idSet.has(b.id))
    await refreshNotesAndBookmarks()
  }

  async function togglePin(bookId: string) {
    const book = books.value.find((b) => b.id === bookId)
    if (!book) return
    book.pinned = !book.pinned
    await storageService.saveBook({ ...book })
  }

  async function createGroup(name: string): Promise<BookGroup | null> {
    const trimmed = name.trim()
    if (!trimmed) return null
    const group: BookGroup = {
      id: generateId('grp'),
      name: trimmed,
      createdAt: Date.now()
    }
    groups.value = [...groups.value, group]
    await storageService.setKV('groups', groups.value)
    return group
  }

  async function deleteGroup(groupId: string) {
    groups.value = groups.value.filter((g) => g.id !== groupId)
    await storageService.setKV('groups', groups.value)
    for (const b of books.value) {
      if (b.groupId === groupId) {
        b.groupId = 'all'
        await storageService.saveBook({ ...b })
      }
    }
  }

  async function moveBooksToGroup(bookIds: string[], groupId: string) {
    const idSet = new Set(bookIds)
    for (const b of books.value) {
      if (idSet.has(b.id)) {
        b.groupId = groupId
        await storageService.saveBook({ ...b })
      }
    }
  }

  async function updateBookProgress(bookId: string, chapterIndex: number, pageIndex: number, progress: number) {
    const book = books.value.find((b) => b.id === bookId)
    if (!book) return
    book.currentChapterIndex = chapterIndex
    book.currentPageIndex = pageIndex
    book.progress = Math.max(0, Math.min(100, Math.round(progress * 10) / 10))
    book.lastReadAt = Date.now()
    await storageService.saveBook({ ...book })
  }

  async function recordReadingSeconds(bookId: string, deltaSeconds: number) {
    if (deltaSeconds <= 0) return
    const today = getTodayKey()
    const existing = stats.value.find((s) => s.date === today)
    if (existing) {
      existing.seconds += deltaSeconds
      if (!existing.bookIds.includes(bookId)) {
        existing.bookIds = [...existing.bookIds, bookId]
      }
      await storageService.saveDailyStat({ ...existing })
    } else {
      const next: DailyReadingStat = {
        date: today,
        seconds: deltaSeconds,
        bookIds: [bookId]
      }
      stats.value = [next, ...stats.value]
      await storageService.saveDailyStat(next)
    }
  }

  return {
    books,
    groups,
    stats,
    allNotes,
    allBookmarks,
    initialized,
    importing,
    todayStat,
    totalReadingSeconds,
    readingStreakDays,
    init,
    refreshNotesAndBookmarks,
    getSortedBooks,
    importBookBuffer,
    deleteBooks,
    togglePin,
    createGroup,
    deleteGroup,
    moveBooksToGroup,
    updateBookProgress,
    recordReadingSeconds
  }
})
