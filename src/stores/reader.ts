import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type {
  BookMeta,
  Bookmark,
  ChapterContent,
  ChapterOutline,
  NoteColor,
  ReadingNote,
  SearchResult
} from '@/types/ebook'
import { storageService } from '@/core/storage'
import { useBookshelfStore } from './bookshelf'
import { generateId } from '@/utils/text'

export const useReaderStore = defineStore('reader', () => {
  const activeBookId = ref<string>('')
  const outlines = ref<ChapterOutline[]>([])
  const currentChapter = ref<ChapterContent | null>(null)
  const bookmarks = ref<Bookmark[]>([])
  const notes = ref<ReadingNote[]>([])
  const searchResults = ref<SearchResult[]>([])
  const searching = ref(false)
  const loading = ref(false)

  const chapterCache = new Map<string, ChapterContent>()

  const activeBook = computed<BookMeta | null>(() => {
    const shelf = useBookshelfStore()
    return shelf.books.find((b) => b.id === activeBookId.value) || null
  })

  async function openBook(bookId: string) {
    loading.value = true
    activeBookId.value = bookId
    searchResults.value = []
    try {
      const shelf = useBookshelfStore()
      if (!shelf.initialized) await shelf.init()

      const [loadedOutlines, loadedBookmarks, loadedNotes] = await Promise.all([
        storageService.getBookOutlines(bookId),
        storageService.getBookmarks(bookId),
        storageService.getNotes(bookId)
      ])

      outlines.value = loadedOutlines
      bookmarks.value = loadedBookmarks
      notes.value = loadedNotes

      const book = shelf.books.find((b) => b.id === bookId)
      const targetChapter = book ? Math.min(book.currentChapterIndex, Math.max(0, loadedOutlines.length - 1)) : 0
      await loadChapter(targetChapter)
    } finally {
      loading.value = false
    }
  }

  async function loadChapter(chapterIndex: number): Promise<ChapterContent | null> {
    if (!activeBookId.value) return null
    if (chapterIndex < 0 || (outlines.value.length > 0 && chapterIndex >= outlines.value.length)) {
      return null
    }
    const cacheKey = `${activeBookId.value}:${chapterIndex}`
    let ch = chapterCache.get(cacheKey) || null
    if (!ch) {
      ch = await storageService.getChapter(activeBookId.value, chapterIndex)
      if (ch) {
        if (chapterCache.size > 12) {
          const firstKey = chapterCache.keys().next().value
          if (firstKey) chapterCache.delete(firstKey)
        }
        chapterCache.set(cacheKey, ch)
      }
    }
    currentChapter.value = ch
    return ch
  }

  async function toggleBookmark(chapterIndex: number, chapterTitle: string, pageIndex: number, excerpt: string): Promise<boolean> {
    if (!activeBookId.value) return false
    const existing = bookmarks.value.find(
      (b) => b.chapterIndex === chapterIndex && b.pageIndex === pageIndex
    )
    if (existing) {
      await storageService.deleteBookmark(existing.id)
      bookmarks.value = bookmarks.value.filter((b) => b.id !== existing.id)
      await useBookshelfStore().refreshNotesAndBookmarks()
      return false
    }
    const bm: Bookmark = {
      id: generateId('bm'),
      bookId: activeBookId.value,
      chapterIndex,
      chapterTitle,
      pageIndex,
      excerpt: excerpt || chapterTitle,
      createdAt: Date.now()
    }
    await storageService.saveBookmark(bm)
    bookmarks.value = [bm, ...bookmarks.value]
    await useBookshelfStore().refreshNotesAndBookmarks()
    return true
  }

  async function deleteBookmark(id: string) {
    await storageService.deleteBookmark(id)
    bookmarks.value = bookmarks.value.filter((b) => b.id !== id)
    await useBookshelfStore().refreshNotesAndBookmarks()
  }

  async function addNote(
    chapterIndex: number,
    chapterTitle: string,
    paragraphIndex: number,
    quote: string,
    noteText: string,
    color: NoteColor = 'amber'
  ) {
    if (!activeBookId.value) return
    const item: ReadingNote = {
      id: generateId('note'),
      bookId: activeBookId.value,
      chapterIndex,
      chapterTitle,
      paragraphIndex,
      quote: quote.slice(0, 220),
      note: noteText.trim(),
      color,
      createdAt: Date.now()
    }
    await storageService.saveNote(item)
    notes.value = [item, ...notes.value]
    await useBookshelfStore().refreshNotesAndBookmarks()
  }

  async function deleteNote(id: string) {
    await storageService.deleteNote(id)
    notes.value = notes.value.filter((n) => n.id !== id)
    await useBookshelfStore().refreshNotesAndBookmarks()
  }

  async function search(keyword: string) {
    if (!activeBookId.value || !keyword.trim()) {
      searchResults.value = []
      return
    }
    searching.value = true
    try {
      searchResults.value = await storageService.searchInBook(activeBookId.value, keyword)
    } finally {
      searching.value = false
    }
  }

  function exportNotesMarkdown(): string {
    const title = activeBook.value?.title || '未命名书籍'
    const lines: string[] = [`# 《${title}》读书笔记`, '']
    if (notes.value.length === 0) {
      lines.push('暂无划线或笔记。')
    } else {
      for (const n of notes.value) {
        lines.push(`## ${n.chapterTitle}`)
        lines.push(`> ${n.quote}`)
        if (n.note) lines.push(`\n**想法**：${n.note}`)
        lines.push('')
      }
    }
    return lines.join('\n')
  }

  return {
    activeBookId,
    activeBook,
    outlines,
    currentChapter,
    bookmarks,
    notes,
    searchResults,
    searching,
    loading,
    openBook,
    loadChapter,
    toggleBookmark,
    deleteBookmark,
    addNote,
    deleteNote,
    search,
    exportNotesMarkdown
  }
})
