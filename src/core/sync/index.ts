import { storageService } from '@/core/storage'
import type { BookGroup, Bookmark, BookMeta, ChapterContent, ChapterOutline, DailyReadingStat, ReaderSettings, ReadingNote } from '@/types/ebook'

export interface CloudSyncConfig {
  serverUrl: string
  token: string
  email: string
  nickname: string
  lastSyncAt: number
}

interface SyncBookProgress {
  bookId: string
  title: string
  format: string
  chapterIndex: number
  pageIndex: number
  progress: number
  lastReadAt: number
  pinned?: boolean
  groupId?: string
}

interface SyncPayload {
  version: number
  updatedAt: number
  readerName?: string
  settings?: ReaderSettings | null
  groups?: BookGroup[]
  bookmarks?: Bookmark[]
  notes?: ReadingNote[]
  stats?: DailyReadingStat[]
  bookProgress?: SyncBookProgress[]
  deletedBooks?: Record<string, number>
}

const DEFAULT_SERVER = 'https://windprologue.com'
const CONFIG_KEY = 'cloudSyncConfig'
const DELETED_KEY = 'deletedBooksMap'

async function fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('请求超时，请检查网络连接')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

class CloudSyncService {
  private syncing = false
  private lastAutoSyncAt = 0
  private progressListener: ((msg: string) => void) | null = null

  setProgressListener(fn: ((msg: string) => void) | null) {
    this.progressListener = fn
  }

  private emitProgress(msg: string) {
    this.progressListener?.(msg)
  }

  isEmbeddedWebsiteMode(): boolean {
    if (typeof window === 'undefined') return false
    return window.location.pathname.startsWith('/breeze/')
  }

  async getConfig(): Promise<CloudSyncConfig> {
    const saved = await storageService.getKV<Partial<CloudSyncConfig>>(CONFIG_KEY)
    const serverUrl = this.isEmbeddedWebsiteMode()
      ? window.location.origin
      : (saved?.serverUrl || DEFAULT_SERVER).replace(/\/+$/, '')

    return {
      serverUrl,
      token: saved?.token || '',
      email: saved?.email || '',
      nickname: saved?.nickname || '',
      lastSyncAt: saved?.lastSyncAt || 0
    }
  }

  async saveConfig(patch: Partial<CloudSyncConfig>): Promise<CloudSyncConfig> {
    const prev = await this.getConfig()
    const next: CloudSyncConfig = {
      ...prev,
      ...patch,
      serverUrl: (patch.serverUrl ?? prev.serverUrl ?? DEFAULT_SERVER).replace(/\/+$/, '')
    }
    await storageService.setKV(CONFIG_KEY, next)
    return next
  }

  async checkEmbeddedSession(): Promise<{ email: string; nickname: string } | null> {
    if (!this.isEmbeddedWebsiteMode()) return null
    try {
      const res = await fetch('/breeze/session', { credentials: 'include' })
      if (!res.ok) return null
      const data = (await res.json()) as { user?: { email: string; nickname: string } | null }
      if (data.user) {
        await this.saveConfig({
          serverUrl: window.location.origin,
          email: data.user.email,
          nickname: data.user.nickname
        })
        return data.user
      }
    } catch {
      // ignore
    }
    return null
  }

  async login(serverUrl: string, email: string, password: string): Promise<CloudSyncConfig> {
    const base = (serverUrl || DEFAULT_SERVER).trim().replace(/\/+$/, '')
    const res = await fetchWithTimeout(`${base}/breeze/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: this.isEmbeddedWebsiteMode() ? 'include' : 'omit',
      body: JSON.stringify({ email: email.trim(), password })
    }, 15000)

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data?.data?.message || data?.message || `登录失败（HTTP ${res.status}）`)
    }

    return this.saveConfig({
      serverUrl: base,
      token: data.token || '',
      email: data.user?.email || email.trim(),
      nickname: data.user?.nickname || ''
    })
  }

  async logout(): Promise<void> {
    const cfg = await this.getConfig()
    try {
      const headers: Record<string, string> = {}
      if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`
      await fetch(`${cfg.serverUrl}/breeze/logout`, {
        method: 'POST',
        headers,
        credentials: this.isEmbeddedWebsiteMode() ? 'include' : 'omit'
      })
    } catch {
      // ignore
    }
    await this.saveConfig({ token: '', email: '', nickname: '', lastSyncAt: 0 })
  }

