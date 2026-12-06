import { createFileRoute, redirect } from '@tanstack/react-router'

import { parsePreset } from '../domain/mbp.ts'
import { Editor } from '../editor/editor.tsx'
import { getPreset } from '../lib/preset.functions.ts'
import { getSong, listSongIndex } from '../lib/song.functions.ts'

const EditPresetPage = () => {
  const { preset, song, songs } = Route.useLoaderData()
  const { viewer } = Route.useRouteContext()
  if (!viewer) {
    return null
  }
  return (
    <Editor
      // A different preset is a fresh editor with its own history.
      key={preset.id}
      id={preset.id}
      initialDoc={parsePreset(preset.content).document}
      initialMeta={{
        description: preset.description ?? '',
        name: preset.name,
        public: preset.public,
        subName: preset.subName ?? '',
      }}
      initialSong={song ?? undefined}
      songs={songs}
      viewer={viewer}
    />
  )
}

export const Route = createFileRoute('/edit/$id')({
  beforeLoad: ({ context }) => {
    if (!context.viewer) {
      throw redirect({ to: '/login' })
    }
  },
  component: EditPresetPage,
  loader: async ({ params }) => {
    const [preset, songs] = await Promise.all([getPreset({ data: params.id }), listSongIndex()])
    if (!preset.mine) {
      // Someone else's preset opens as a copy.
      throw redirect({ search: { from: preset.id }, to: '/edit/new' })
    }
    const song = preset.song ? await getSong({ data: preset.song }).catch(() => null) : null
    return { preset, song, songs }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `编辑 ${loaderData?.preset.name ?? '预设'} · Mayday Blue` }],
  }),
  // Saving updates the preset in place; never reload it under the editor.
  staleTime: Number.POSITIVE_INFINITY,
})
