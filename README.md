# Mayday Blue Web

Mayday Blue 网页版，基于 TanStack Start（React 19 + Vite 8 + Tailwind v4）。

和小程序对标的网页版，为大屏优化：歌词浏览、预设管理（我的预设、收藏、发现）、预设详情，以及多轨时间线预设编辑器。数据和账号都和小程序共用同一个 CloudBase 环境。

- 歌单、专辑和等宽字体读取小程序同一个 CloudBase 公开桶 `assets`。网关不允许浏览器跨域读取，所以由网页服务端读取，字体经 `/fonts/*` 转发。歌单同时缓存在 Worker 内存和 Cloudflare 边缘缓存里，超过 10 分钟后先返回旧的、在后台刷新；边缘缓存只在绑定自定义域名后生效，`*.workers.dev` 上没有。
- 编辑器可以载入本地音频对着波形编排。音频和波形存在浏览器的 IndexedDB 里，按关联歌曲共用，下次打开自动恢复，不会上传。
- 编辑器可以导入 LRC 歌词，写成时间轴文字或注释，可整体偏移对齐音频。
- 浏览器无法连接荧光棒，预设详情页只展示颜色总览和时间轴，不模拟播放。

## 本地开发

```sh
bun install
bun run dev:mock   # 不连 CloudBase，用内存 mock；登录页有「模拟确认」按钮
bun run dev        # 连真实 CloudBase，需要先按 .env.example 配置 .env
```

## 部署

部署在 Cloudflare Workers，用 `@cloudflare/vite-plugin` 构建，worker 名为 `mayday-blue`，配置在 `wrangler.jsonc`。`vite dev` 和 `vite preview` 都在本地的 Workers 运行时（workerd）里跑服务端代码。

```sh
bunx wrangler secret put TENCENTCLOUD_SECRET_ID
bunx wrangler secret put TENCENTCLOUD_SECRET_KEY
bun run deploy     # vite build，再 wrangler deploy
```

`bun run build && bun run preview` 可以在本地跑构建产物。注意 preview 读的是 `dist/server/.dev.vars`，不读根目录的 `.env`。`WXACODE_ENV_VERSION` 这类普通变量可以在 Cloudflare 控制台里设，部署时会保留。

`@cloudbase/signature-nodejs` 打了补丁（`patches/`）：它用 `util.debuglog` 打印签名中间值，Workers 里的 `debuglog` 总会输出，会把签名密钥写进日志。

## 登录是怎么工作的

1. 网页服务端调用 `auth` 云函数的 `createLogin`，拿到小程序码和 ticket。poll secret 存进 HttpOnly cookie，不会交给前端 JS。
2. 用户用微信扫码，打开小程序的 `pages/login/web` 页面并确认。云函数从小程序调用里拿到可信的 openid，写入这次登录。
3. 网页每 2 秒轮询一次 `pollLogin`。确认后拿到 session token，存进 HttpOnly cookie `mb_session`，有效期 30 天。
4. 之后服务端调用 `preset` 云函数时带上 `webSession`，云函数自己查 `web_session` 表来确认用户身份。

云函数和数据表在 [mayday.blue-mp](https://github.com/may-today/mayday.blue-mp) 仓库：`cloudfunctions/auth`、`cloudfunctions/preset` 和 `cloudbase/migrations/20261110060000_web_login.sql`。

## 目录

- `src/routes`：页面。
  - `/songs`、`/songs/$slug`：歌词浏览，含注音切换。提词器是独立网站 [screen.mayday.blue](https://screen.mayday.blue)，侧栏导航直接链过去。
  - `/presets?tab=mine|favorites|discover`：预设管理；`/presets/$id`：预设详情（颜色总览和时间轴，只展示），「扫码播放」弹窗展示打开小程序播放页的小程序码，点开才生成，图片由 `/preset-codes/$id` 调 `auth` 云函数的 `presetCode` 生成。
  - `/edit/new`（`?song=` 从歌曲开始，`?from=` 复制已有预设）、`/edit/$id`：预设编辑器，全屏，不带侧边栏。
  - `/api/presets/$id`：给场控台（stage.mayday.blue）按 ID 读预设的只读接口，返回名称、作者、时长和 MBP 文本。两个站同属 mayday.blue，场控台请求时浏览器会带上 `mb_session`，接口用这份登录调 `preset` 的 `get`，规则和详情页相同；跨域只对 `https://stage.mayday.blue` 开放（开发模式另外允许 localhost）。详情页「加入场控台」打开 `stage.mayday.blue/?preset=<id>`。
  - `/api/official`、`/api/official/$id`、`/api/official/$id/ticket`：给场控台列出已上架的官方预设、按 ID 读灯光帧、领自动同步的一分钟票据。都要登录，跨域范围与预设接口一致。灯光帧由 `preset` 的 `getOfficialFrames` 在云函数里解析，并用场控台页面的一次性公钥加密，本仓库公开，不要放入 .dat、下载链接或解析代码。
  - `/api/lyrics/$slug`：给场控台按歌曲读取关联歌词的公开接口，无需登录，返回 `{ slug, lines: [{ time, text }] }`，`time` 单位为毫秒。复用歌曲页的云端数据和服务端缓存，成功响应缓存 10 分钟；跨域范围与预设接口一致。场控台将已读取的歌词随演出单缓存、导出，播放和跳转不依赖实时请求。
  - `/login`：扫码登录。`_app` 是带侧边栏的布局。
- `src/domain`：和小程序共用的预设格式（MBP 1）、编辑操作和场控颜色表，复制自 mayday.blue-mp，改动时两边要同步。
- `src/editor`：编辑器的时间线、调色盘、检查器、源码面板、撤销历史、草稿、音频波形（含 IndexedDB 存储）和 LRC 导入。
- `src/lib/*.functions.ts`：server functions，浏览器通过 RPC 调用。
- `src/server/*.server.ts`：只在服务端运行，包括 CloudBase 调用、公开桶读取、cookie 读写和 mock。