  async canSync(): Promise<boolean> {
    if (this.isEmbeddedWebsiteMode()) return true
    const cfg = await this.getConfig()
    return Boolean(cfg.token && cfg.serverUrl)
  }

  async getDeletedBooks(): Promise<Record<string, number>> {
    return (await storageService.getKV<Record<string, number>>(DELETED_KEY)) || {}
  }

  async recordDeletedBooks(books: Array<{ title: string; format: string }>): Promise<void> {
    if (books.length === 0) return
    const map = await this.getDeletedBooks()
    const now = Date.now()
    const keys: string[] = []
    for (const b of books) {
      const k = this.bookKeyOf(b.title, b.format)
      map[k] = now
      keys.push(k)
    }
    await storageService.setKV(DELETED_KEY, map)

    if (!(await this.canSync())) return
    const cfg = await this.getConfig()
    const embedded = this.isEmbeddedWebsiteMode()
    const headers: Record<string, string> = {}
    if (!embedded && cfg.token) headers.Authorization = `Bearer ${cfg.token}`
    const credentials: RequestCredentials = embedded ? 'include' : 'omit'

    for (const k of keys) {
      try {
        await fetchWithTimeout(
          `${cfg.serverUrl}/breeze/books?key=${encodeURIComponent(k)}`,
          { method: 'DELETE', headers, credentials },
          10000
        )
      } catch {
        // ignore
      }
    }
    await this.syncNow({ silent: true, force: true })
  }

  async clearDeletedBook(title: string, format: string): Promise<void> {
    const map = await this.getDeletedBooks()
    const k = this.bookKeyOf(title, format)
    if (k in map) {
      delete map[k]
      await storageService.setKV(DELETED_KEY, map)
    }
  }

  async syncNow(options?: { silent?: boolean; force?: boolean }): Promise<{ ok: boolean; updatedAt?: number; error?: string }> {
    const silent = Boolean(options?.silent)
    const force = Boolean(options?.force)

    if (this.syncing) return { ok: false, error: '正在同步中' }
    if (!force && silent && Date.now() - this.lastAutoSyncAt < 15000) {
      return { ok: false }
    }

    const cfg = await this.getConfig()
    const embedded = this.isEmbeddedWebsiteMode()
    if (!embedded && !cfg.token) {
      return { ok: false, error: '请先登录云端同步账号' }
    }

    this.syncing = true
    this.emitProgress('正在同步阅读进度…')
    try {
      const localPayload = await this.buildLocalPayload()
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (!embedded && cfg.token) {
        headers.Authorization = `Bearer ${cfg.token}`
      }

      const res = await fetchWithTimeout(`${cfg.serverUrl}/breeze/sync`, {
        method: 'POST',
        headers,
        credentials: embedded ? 'include' : 'omit',
        body: JSON.stringify(localPayload)
      }, 20000)

      if (res.status === 401 || res.status === 403) {
        return { ok: false, error: '登录已过期，请重新登录云端同步账号' }
      }
      if (!res.ok) {
        return { ok: false, error: `同步失败（HTTP ${res.status}）` }
      }

      const data = (await res.json()) as { payload?: SyncPayload; updatedAt?: number }
      if (data.payload) {
        await this.applyRemotePayload(data.payload)
      }

      // 双向同步用户导入的电子书（云端有本地无 -> 拉取；本地有云端无 -> 分块上传）
      await this.syncBooks(
        cfg.serverUrl,
        headers,
        embedded,
        data.payload?.bookProgress || [],
        data.payload?.deletedBooks || {}
      )

      const now = data.updatedAt || Date.now()
      this.lastAutoSyncAt = Date.now()
      await this.saveConfig({ lastSyncAt: now })
      this.emitProgress('')
      return { ok: true, updatedAt: now }
    } catch (err: any) {
      this.emitProgress('')
      if (!silent) {
        console.error('Cloud sync failed:', err)
      }
      return { ok: false, error: err?.message || '网络不可用，已保存在本地' }
    } finally {
      this.syncing = false
      this.emitProgress('')
    }
  }

  private bookKeyOf(title: string, format: string): string {
    return `${title}::${format || 'txt'}`
  }

