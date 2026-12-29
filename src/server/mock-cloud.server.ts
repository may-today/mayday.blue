// Server-only: an in-memory stand-in for the `auth` and `preset` cloud
// functions, used when CLOUDBASE_MOCK=1 so the site runs without CloudBase.
// The preset half follows cloudfunctions/preset/server.ts in mayday.blue-mp.
import { randomBytes } from 'node:crypto'

import {
  colorPoints,
  formatTime,
  parsePreset,
  presetDuration,
  presetStrip,
  serializePreset,
} from '@may-today/mbp'

const LOGIN_TTL_MS = 2 * 60 * 1000
const ME = 'mock-openid-me'
const OTHER = 'mock-openid-other'

interface MockLogin {
  pollSecret: string
  status: 'pending' | 'confirmed' | 'cancelled' | 'used'
  expiresAt: number
}

interface MockPreset {
  id: string
  author: string
  name: string
  subName: string | null
  description: string | null
  content: string
  public: boolean
  createdAt: string
  updatedAt: string
}

const logins = new Map<string, MockLogin>()
const sessions = new Map<string, string>()
const userNames = new Map<string, string | null>([
  [ME, 'Diu'],
  [OTHER, '阿紫'],
])
const favorites = new Set<string>()

const BASE36 = 36
const newId = (): string => {
  const time = Date.now().toString(BASE36).padStart(8, '0')
  const random = [...randomBytes(16)].map((byte) => (byte % BASE36).toString(BASE36)).join('')
  return `c${time}${random}`
}

/** A believable show: a colour per section, flashes on the chorus, off at the end. */
const showContent = (
  song: string | null,
  sections: [seconds: number, color: string, cue?: string][],
  lyrics = false
): string => {
  const lines = ['@mbp 1']
  if (song) {
    lines.push(`@song ${song}`)
  }
  if (lyrics && song) {
    lines.push(`@lyrics ${song}`)
  }
  lines.push('')
  for (const [seconds, color, cue] of sections) {
    lines.push(`${formatTime(seconds * 1000)} ${color}`)
    if (cue) {
      lines.push(`${formatTime(seconds * 1000)} > ${cue}`)
    }
  }
  return `${lines.join('\n')}\n`
}

const seed: MockPreset[] = [
  {
    author: ME,
    content: showContent(
      'jue-jiang',
      [
        [0.5, 'blu2', '前奏 举起来'],
        [18, 'blu4'],
        [49, 'sky4'],
        [64.5, 'whi4', '副歌 全场白'],
        [65, 'whiT'],
        [80, 'blu4'],
        [112, 'sky3'],
        [128, 'whi4', '第二遍副歌'],
        [144, 'bluT'],
        [176, 'pur4', '间奏'],
        [192, 'whi4'],
        [208.5, 'rai4', '最后一遍 彩虹'],
        [240, 'whiT'],
        [258, 'off4'],
      ],
      true
    ),
    createdAt: '2026-11-01T08:00:00.000Z',
    description: '副歌全场白光，最后一段换成彩虹。',
    id: 'cmock00000000000000000001',
    name: '倔强',
    public: true,
    subName: '2026 回到那一天',
    updatedAt: '2026-11-28T12:00:00.000Z',
  },
  {
    author: ME,
    content: showContent('wen-rou', [
      [0, 'sky1'],
      [26.5, 'sky2'],
      [58, 'sky4', '副歌'],
      [90, 'blu3'],
      [122, 'sky4'],
      [186, 'whi4'],
      [266, 'off4'],
    ]),
    createdAt: '2026-11-03T08:00:00.000Z',
    description: null,
    id: 'cmock00000000000000000002',
    name: '温柔',
    public: false,
    subName: '慢歌只用天蓝',
    updatedAt: '2026-11-20T09:30:00.000Z',
  },
  {
    author: ME,
    content: showContent(null, [
      [0.5, 'pur4', '开场倒数'],
      [10, 'pin4'],
      [20, 'pur3'],
      [30.2, 'purT'],
      [40, 'off4'],
    ]),
    createdAt: '2026-11-05T08:00:00.000Z',
    description: '开场前 40 秒的倒数灯。',
    id: 'cmock00000000000000000003',
    name: '开场倒数',
    public: false,
    subName: null,
    updatedAt: '2026-11-05T12:00:00.000Z',
  },
  {
    author: OTHER,
    content: showContent(
      'gan-bei',
      [
        [0, 'yel2'],
        [32, 'yel4'],
        [70, 'ora4', '干杯！'],
        [102, 'yel3'],
        [150, 'oraT'],
        [182, 'whi4'],
        [286, 'off4'],
      ],
      true
    ),
    createdAt: '2026-10-21T08:00:00.000Z',
    description: '暖色系，第二段副歌橙色闪。',
    id: 'cmock00000000000000000004',
    name: '干杯',
    public: true,
    subName: '暖黄应援',
    updatedAt: '2026-11-25T08:00:00.000Z',
  },
  {
    author: OTHER,
    content: showContent('pai-dui-dong-wu', [
      [0, 'redT'],
      [16, 'rai4'],
      [48, 'yelT'],
      [80, 'skyT'],
      [112, 'rai4'],
      [160, 'purT'],
      [246, 'off4'],
    ]),
    createdAt: '2026-10-11T08:00:00.000Z',
    description: null,
    id: 'cmock00000000000000000005',
    name: '派对动物',
    public: true,
    subName: '全程闪',
    updatedAt: '2026-11-18T08:00:00.000Z',
  },
]

