import { QueryClient } from '@tanstack/react-query'
import { createCollection } from '@tanstack/react-db'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import { getNotes } from './api'
import type { Note } from './types'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

type NotesCollection = ReturnType<typeof makeNotesCollection>

function makeNotesCollection(vid: string, lang: 'vie' | 'eng', board?: string) {
  return createCollection(
    queryCollectionOptions<Note, (ctx: { signal: AbortSignal }) => Promise<Note[]>>({
      id: `notes:${vid}:${lang}:${board || ''}`,
      queryKey: ['notes', vid, lang, board || ''] as const,
      queryClient,
      queryFn: async () => (await getNotes(vid, lang, board)).notes,
      getKey: (n) => `${n.id}`,
      staleTime: 0,
      refetchInterval: 4000,
    }),
  )
}

const cache = new Map<string, NotesCollection>()

export function notesCollection(vid: string, lang: 'vie' | 'eng', board?: string): NotesCollection {
  const key = `${vid}|${lang}|${board || ''}`
  let col = cache.get(key)
  if (!col) {
    col = makeNotesCollection(vid, lang, board)
    cache.set(key, col)
  }
  return col
}
