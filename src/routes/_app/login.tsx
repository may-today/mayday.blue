import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'

import { confirmMockLogin, pollLogin, startLogin } from '../../lib/session.functions.ts'
import { forgetViewer } from '../../lib/viewer.ts'

const POLL_INTERVAL_MS = 2000
const POLL_TIMEOUT_MS = 2 * 60 * 1000

type Phase =
  | { kind: 'loading' }
  | { kind: 'scan'; code: string; deadline: number; mock: boolean }
  | { kind: 'stopped'; message: string }
  | { kind: 'failed'; message: string }

const STOPPED_MESSAGES = {
  cancelled: '已在手机上取消',
  expired: '登录码已过期，请刷新页面重新获取',
  used: '这个登录码已经用过了',
} as const

const resolveDeadline = (expiresAt: string): number => {
  const localDeadline = Date.now() + POLL_TIMEOUT_MS
  const serverDeadline = Date.parse(expiresAt)
  return Number.isFinite(serverDeadline)
    ? Math.min(serverDeadline, localDeadline)
    : localDeadline
}

const LoginPage = () => {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })

  const begin = useCallback(async () => {
    setPhase({ kind: 'loading' })
    try {
      const login = await startLogin()
      setPhase({
        code: login.code,
        deadline: resolveDeadline(login.expiresAt),
        kind: 'scan',
        mock: login.mock,
      })
    } catch {
      setPhase({ kind: 'failed', message: '登录码生成失败，稍后再试' })
    }
  }, [])

  useEffect(() => {
    void begin()
  }, [begin])

  const deadline = phase.kind === 'scan' ? phase.deadline : null
  useEffect(() => {
    if (deadline === null) {
      return
    }
    let stopped = false
    let polling = false

    const stopWith = (message: string) => {
      if (stopped) {
        return
      }
      stopped = true
      clearInterval(timer)
      clearTimeout(timeout)
      setPhase({ kind: 'stopped', message })
    }

    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      setPhase({ kind: 'stopped', message: STOPPED_MESSAGES.expired })
      return
    }

    const timeout = setTimeout(
      () => stopWith(STOPPED_MESSAGES.expired),
      remaining
    )
    const timer = setInterval(async () => {
      if (stopped || polling) {
        return
      }
      if (Date.now() >= deadline) {
        stopWith(STOPPED_MESSAGES.expired)
        return
      }
      polling = true
      try {
        const result = await pollLogin()
        if (stopped || result.status === 'pending') {
          return
        }
        stopped = true
        clearInterval(timer)
        clearTimeout(timeout)
        if (result.status === 'confirmed') {
          forgetViewer()
          await router.invalidate()
          await router.navigate({ search: { tab: 'mine' }, to: '/presets' })
          return
        }
        setPhase({ kind: 'stopped', message: STOPPED_MESSAGES[result.status] })
      } catch {
        // A dropped poll is retried on the next tick until the timeout expires.
      } finally {
        polling = false
      }
    }, POLL_INTERVAL_MS)
    return () => {
      stopped = true
      clearInterval(timer)
      clearTimeout(timeout)
    }
  }, [deadline, router])

  return (
    <main className="flex min-h-[calc(100dvh-1px)] items-center justify-center px-6 py-16 max-[900px]:min-h-[calc(100dvh-48px)] max-md:px-4 max-md:py-6">
      <section className="bg-surface grid w-full max-w-[880px] grid-cols-[1fr_320px] gap-12 rounded-[20px] p-10 max-[760px]:grid-cols-1 max-md:gap-8 max-md:p-6">
        <div className="flex flex-col justify-center">
          <h1 className="text-[28px] font-semibold tracking-tight max-md:text-[24px]">用微信扫码登录</h1>
          <p className="text-muted mt-3 max-w-sm text-[15px] leading-relaxed">
            打开微信扫一扫，在 Mayday Blue 小程序里确认。登录后，小程序里的预设、收藏和署名都会同步到这里。
          </p>
          <ol className="text-muted mt-8 flex flex-col gap-3 text-[14px]">
            <li className="flex gap-3">
              <span className="bg-active text-text flex size-6 shrink-0 items-center justify-center rounded-full text-[12px]">1</span>
              <span>
                微信扫描<span className="max-[760px]:hidden">右侧</span>
                <span className="hidden max-[760px]:inline">下方</span>小程序码
              </span>
            </li>
            <li className="flex gap-3">
              <span className="bg-active text-text flex size-6 shrink-0 items-center justify-center rounded-full text-[12px]">2</span>
              在小程序里点「确认登录」
            </li>
            <li className="flex gap-3">
              <span className="bg-active text-text flex size-6 shrink-0 items-center justify-center rounded-full text-[12px]">3</span>
              这个页面会自动跳到你的预设
            </li>
          </ol>
        </div>

        <div className="flex flex-col items-center">
          <div className="relative flex aspect-square w-full max-w-[280px] items-center justify-center rounded-full bg-white">
            {phase.kind === 'scan' ? (
              <img src={phase.code} alt="Mayday Blue 小程序登录码" className="h-full w-full rounded-full" />
            ) : null}
            {phase.kind === 'loading' ? (
              <span className="text-[13px] text-[#6b6b6b]">正在生成登录码…</span>
            ) : null}
            {phase.kind === 'stopped' || phase.kind === 'failed' ? (
              <div className="flex flex-col items-center gap-3 px-8 text-center">
                <span className="text-[13px] text-[#404040]">{phase.message}</span>
                <button
                  type="button"
                  onClick={begin}
                  className="cursor-pointer rounded-full bg-black px-4 py-1.5 text-[13px] font-medium text-white"
                >
                  刷新登录码
                </button>
              </div>
            ) : null}
          </div>
          <p className="text-faint mt-4 text-[13px]">登录码 2 分钟内有效</p>
          {phase.kind === 'scan' && phase.mock ? (
            <button
              type="button"
              onClick={() => confirmMockLogin()}
              className="bg-active text-muted hover:text-text mt-4 w-full cursor-pointer rounded-full py-2 text-[13px]"
            >
              模拟在小程序里确认（本地 mock）
            </button>
          ) : null}
        </div>
      </section>
    </main>
  )
}

export const Route = createFileRoute('/_app/login')({
  beforeLoad: ({ context }) => {
    if (context.viewer) {
      throw redirect({ search: { tab: 'mine' }, to: '/presets' })
    }
  },
  component: LoginPage,
  head: () => ({ meta: [{ title: '登录 · Mayday Blue' }] }),
})