const presets = new Map(seed.map((preset) => [preset.id, preset]))
favorites.add(`${ME}:cmock00000000000000000004`)

/** Details only: the frames need the real files. */
const officialShows = [
  { durationMs: 6_625_000, id: 'mock-online-concert', name: '线上跨年演唱会', subName: null },
]

const ok = (data: unknown) => ({ data, ok: true })
const fail = (code: string, message: string, issues?: unknown[]) => ({
  ok: false as const,
  error: { code, message, ...(issues ? { issues } : {}) },
})

const mockCode = (ticket: string): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="100" fill="#f0f0f0"/><text x="100" y="96" font-family="monospace" font-size="16" text-anchor="middle" fill="#999">MOCK CODE</text><text x="100" y="120" font-family="monospace" font-size="10" text-anchor="middle" fill="#bbb">${ticket.slice(0, 12)}</text></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

const handleAuth = (data: Record<string, unknown>) => {
  const ticket = String(data.ticket ?? '')
  switch (data.action) {
    case 'createLogin': {
      const newTicket = randomBytes(12).toString('hex')
      const pollSecret = randomBytes(32).toString('base64url')
      const expiresAt = Date.now() + LOGIN_TTL_MS
      logins.set(newTicket, { expiresAt, pollSecret, status: 'pending' })
      return ok({
        code: mockCode(newTicket),
        expiresAt: new Date(expiresAt).toISOString(),
        pollSecret,
        ticket: newTicket,
      })
    }
    case 'pollLogin': {
      const login = logins.get(ticket)
      if (!login || login.pollSecret !== data.pollSecret) {
        return fail('NOT_FOUND', '登录不存在')
      }
      if (login.status === 'pending') {
        return ok({ status: login.expiresAt <= Date.now() ? 'expired' : 'pending' })
      }
      if (login.status !== 'confirmed') {
        return ok({ status: login.status })
      }
      login.status = 'used'
      const token = randomBytes(32).toString('base64url')
      sessions.set(token, ME)
      return ok({ status: 'confirmed', token, user: { name: userNames.get(ME) } })
    }
    case 'me': {
      const openid = sessions.get(String(data.webSession))
      return openid
        ? ok({ name: userNames.get(openid) ?? null })
        : fail('UNAUTHENTICATED', '登录已过期，请重新登录')
    }
    case 'presetCode':
      return sessions.has(String(data.webSession))
        ? ok({ code: mockCode(String(data.id)) })
        : fail('UNAUTHENTICATED', '登录已过期，请重新登录')
    case 'logout':
      sessions.delete(String(data.webSession))
      return ok({ loggedOut: true })
    default:
      return fail('UNKNOWN_ACTION', `不支持的操作 ${String(data.action)}`)
  }
}

const summary = (preset: MockPreset, openid: string) => {
  const { document } = parsePreset(preset.content)
  return {
    author: { name: userNames.get(preset.author) ?? null },
    colorCount: colorPoints(document).length,
    durationMs: presetDuration(document),
    id: preset.id,
    mine: preset.author === openid,
    name: preset.name,
    public: preset.public,
    song: document.song ?? null,
    strip: presetStrip(document),
    subName: preset.subName,
    updatedAt: preset.updatedAt,
  }
}

const detail = (preset: MockPreset, openid: string) => ({
  ...summary(preset, openid),
  content: preset.content,
  createdAt: preset.createdAt,
  description: preset.description,
  favorite: favorites.has(`${openid}:${preset.id}`),
})

const newestFirst = (a: MockPreset, b: MockPreset): number =>
  b.updatedAt.localeCompare(a.updatedAt)

