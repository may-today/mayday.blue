// /songs with nothing selected: the discography as typographic covers.
import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'

import { PageHeader } from '../../components/app-shell.tsx'
import { Kbd } from '../../components/ui.tsx'
import { SINGLES_ALBUM_ID } from '../../domain/song.ts'
import type { Album } from '../../domain/song.ts'

const songsRoute = getRouteApi('/_app/songs')

const AlbumCover = ({ album }: { album: Album }) => {
  const [first] = album.songs
  if (!first) {
    return null
  }
  const year = album.releaseDate?.slice(0, 4)
  const singles = album.id === SINGLES_ALBUM_ID
  return (
    <Link
      to="/songs/$slug"
      params={{ slug: first.slug }}
      className="group bg-surface hover:bg-[#181818] flex aspect-square flex-col rounded-[20px] p-5 transition-colors"
    >
      <span className="num text-faint text-[13px]">{year ?? (singles ? '单曲' : '')}</span>
      <span className="font-display mt-auto text-[clamp(22px,2vw,34px)] leading-[1.15] break-words text-text">
        {album.title}
      </span>
      <span className="text-muted mt-3 flex items-center justify-between text-[13px]">
        <span className="num">{album.songs.length} 首</span>
        <span className="font-display text-faint group-hover:text-muted min-w-0 truncate pl-3 transition-colors">
          {first.title}
        </span>
      </span>
    </Link>
  )
}

const SongsIndex = () => {
  const albums = songsRoute.useLoaderData()
  const songCount = albums.reduce((sum, album) => sum + album.songs.length, 0)
  const albumCount = albums.filter((album) => album.id !== SINGLES_ALBUM_ID).length

  return (
    <>
      <PageHeader title="全部歌曲" meta={`${albumCount} 张专辑 · ${songCount} 首`} />
      <div className="px-7 pt-6 pb-12">
        <p className="text-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] leading-relaxed">
          五月天的全部歌词，按专辑排列。选一首歌阅读歌词、投到大屏的舞台模式，或用它做应援灯预设。
          <span className="text-faint flex items-center gap-1.5">
            <Kbd>/</Kbd> 搜索歌名或歌词
          </span>
        </p>
        <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 min-[1800px]:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {albums.map((album) => (
            <AlbumCover key={album.id} album={album} />
          ))}
        </div>
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/songs/')({ component: SongsIndex })
