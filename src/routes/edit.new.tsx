import { createFileRoute, redirect } from '@tanstack/react-router'

import { emptyDocument, importLyrics } from '../domain/editor.ts'
import { parsePreset } from '../domain/mbp.ts'
import { Editor } from '../editor/editor.tsx'
import { getPreset } from '../lib/preset.functions.ts'
import { getSong, listSongIndex } from '../lib/song.functions.ts'

interface NewSearch {
  /** Start from this song, with its lyrics linked. */
  song?: string
  /** Start as a copy of this preset. */
  from?: string
}

const NewPresetPage = () => {
  const { doc, meta, song, songs } = Route.useLoaderData()
  const { viewer } = Route.useRouteContext()
  if (!viewer) {
    return null
  }
  return (
    <Editor
      key={`${doc.song ?? ''}:${meta.name}`}
      id={undefined}
      initialDoc={doc}
      initialMeta={meta}
      initialSong={song ?? undefined}
      songs={songs}
      viewer={viewer}
    />
  )
}

// Option order matters for type inference: validateSearch, then loaderDeps,
// then loader, then head.
// oxlint-disable-next-line sort-keys
export const Route = createFileRoute('/edit/new')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) {
      throw redirect({ to: '/login' })
    }
  },
  component: NewPresetPage,
  validateSearch: (search: Record<string, unknown>): NewSearch => ({
    ...(typeof search.song === 'string' ? { song: search.song } : {}),
    ...(typeof search.from === 'string' ? { from: search.from } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const songs = await listSongIndex()
    if (deps.from) {
      const source = await getPreset({ data: deps.from })
      const doc = parsePreset(source.content).document
      const song = doc.song ? await getSong({ data: doc.song }).catch(() => null) : null
      return {
        doc,
        meta: {
          description: source.description ?? '',
          name: `${source.name} 副本`.slice(0, 140),
          public: false,
          subName: source.subName ?? '',
        },
        song,
        songs,
      }
    }
    const song = deps.song ? await getSong({ data: deps.song }).catch(() => null) : null
    const hasLyrics = song?.detail.some((line) => line.text.trim()) ?? false
    const base = emptyDocument(song?.slug)
    return {
      doc: song && hasLyrics ? importLyrics(base, song.slug) : base,
      meta: { description: '', name: song?.title ?? '', public: false, subName: '' },
      song,
      songs,
    }
  },
  head: () => ({ meta: [{ title: '新建预设 · Mayday Blue' }] }),
})
