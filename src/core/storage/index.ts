import type {
  BookGroup,
  BookMeta,
  Bookmark,
  ChapterContent,
  ChapterOutline,
  DailyReadingStat,
  ReaderSettings,
  ReadingNote,
  SearchResult
} from '@/types/ebook'

const DB_NAME = 'wind_reader_db_v1'
const DB_VERSION = 1

const STORES = {
  books: 'books',
  chapters: 'chapters',
  bookmarks: 'bookmarks',
  notes: 'notes',
  stats: 'stats',
  kv: 'kv'
} as const

interface StoredBookChapters {
  bookId: string
  outlines: ChapterOutline[]
  chapters: ChapterContent[]
}

export interface BackupPayload {
  version: number
  exportedAt: number
  settings: ReaderSettings | null
  groups: BookGroup[]
  bookmarks: Bookmark[]
  notes: ReadingNote[]
  stats: DailyReadingStat[]
  progressMap: Record<string, { chapterIndex: number; pageIndex: number; progress: number; lastReadAt: number }>
}

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined'
}

class StorageService {
  private dbPromise: Promise<IDBDatabase> | null = null

  private openDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORES.books)) {
          db.createObjectStore(STORES.books, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORES.chapters)) {
          db.createObjectStore(STORES.chapters, { keyPath: 'bookId' })
        }
        if (!db.objectStoreNames.contains(STORES.bookmarks)) {
          db.createObjectStore(STORES.bookmarks, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORES.notes)) {
          db.createObjectStore(STORES.notes, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORES.stats)) {
          db.createObjectStore(STORES.stats, { keyPath: 'date' })
        }
        if (!db.objectStoreNames.contains(STORES.kv)) {
          db.createObjectStore(STORES.kv, { keyPath: 'key' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return this.dbPromise
  }

  private async idbGetAll<T>(storeName: string): Promise<T[]> {
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly')
      const req = tx.objectStore(storeName).getAll()
      req.onsuccess = () => resolve((req.result || []) as T[])
      req.onerror = () => reject(req.error)
    })
  }

  private async idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly')
      const req = tx.objectStore(storeName).get(key)
      req.onsuccess = () => resolve(req.result as T | undefined)
      req.onerror = () => reject(req.error)
    })
  }

  private async idbPut<T>(storeName: string, value: T): Promise<void> {
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).put(value)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  private async idbDelete(storeName: string, key: string): Promise<void> {
    const db = await this.openDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  // ---- Books ----
  async getAllBooks(): Promise<BookMeta[]> {
    if (hasIndexedDB()) {
      return this.idbGetAll<BookMeta>(STORES.books)
    }
    const raw = uni.getStorageSync('wr_books')
    return Array.isArray(raw) ? raw : []
  }

  async saveBook(book: BookMeta): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbPut(STORES.books, book)
      return
    }
    const books = await this.getAllBooks()
    const idx = books.findIndex((b) => b.id === book.id)
    if (idx >= 0) books[idx] = book
    else books.push(book)
    uni.setStorageSync('wr_books', books)
  }

  async deleteBook(bookId: string): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbDelete(STORES.books, bookId)
      await this.idbDelete(STORES.chapters, bookId)
      const bookmarks = await this.getBookmarks(bookId)
      for (const bm of bookmarks) await this.idbDelete(STORES.bookmarks, bm.id)
      const notes = await this.getNotes(bookId)
      for (const n of notes) await this.idbDelete(STORES.notes, n.id)
      return
    }
    const books = (await this.getAllBooks()).filter((b) => b.id !== bookId)
    uni.setStorageSync('wr_books', books)
    uni.removeStorageSync(`wr_chapters_${bookId}`)
  }

  // ---- Chapters ----
  async saveBookChapters(bookId: string, chapters: ChapterContent[]): Promise<void> {
    const outlines: ChapterOutline[] = chapters.map((c) => ({
      index: c.index,
      title: c.title,
      charCount: c.charCount
    }))
    const payload: StoredBookChapters = { bookId, outlines, chapters }
    if (hasIndexedDB()) {
      await this.idbPut(STORES.chapters, payload)
      return
    }
    uni.setStorageSync(`wr_chapters_${bookId}`, payload)
  }

  async getBookOutlines(bookId: string): Promise<ChapterOutline[]> {
    if (hasIndexedDB()) {
      const data = await this.idbGet<StoredBookChapters>(STORES.chapters, bookId)
      return data?.outlines || []
    }
    const data = uni.getStorageSync(`wr_chapters_${bookId}`) as StoredBookChapters | undefined
    return data?.outlines || []
  }

  async getChapter(bookId: string, chapterIndex: number): Promise<ChapterContent | null> {
    if (hasIndexedDB()) {
      const data = await this.idbGet<StoredBookChapters>(STORES.chapters, bookId)
      return data?.chapters[chapterIndex] || null
    }
    const data = uni.getStorageSync(`wr_chapters_${bookId}`) as StoredBookChapters | undefined
    return data?.chapters?.[chapterIndex] || null
  }

  async getBookBundle(bookId: string): Promise<{ outlines: ChapterOutline[]; chapters: ChapterContent[] } | null> {
    if (hasIndexedDB()) {
      const data = await this.idbGet<StoredBookChapters>(STORES.chapters, bookId)
      return data ? { outlines: data.outlines || [], chapters: data.chapters || [] } : null
    }
    const data = uni.getStorageSync(`wr_chapters_${bookId}`) as StoredBookChapters | undefined
    return data ? { outlines: data.outlines || [], chapters: data.chapters || [] } : null
  }

  async searchInBook(bookId: string, keyword: string, maxResults = 60): Promise<SearchResult[]> {
    const q = keyword.trim().toLowerCase()
    if (!q) return []
    const data = hasIndexedDB()
      ? await this.idbGet<StoredBookChapters>(STORES.chapters, bookId)
      : (uni.getStorageSync(`wr_chapters_${bookId}`) as StoredBookChapters | undefined)

    if (!data?.chapters) return []

    const results: SearchResult[] = []
    for (const ch of data.chapters) {
      for (let pIdx = 0; pIdx < ch.paragraphs.length; pIdx++) {
        const para = ch.paragraphs[pIdx]
        const lower = para.toLowerCase()
        const pos = lower.indexOf(q)
        if (pos !== -1) {
          const start = Math.max(0, pos - 18)
          const end = Math.min(para.length, pos + q.length + 34)
          const snippet = (start > 0 ? '…' : '') + para.slice(start, end) + (end < para.length ? '…' : '')
          results.push({
            chapterIndex: ch.index,
            chapterTitle: ch.title,
            paragraphIndex: pIdx,
            snippet
          })
          if (results.length >= maxResults) return results
        }
      }
    }
    return results
  }

  // ---- Bookmarks ----
  async getBookmarks(bookId?: string): Promise<Bookmark[]> {
    const all = hasIndexedDB()
      ? await this.idbGetAll<Bookmark>(STORES.bookmarks)
      : ((uni.getStorageSync('wr_bookmarks') || []) as Bookmark[])
    const filtered = bookId ? all.filter((b) => b.bookId === bookId) : all
    return filtered.sort((a, b) => b.createdAt - a.createdAt)
  }

  async saveBookmark(bookmark: Bookmark): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbPut(STORES.bookmarks, bookmark)
      return
    }
    const all = await this.getBookmarks()
    const next = [bookmark, ...all.filter((b) => b.id !== bookmark.id)]
    uni.setStorageSync('wr_bookmarks', next)
  }

  async deleteBookmark(id: string): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbDelete(STORES.bookmarks, id)
      return
    }
    const all = (await this.getBookmarks()).filter((b) => b.id !== id)
    uni.setStorageSync('wr_bookmarks', all)
  }

  // ---- Notes ----
  async getNotes(bookId?: string): Promise<ReadingNote[]> {
    const all = hasIndexedDB()
      ? await this.idbGetAll<ReadingNote>(STORES.notes)
      : ((uni.getStorageSync('wr_notes') || []) as ReadingNote[])
    const filtered = bookId ? all.filter((n) => n.bookId === bookId) : all
    return filtered.sort((a, b) => b.createdAt - a.createdAt)
  }

  async saveNote(note: ReadingNote): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbPut(STORES.notes, note)
      return
    }
    const all = await this.getNotes()
    const next = [note, ...all.filter((n) => n.id !== note.id)]
    uni.setStorageSync('wr_notes', next)
  }

  async deleteNote(id: string): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbDelete(STORES.notes, id)
      return
    }
    const all = (await this.getNotes()).filter((n) => n.id !== id)
    uni.setStorageSync('wr_notes', all)
  }

  // ---- Stats ----
  async getStats(): Promise<DailyReadingStat[]> {
    const all = hasIndexedDB()
      ? await this.idbGetAll<DailyReadingStat>(STORES.stats)
      : ((uni.getStorageSync('wr_stats') || []) as DailyReadingStat[])
    return all.sort((a, b) => b.date.localeCompare(a.date))
  }

  async saveDailyStat(stat: DailyReadingStat): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbPut(STORES.stats, stat)
      return
    }
    const all = await this.getStats()
    const idx = all.findIndex((s) => s.date === stat.date)
    if (idx >= 0) all[idx] = stat
    else all.push(stat)
    uni.setStorageSync('wr_stats', all)
  }

  // ---- KV (Settings & Groups) ----
  async getKV<T>(key: string): Promise<T | null> {
    if (hasIndexedDB()) {
      const row = await this.idbGet<{ key: string; value: T }>(STORES.kv, key)
      return row ? row.value : null
    }
    const raw = uni.getStorageSync(`wr_kv_${key}`)
    return raw !== '' && raw !== undefined ? (raw as T) : null
  }

  async setKV<T>(key: string, value: T): Promise<void> {
    if (hasIndexedDB()) {
      await this.idbPut(STORES.kv, { key, value })
      return
    }
    uni.setStorageSync(`wr_kv_${key}`, value)
  }

  async exportBackup(): Promise<BackupPayload> {
    const [settings, groups, bookmarks, notes, stats, books] = await Promise.all([
      this.getKV<ReaderSettings>('settings'),
      this.getKV<BookGroup[]>('groups'),
      this.getBookmarks(),
      this.getNotes(),
      this.getStats(),
      this.getAllBooks()
    ])

    const progressMap: BackupPayload['progressMap'] = {}
    for (const b of books) {
      progressMap[b.title] = {
        chapterIndex: b.currentChapterIndex,
        pageIndex: b.currentPageIndex,
        progress: b.progress,
        lastReadAt: b.lastReadAt
      }
    }

    return {
      version: 1,
      exportedAt: Date.now(),
      settings,
      groups: groups || [],
      bookmarks,
      notes,
      stats,
      progressMap
    }
  }

  async importBackup(payload: BackupPayload): Promise<void> {
    if (payload.settings) await this.setKV('settings', payload.settings)
    if (Array.isArray(payload.groups)) await this.setKV('groups', payload.groups)
    if (Array.isArray(payload.bookmarks)) {
      for (const bm of payload.bookmarks) await this.saveBookmark(bm)
    }
    if (Array.isArray(payload.notes)) {
      for (const n of payload.notes) await this.saveNote(n)
    }
    if (Array.isArray(payload.stats)) {
      for (const s of payload.stats) await this.saveDailyStat(s)
    }
    if (payload.progressMap) {
      const books = await this.getAllBooks()
      for (const b of books) {
        const p = payload.progressMap[b.title]
        if (p) {
          await this.saveBook({
            ...b,
            currentChapterIndex: p.chapterIndex,
            currentPageIndex: p.pageIndex,
            progress: p.progress,
            lastReadAt: Math.max(b.lastReadAt, p.lastReadAt)
          })
        }
      }
    }
  }
}

export const storageService = new StorageService()
