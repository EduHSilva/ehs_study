import { resetSessionCache } from './useSessionCache'

export const AUTH_STORAGE_KEY = 'studyflow-auth'
export const UNAUTHORIZED_EVENT = 'studyflow:unauthorized'

if (!import.meta.env.VITE_API_BASE_URL && typeof console !== 'undefined') {
  console.warn(
    '[http] VITE_API_BASE_URL ausente: toda chamada à API falha (inclusive login). Defina no .env de web/ (dev local) ou no .env da raiz/CI (Docker).'
  )
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY)
  } catch {
    /* noop */
  }
}

export function notifyUnauthorized() {
  clearStoredSession()
  resetSessionCache()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
  }
}

export function getAuthToken(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    const token = parsed && typeof parsed === 'object' ? (parsed as { token?: unknown }).token : undefined
    return typeof token === 'string' && token ? token : null
  } catch {
    return null
  }
}

export function getStoredUserId(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    const id = parsed && typeof parsed === 'object' ? (parsed as { user?: { id?: unknown } }).user?.id : undefined
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}

// Padrão de resposta da API: tudo chega embrulhado em DefaultResponse e quem consome
// desembrulha com `unwrap`. Listas paginadas (quando existem) vêm em `data.items`.
export interface DefaultResponse<T> {
  message?: string | null
  data?: T | null
  links?: Record<string, string> | null
}

export function unwrap<T>(res: DefaultResponse<T>): T {
  if (res && res.data !== undefined && res.data !== null) return res.data
  throw new Error(res?.message ?? 'Resposta inesperada da API')
}

/**
 * Erro HTTP com o status e a `message` do `DefaultResponse` do backend. `code` preserva
 * `data.code` quando o backend sinaliza um fluxo específico (ex.: `GOOGLE_LINK_REQUIRED`).
 */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null = null) {
    super(message)
    this.name = 'ApiError'
  }
}

interface ErrorCodePayload {
  code?: unknown
  data?: unknown
}

export function extractErrorCode(body: ErrorCodePayload | null | undefined): string | null {
  const data = body?.data
  const dataCode = data && typeof data === 'object' ? (data as { code?: unknown }).code : undefined
  if (typeof dataCode === 'string' && dataCode.trim()) return dataCode
  if (typeof body?.code === 'string' && body.code.trim()) return body.code
  return null
}

export type PlanLimitFeature = 'abntReview' | 'simulation'

interface PlanLimitPayload {
  code?: unknown
  feature?: unknown
  limit?: unknown
  current?: unknown
  message?: unknown
}

/**
 * 402 `PLAN_LIMIT_EXCEEDED`: o backend responde fora do envelope `DefaultResponse` com
 * `{code, feature, limit, current, message}`. Mantemos o status e o corpo para a tela abrir
 * o modal de limite em vez de um erro genérico.
 */
export class PlanLimitExceededError extends ApiError {
  readonly code = 'PLAN_LIMIT_EXCEEDED'
  readonly feature: PlanLimitFeature | string | null
  readonly limit: number
  readonly current: number | null

  constructor(message: string, feature: string | null, limit: number, current: number | null) {
    super(message, 402)
    this.name = 'PlanLimitExceededError'
    this.feature = feature
    this.limit = limit
    this.current = current
  }
}

function clientTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

// O back resolve os dias de calendário no fuso do cliente (`X-Time-Zone`); sem isso o
// servidor usa o próprio fuso (UTC) e uma diária criada à noite no Brasil começa no dia
// seguinte, fazendo a conclusão de "hoje" ser recusada com 400.
function timeZoneHeader(): Record<string, string> {
  const zone = clientTimeZone()
  return zone ? { 'X-Time-Zone': zone } : {}
}

export async function httpClient<T>(path: string, init?: RequestInit): Promise<T> {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL
  if (!configuredBaseUrl) throw new Error('VITE_API_BASE_URL não configurada')
  // "/" significa same-origin: o nginx dos microservices encaminha /users, /tasks
  // e /study para o gateway. Sem remover a barra final evita "//users".
  const baseUrl = configuredBaseUrl.replace(/\/+$/, '')
  const token = getAuthToken()
  // FormData precisa que o browser defina o Content-Type (com o boundary do multipart).
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...timeZoneHeader(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...init?.headers
  }
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers })
  // 401 em login/cadastro é credencial inválida ou Google sem vínculo — não é sessão
  // expirada e não deve disparar o evento que derruba a sessão.
  const isAuthAttempt = path === '/users/auth/login' || path === '/users/auth/register'
  if (response.status === 401 && !isAuthAttempt) notifyUnauthorized()
  if (!response.ok) {
    const body = await response
      .clone()
      .json()
      .then((parsed: DefaultResponse<unknown> & PlanLimitPayload) => parsed)
      .catch(() => null)
    if (response.status === 402 && body?.code === 'PLAN_LIMIT_EXCEEDED') {
      const message = typeof body.message === 'string' && body.message.trim()
        ? body.message
        : `Falha na API (${response.status})`
      const feature = typeof body.feature === 'string' && body.feature ? body.feature : null
      const limit = typeof body.limit === 'number' ? body.limit : 0
      const current = typeof body.current === 'number' ? body.current : null
      throw new PlanLimitExceededError(message, feature, limit, current)
    }
    const message = typeof body?.message === 'string' && body.message ? body.message : null
    throw new ApiError(message || `Falha na API (${response.status})`, response.status, extractErrorCode(body))
  }
  return response.json() as Promise<T>
}
