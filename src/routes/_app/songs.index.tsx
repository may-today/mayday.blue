// /songs with nothing selected: the discography as album covers.
import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'

import otherSinglesCover from '../../assets/other-singles.svg'
import { PageHeader } from '../../components/app-shell.tsx'
import { Kbd } from '../../components/ui.tsx'
import { SINGLES_ALBUM_ID } from '../../domain/song.ts'
import type { Album } from '../../domain/song.ts'

const songsRoute = getRouteApi('/_app/songs')

/** The same album art as the mini program, served by /covers/$name. */
const COVER_FILES: Readonly<Record<string, string>> = {
  为爱而生: '6.webp',
  人生海海: '3.webp',
  后青春期的诗: '7.webp',
  时光机: '4.webp',
  爱情万岁: '2.webp',
  神的孩子都在跳舞: '5.webp',
  第一张创作专辑: '1.webp',
  第二人生: '8.webp',
  自传: '9.webp',
}

const coverImage = (album: Album): string | undefined => {
  if (album.id === SINGLES_ALBUM_ID) {
    return otherSinglesCover
  }
  const file = COVER_FILES[album.title]
  return file ? `/covers/${file}` : undefined
}

const AlbumCover = ({ album }: { album: Album }) => {
  const [failed, setFailed] = useState(false)
  const [first] = album.songs
  if (!first) {
    return null
  }
  const year = album.releaseDate?.slice(0, 4)
  const singles = album.id === SINGLES_ALBUM_ID
  const image = failed ? undefined : coverImage(album)
  return (
    <Link to="/songs/$slug" params={{ slug: first.slug }} className="group flex min-w-0 flex-col">
      <span className="bg-surface relative block aspect-square overflow-hidden rounded-[16px]">
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="font-display absolute inset-x-5 bottom-5 text-[clamp(22px,2vw,34px)] leading-[1.15] break-words">
            {album.title}
          </span>
        )}
      </span>
      <span className="font-display mt-3 truncate text-[16px]">{album.title}</span>
      <span className="text-faint num mt-0.5 text-[13px]">
        {[year ?? (singles ? '单曲' : ''), `${album.songs.length} 首`].filter(Boolean).join(' · ')}
      </span>
    </Link>
  )
}

const SongsIndex = () => {
  const { albums } = songsRoute.useLoaderData()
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
        <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-6 min-[1800px]:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {albums.map((album) => (
            <AlbumCover key={album.id} album={album} />
          ))}
        </div>
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/songs/')({ component: SongsIndex })