  private async syncBooks(
    serverUrl: string,
    headers: Record<string, string>,
    embedded: boolean,
    remoteProgressList: SyncBookProgress[],
    deletedBooks: Record<string, number>
  ): Promise<void> {
    const credentials: RequestCredentials = embedded ? 'include' : 'omit'
    const listRes = await fetchWithTimeout(`${serverUrl}/breeze/books`, { headers, credentials }, 15000)
    if (!listRes.ok) return

    const listData = (await listRes.json()) as { books?: Array<{ bookKey: string; meta: BookMeta; updated: number }> }
    const remoteBooks = listData.books || []
    const remoteKeySet = new Set(remoteBooks.map((b) => b.bookKey))

    const localBooks = await storageService.getAllBooks()
    const localKeySet = new Set(localBooks.map((b) => this.bookKeyOf(b.title, b.format)))

    const progressByKey = new Map<string, SyncBookProgress>()
    for (const p of remoteProgressList) {
      progressByKey.set(this.bookKeyOf(p.title, p.format), p)
    }

    // 1. 拉取云端有但本地没有、且未被删除的书
    for (const rb of remoteBooks) {
      const delAt = deletedBooks[rb.bookKey] || 0
      if (delAt > 0 && delAt >= (rb.meta?.addedAt || rb.updated || 0)) {
        // 云端残留的已删书籍，顺手清理掉
        fetchWithTimeout(
          `${serverUrl}/breeze/books?key=${encodeURIComponent(rb.bookKey)}`,
          { method: 'DELETE', headers, credentials },
          10000
        ).catch(() => {})
        continue
      }
      if (localKeySet.has(rb.bookKey)) continue
      try {
        this.emitProgress(`正在下载《${rb.meta?.title || '电子书'}》…`)
        const detailRes = await fetchWithTimeout(
          `${serverUrl}/breeze/books?key=${encodeURIComponent(rb.bookKey)}`,
          { headers, credentials },
          30000
        )
        if (!detailRes.ok) continue
        const detail = (await detailRes.json()) as {
          meta: BookMeta
          outlines: ChapterOutline[]
          chapters: ChapterContent[]
        }
        if (!detail.meta || !Array.isArray(detail.chapters)) continue

        const remoteProg = progressByKey.get(rb.bookKey)
        const mergedMeta: BookMeta = {
          ...detail.meta,
          currentChapterIndex: remoteProg?.chapterIndex ?? detail.meta.currentChapterIndex ?? 0,
          currentPageIndex: remoteProg?.pageIndex ?? detail.meta.currentPageIndex ?? 0,
          progress: remoteProg?.progress ?? detail.meta.progress ?? 0,
          lastReadAt: Math.max(detail.meta.lastReadAt || 0, remoteProg?.lastReadAt || 0),
          pinned: remoteProg?.pinned ?? detail.meta.pinned ?? false,
          groupId: remoteProg?.groupId ?? detail.meta.groupId ?? 'all'
        }
        await storageService.saveBook(mergedMeta)
        await storageService.saveBookChapters(mergedMeta.id, detail.chapters)
        localKeySet.add(rb.bookKey)
      } catch {
        // 单本拉取失败不影响其他书籍
      }
    }

    // 2. 上传本地用户导入但云端没有的书（跳过内置示例书，按 140KB 分块避开 Nginx 体积限制）
    for (const lb of localBooks) {
      if (lb.id.startsWith('sample-')) continue
      const bKey = this.bookKeyOf(lb.title, lb.format)
      if (remoteKeySet.has(bKey)) continue
      try {
        const bundle = await storageService.getBookBundle(lb.id)
        if (!bundle || bundle.chapters.length === 0) continue

        const chunks: ChapterContent[][] = []
        let currentBatch: ChapterContent[] = []
        let currentBytes = 0
        const maxChunkChars = 140000

        for (const ch of bundle.chapters) {
          const chSize = JSON.stringify(ch).length
          if (currentBatch.length > 0 && currentBytes + chSize > maxChunkChars) {
            chunks.push(currentBatch)
            currentBatch = []
            currentBytes = 0
          }
          currentBatch.push(ch)
          currentBytes += chSize
        }
        if (currentBatch.length > 0) chunks.push(currentBatch)

        for (let i = 0; i < chunks.length; i++) {
          this.emitProgress(`正在上传《${lb.title}》(${i + 1}/${chunks.length})…`)
          const upRes = await fetchWithTimeout(
            `${serverUrl}/breeze/books`,
            {
              method: 'POST',
              headers,
              credentials,
              body: JSON.stringify({
                bookKey: bKey,
                meta: i === 0 ? lb : undefined,
                outlines: i === 0 ? bundle.outlines : undefined,
                chapters: chunks[i],
                chunkIndex: i,
                totalChunks: chunks.length
              })
            },
            25000
          )
          if (!upRes.ok) break
        }
        remoteKeySet.add(bKey)
      } catch {
        // 单本上传失败不影响其他书籍
      }
    }
  }

