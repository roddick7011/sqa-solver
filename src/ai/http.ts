// AI API 共用請求工具
// OpenCode Go 的 POST 回應沒有任何 Access-Control-Allow-Origin，瀏覽器直接 fetch 會
// 只丟 "Failed to fetch"。因此這裡把 OpenCode 端點改寫到同源 proxy（Vercel rewrite /
// Vite proxy），並自動補 x-opencode-session 標頭。

const OPENCODE_PROXY_PATH = '/api/ai/opencode'
const OPENCODE_SESSION_KEY = 'sqa:opencode-session'

export function getOpenCodeSessionId(): string {
  try {
    let id = localStorage.getItem(OPENCODE_SESSION_KEY)
    if (!id) {
      id = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      localStorage.setItem(OPENCODE_SESSION_KEY, id)
    }
    return id
  } catch {
    return 'sqa-solver-session'
  }
}

export function normalizeBaseUrl(url: string): string {
  return (url || '').trim().replace(/\/+$/, '')
}

/**
 * 把使用者填的 OpenAI 相容 Base URL 轉成「瀏覽器實際要打」的 URL。
 * - OpenCode（https://opencode.ai/inference/go/openai/v1 等）→ 同源代理
 *   `${origin}/api/ai/opencode/<原 path>`
 * - 其他端點維持原樣
 */
export function resolveBrowserBaseUrl(baseUrl: string): string {
  const clean = normalizeBaseUrl(baseUrl)
  try {
    const u = new URL(clean)
    if (u.hostname === 'opencode.ai' || u.hostname.endsWith('.opencode.ai')) {
      // 只用 path（含 query 會干擾 proxy 路徑）
      return `${window.location.origin}${OPENCODE_PROXY_PATH}${u.pathname}`
    }
  } catch {
    // 相對路徑 / 無效 URL → 原樣
  }
  return clean
}

export function isOpenCodeBaseUrl(baseUrl: string): boolean {
  try {
    const u = new URL(normalizeBaseUrl(baseUrl))
    return u.hostname === 'opencode.ai' || u.hostname.endsWith('.opencode.ai')
  } catch {
    return false
  }
}

/** 若請求打的是同源 OpenCode proxy，補上 OpenCode 必要的 session header */
export function withOpenCodeHeaders(
  browserUrl: string,
  headers: Record<string, string>,
): Record<string, string> {
  if (headers['x-opencode-session']) return headers
  let isProxy = false
  try {
    const u = new URL(browserUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
    isProxy = u.hostname === 'opencode.ai' || u.hostname.endsWith('.opencode.ai') || u.pathname.startsWith(OPENCODE_PROXY_PATH)
  } catch {}
  if (!isProxy) return headers
  return { ...headers, 'x-opencode-session': getOpenCodeSessionId() }
}

/** fetch wrapper：把 CORS/網路錯誤翻成可讀訊息 */
export async function fetchAI(browserUrl: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(browserUrl, init)
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e
    throw new Error(
      '無法連線到 AI API（Failed to fetch）。\n' +
      '常見原因：① Base URL 或 API Key 填錯 ② 端點 CORS 不允許瀏覽器直接呼叫 ③ 網路 / VPN 問題。\n' +
      `實際請求：${browserUrl}`,
    )
  }
}
