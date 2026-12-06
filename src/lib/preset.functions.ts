import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'

import type { ParseIssue } from '../domain/mbp.ts'
import { callFunction, CloudError } from '../server/cloud.server.ts'
import { clearSession, readSessionToken } from '../server/session.server.ts'
import type {
  PresetDetail,
  PresetFields,
  PresetSummary,
  SaveResult,
} from './types.ts'

/** Calls `preset` as the logged-in user; sends the browser to /login otherwise. */
const callPreset = async <T>(data: Record<string, unknown>): Promise<T> => {
  const token = readSessionToken()
  if (!token) {
    throw redirect({ to: '/login' })
  }
  try {
    return await callFunction<T>('preset', { ...data, webSession: token })
  } catch (error) {
    if (error instanceof CloudError && error.code === 'UNAUTHENTICATED') {
      clearSession()
      throw redirect({ to: '/login' })
    }
    throw error
  }
}

const PRESET_ID = /^c[0-9a-z]{24}$/u
const SONG_SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/u

const readId = (value: unknown): string => {
  if (typeof value !== 'string' || !PRESET_ID.test(value)) {
    throw new Error('无效的预设 ID')
  }
  return value
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const listMyPresets = createServerFn({ method: 'GET' }).handler(() =>
  callPreset<PresetSummary[]>({ action: 'listMine' })
)

export const listFavoritePresets = createServerFn({ method: 'GET' }).handler(() =>
  callPreset<PresetSummary[]>({ action: 'listFavorites' })
)

/** Public presets matching `q`; empty `q` lists the newest public ones. */
export const searchPresets = createServerFn({ method: 'GET' })
  .validator((input: unknown) => {
    if (!isRecord(input)) {
      throw new Error('搜索参数格式不对')
    }
    const q = typeof input.q === 'string' ? input.q.trim().slice(0, 40) : ''
    const songs = Array.isArray(input.songs)
      ? input.songs.filter((slug): slug is string => typeof slug === 'string' && SONG_SLUG.test(slug)).slice(0, 20)
      : []
    return { longOnly: input.longOnly === true, q, songs }
  })
  .handler(({ data }) => callPreset<PresetSummary[]>({ action: 'search', ...data }))

export const listSongPresets = createServerFn({ method: 'GET' })
  .validator((song: unknown) => {
    if (typeof song !== 'string' || !SONG_SLUG.test(song)) {
      throw new Error('无效的歌曲 ID')
    }
    return song
  })
  .handler(({ data: song }) =>
    callPreset<{ mine: PresetSummary[]; public: PresetSummary[] }>({
      action: 'listBySong',
      song,
    })
  )

export const getPreset = createServerFn({ method: 'GET' })
  .validator(readId)
  .handler(
    ({ data: id }): Promise<PresetDetail> => callPreset<PresetDetail>({ action: 'get', id })
  )

const readFields = (input: Record<string, unknown>): PresetFields => {
  const text = (key: string): string | null =>
    typeof input[key] === 'string' ? (input[key] as string) : null
  const content = text('content')
  const name = text('name')
  if (content === null || name === null) {
    throw new Error('缺少标题或时间轴')
  }
  return {
    content,
    description: text('description'),
    name,
    public: input.public === true,
    subName: text('subName'),
  }
}

/** Turns a refused save into a message the editor shows next to the timeline. */
const toSaveResult = async (save: () => Promise<{ id: string }>): Promise<SaveResult> => {
  try {
    const { id } = await save()
    return { id, ok: true }
  } catch (error) {
    if (error instanceof CloudError && error.code !== 'UNAUTHENTICATED') {
      return { issues: error.issues as ParseIssue[], message: error.message, ok: false }
    }
    throw error
  }
}

export const createPreset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (!isRecord(input)) {
      throw new Error('预设格式不对')
    }
    return readFields(input)
  })
  .handler(({ data }) => toSaveResult(() => callPreset<{ id: string }>({ action: 'create', ...data })))

export const updatePreset = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (!isRecord(input)) {
      throw new Error('预设格式不对')
    }
    const changes: Record<string, unknown> = {}
    for (const key of ['name', 'subName', 'description', 'content'] as const) {
      if (typeof input[key] === 'string' || (input[key] === null && key !== 'name' && key !== 'content')) {
        changes[key] = input[key]
      }
    }
    if (typeof input.public === 'boolean') {
      changes.public = input.public
    }
    return { changes, id: readId(input.id) }
  })
  .handler(({ data }) =>
    toSaveResult(() => callPreset<{ id: string }>({ action: 'update', id: data.id, ...data.changes }))
  )

export const removePreset = createServerFn({ method: 'POST' })
  .validator(readId)
  .handler(({ data: id }) => callPreset<{ removed: true }>({ action: 'remove', id }))

export const setPresetFavorite = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    if (!isRecord(input) || typeof input.favorite !== 'boolean') {
      throw new Error('收藏设置格式不对')
    }
    return { favorite: input.favorite, id: readId(input.id) }
  })
  .handler(({ data }) => callPreset<{ favorite: boolean }>({ action: 'setFavorite', ...data }))

/** The 署名 shown on presets; required before the first save. */
export const setAuthorName = createServerFn({ method: 'POST' })
  .validator((name: unknown) => {
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('署名不能为空')
    }
    return name.trim()
  })
  .handler(({ data: name }) => callPreset<{ name: string }>({ action: 'setName', name }))