  private async buildLocalPayload(): Promise<SyncPayload> {
    const [settings, groups, bookmarks, notes, stats, books, readerName, deletedBooks] = await Promise.all([
      storageService.getKV<ReaderSettings>('settings'),
      storageService.getKV<BookGroup[]>('groups'),
      storageService.getBookmarks(),
      storageService.getNotes(),
      storageService.getStats(),
      storageService.getAllBooks(),
      storageService.getKV<string>('readerName'),
      this.getDeletedBooks()
    ])

    const bookProgress: SyncBookProgress[] = books.map((b) => ({
      bookId: b.id,
      title: b.title,
      format: b.format,
      chapterIndex: b.currentChapterIndex,
      pageIndex: b.currentPageIndex,
      progress: b.progress,
      lastReadAt: b.lastReadAt,
      pinned: b.pinned,
      groupId: b.groupId
    }))

    return {
      version: 2,
      updatedAt: Date.now(),
      readerName: readerName || undefined,
      settings,
      groups: groups || [],
      bookmarks,
      notes,
      stats,
      bookProgress,
      deletedBooks
    }
  }

  private async applyRemotePayload(payload: SyncPayload): Promise<void> {
    if (payload.deletedBooks && typeof payload.deletedBooks === 'object') {
      const localDeleted = await this.getDeletedBooks()
      const mergedDeleted: Record<string, number> = { ...localDeleted }
      for (const [k, ts] of Object.entries(payload.deletedBooks)) {
        mergedDeleted[k] = Math.max(mergedDeleted[k] || 0, Number(ts) || 0)
      }
      await storageService.setKV(DELETED_KEY, mergedDeleted)

      // 删除另一端已移除的书籍（包括内置示例书）
      const currentBooks = await storageService.getAllBooks()
      for (const b of currentBooks) {
        const k = this.bookKeyOf(b.title, b.format)
        const delAt = mergedDeleted[k] || 0
        if (delAt > 0 && (b.id.startsWith('sample-') || delAt >= (b.addedAt || 0))) {
          await storageService.deleteBook(b.id)
        }
      }
    }
    if (payload.readerName) {
      await storageService.setKV('readerName', payload.readerName)
    }
    if (payload.settings) {
      await storageService.setKV('settings', payload.settings)
    }
    if (Array.isArray(payload.groups)) {
      await storageService.setKV('groups', payload.groups)
    }
    if (Array.isArray(payload.bookmarks)) {
      for (const bm of payload.bookmarks) {
        await storageService.saveBookmark(bm)
      }
    }
    if (Array.isArray(payload.notes)) {
      for (const n of payload.notes) {
        await storageService.saveNote(n)
      }
    }
    if (Array.isArray(payload.stats)) {
      for (const s of payload.stats) {
        await storageService.saveDailyStat(s)
      }
    }
    if (Array.isArray(payload.bookProgress) && payload.bookProgress.length > 0) {
      const books = await storageService.getAllBooks()
      const byKey = new Map<string, SyncBookProgress>()
      for (const p of payload.bookProgress) {
        byKey.set(`${p.title}::${p.format}`, p)
        if (p.bookId) byKey.set(p.bookId, p)
      }

      for (const b of books) {
        const remote = byKey.get(`${b.title}::${b.format}`) || byKey.get(b.id)
        if (remote && (remote.lastReadAt || 0) > (b.lastReadAt || 0)) {
          await storageService.saveBook({
            ...b,
            currentChapterIndex: remote.chapterIndex,
            currentPageIndex: remote.pageIndex,
            progress: remote.progress,
            lastReadAt: remote.lastReadAt,
            pinned: remote.pinned ?? b.pinned,
            groupId: remote.groupId ?? b.groupId
          })
        }
      }
    }
  }
}

export const cloudSyncService = new CloudSyncService()