const optionalText = (value: unknown): string | null | undefined => {
  if (value === undefined) {
    return undefined
  }
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Validates content the way the cloud function does and normalizes it. */
const checkContent = (
  content: unknown
): ReturnType<typeof fail> | { content: string; ok: true } => {
  if (typeof content !== 'string') {
    return fail('BAD_REQUEST', '缺少时间轴')
  }
  const { document, errors } = parsePreset(content)
  if (errors.length > 0) {
    return fail('INVALID_CONTENT', '时间轴有错误', errors.slice(0, 20))
  }
  return { content: serializePreset(document), ok: true as const }
}

const handlePreset = (data: Record<string, unknown>) => {
  const openid = sessions.get(String(data.webSession))
  if (!openid) {
    return fail('UNAUTHENTICATED', '请在微信里打开')
  }
  const all = [...presets.values()]
  switch (data.action) {
    case 'listMine':
      return ok(all.filter((p) => p.author === openid).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).map((p) => summary(p, openid)))
    case 'listFavorites':
      return ok(all.filter((p) => favorites.has(`${openid}:${p.id}`)).map((p) => summary(p, openid)))
    case 'listBySong': {
      const rows = all
        .filter((p) => summary(p, openid).song === data.song && (p.public || p.author === openid))
        .toSorted(newestFirst)
        .map((p) => summary(p, openid))
      return ok({ mine: rows.filter((p) => p.mine), public: rows.filter((p) => !p.mine) })
    }
    case 'search': {
      const q = String(data.q ?? '').trim().toLowerCase()
      const songs = Array.isArray(data.songs) ? data.songs : []
      const byId = presets.get(q)
      if (byId) {
        return ok([summary(byId, openid)])
      }
      const rows = all
        .filter((p) => p.public)
        .map((p) => summary(p, openid))
        .filter((p) =>
          !q && songs.length === 0
            ? true
            : (q && (p.name.toLowerCase().includes(q) || (p.subName ?? '').toLowerCase().includes(q))) ||
              (p.song !== null && songs.includes(p.song))
        )
        .filter((p) => data.longOnly !== true || p.durationMs >= 600_000)
      return ok(rows)
    }
    case 'get': {
      const preset = presets.get(String(data.id))
      return preset ? ok(detail(preset, openid)) : fail('NOT_FOUND', '预设不存在')
    }
    case 'listOfficial':
      return ok(officialShows)
    case 'getOfficialFrames': {
      const show = officialShows.find(({ id }) => id === data.id)
      if (!show) {
        return fail('NOT_FOUND', '预设不存在')
      }
      return data.key ? fail('UNAVAILABLE', '本地没有灯光数据') : ok({ ...show, updatedAt: '2026-12-01T00:00:00.000Z' })
    }
    case 'create': {
      if (!userNames.get(openid)) {
        return fail('BAD_REQUEST', '请先填写署名')
      }
      const name = optionalText(data.name)
      if (!name) {
        return fail('BAD_REQUEST', '标题不能为空')
      }
      const checked = checkContent(data.content)
      if (!checked.ok) {
        return checked
      }
      const now = new Date().toISOString()
      const preset: MockPreset = {
        author: openid,
        content: checked.content,
        createdAt: now,
        description: optionalText(data.description) ?? null,
        id: newId(),
        name,
        public: data.public === true,
        subName: optionalText(data.subName) ?? null,
        updatedAt: now,
      }
      presets.set(preset.id, preset)
      return ok({ id: preset.id })
    }
    case 'update': {
      const preset = presets.get(String(data.id))
      if (!preset || preset.author !== openid) {
        return fail('NOT_FOUND', '预设不存在')
      }
      if (!userNames.get(openid)) {
        return fail('BAD_REQUEST', '请先填写署名')
      }
      if (data.name !== undefined && !optionalText(data.name)) {
        return fail('BAD_REQUEST', '标题不能为空')
      }
      let { content } = preset
      if (data.content !== undefined) {
        const checked = checkContent(data.content)
        if (!checked.ok) {
          return checked
        }
        ;({ content } = checked)
      }
      presets.set(preset.id, {
        ...preset,
        content,
        description: optionalText(data.description) === undefined ? preset.description : (optionalText(data.description) ?? null),
        name: optionalText(data.name) ?? preset.name,
        public: typeof data.public === 'boolean' ? data.public : preset.public,
        subName: optionalText(data.subName) === undefined ? preset.subName : (optionalText(data.subName) ?? null),
        updatedAt: new Date().toISOString(),
      })
      return ok({ id: preset.id })
    }
    case 'remove': {
      const preset = presets.get(String(data.id))
      if (!preset || preset.author !== openid) {
        return fail('NOT_FOUND', '预设不存在')
      }
      presets.delete(preset.id)
      return ok({ removed: true })
    }
    case 'setFavorite': {
      const key = `${openid}:${String(data.id)}`
      if (data.favorite === true) {
        favorites.add(key)
      } else {
        favorites.delete(key)
      }
      return ok({ favorite: data.favorite === true })
    }
    case 'setName': {
      const name = optionalText(data.name)
      if (!name) {
        return fail('BAD_REQUEST', '昵称不能为空')
      }
      userNames.set(openid, name)
      return ok({ name })
    }
    default:
      return fail('UNKNOWN_ACTION', `不支持的操作 ${String(data.action)}`)
  }
}

/** Confirms the newest pending login, as scanning in the mini program would. */
export const confirmNewestMockLogin = (): boolean => {
  const pending = [...logins.values()].filter(({ status }) => status === 'pending')
  const newest = pending.at(-1)
  if (!newest) {
    return false
  }
  newest.status = 'confirmed'
  return true
}

export const callMockFunction = (
  name: 'audioSyncPreview' | 'auth' | 'preset',
  data: Record<string, unknown>
): Promise<unknown> => {
  // Matching needs the real recordings, so the mock shows offer no sync.
  if (name === 'audioSyncPreview') {
    return Promise.resolve({ code: 'unavailable', ok: false })
  }
  return Promise.resolve(name === 'auth' ? handleAuth(data) : handlePreset(data))
}
