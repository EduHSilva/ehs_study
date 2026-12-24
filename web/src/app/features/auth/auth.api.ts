import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type { AuthSession, LoginPayload, RegisterInput, RegisterPayload } from './types'

function toAuthUser(payload: LoginPayload): AuthSession['user'] {
  return {
    id: payload.id,
    name: payload.username,
    email: payload.email,
    course: payload.course ?? undefined,
    avatarUrl: payload.avatarUrl ?? undefined,
    cpf: payload.cpf ?? undefined,
    googleLinked: payload.googleLinked === true,
    googleEmail: payload.googleEmail ?? null
  }
}

/**
 * `login` responde 202 (envelope sem `data`) quando a conta existe mas ainda
 * não tem acesso ao app: o e-mail de confirmação foi enviado, não é erro.
 */
export class AppAccessEmailSentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AppAccessEmailSentError'
  }
}

function toSession(res: DefaultResponse<LoginPayload>): AuthSession {
  if (!res.data) {
    throw new AppAccessEmailSentError(res.message || 'Enviamos as instruções de acesso para o seu e-mail.')
  }
  const payload = res.data
  if (!payload.token) throw new Error('Login sem token')
  return { token: payload.token, user: toAuthUser(payload) }
}

export async function login(credentials: { email: string; password: string }): Promise<AuthSession> {
  const res = await httpClient<DefaultResponse<LoginPayload>>('/users/auth/login', {
    method: 'POST',
    body: JSON.stringify({ ...credentials, app: 'STUDY' })
  })
  return toSession(res)
}

// O mesmo `POST /auth/login`: o `AuthRequestDTO` do back aceita `tokenGmail` no lugar de
// email/senha. O front manda o ID token (JWT) que o Google Identity Services devolve.
export async function loginWithGoogle(idToken: string): Promise<AuthSession> {
  const res = await httpClient<DefaultResponse<LoginPayload>>('/users/auth/login', {
    method: 'POST',
    body: JSON.stringify({ tokenGmail: idToken, app: 'STUDY' })
  })
  return toSession(res)
}

export async function me(): Promise<AuthSession> {
  const res = await httpClient<DefaultResponse<LoginPayload>>('/users/auth/me')
  const payload = unwrap(res)
  return { token: payload.token ?? '', user: toAuthUser(payload) }
}

// O cadastro responde 202 genérico (inclusive quando o e-mail já existe); não exigir `data`.
export async function register(input: RegisterInput): Promise<RegisterPayload | null> {
  const res = await httpClient<DefaultResponse<RegisterPayload>>('/users/auth/register', {
    method: 'POST',
    body: JSON.stringify(input)
  })
  return res.data ?? null
}

export async function updateUserName(id: string, username: string): Promise<RegisterPayload> {
  const res = await httpClient<DefaultResponse<RegisterPayload>>(`/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ username })
  })
  return unwrap(res)
}

// As respostas de vínculo/desvínculo trazem a mensagem do backend (200) e podem vir com
// `data` vazio; o usuário atualizado é buscado em `/auth/me`.
export async function linkGoogle(idToken: string): Promise<string> {
  const res = await httpClient<DefaultResponse<unknown>>('/users/auth/google/link', {
    method: 'POST',
    body: JSON.stringify({ tokenGmail: idToken })
  })
  return res.message || 'Conta Google vinculada com sucesso'
}

export async function unlinkGoogle(): Promise<string> {
  const res = await httpClient<DefaultResponse<unknown>>('/users/auth/google/unlink', {
    method: 'DELETE'
  })
  return res.message || 'Conta Google desvinculada com sucesso'
}
