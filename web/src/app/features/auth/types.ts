export interface Credentials { identifier: string; password: string }

export interface AuthUser {
  id: string
  name: string
  email: string
  course?: string
  avatarUrl?: string
  cpf?: string
  googleLinked?: boolean
  googleEmail?: string | null
}

export interface AuthSession { token: string; user: AuthUser }

export interface RegisterInput {
  email: string
  username: string
  password: string
  cpf: string
  role: string
  /** ID token do Google para já vincular a conta no cadastro (write-only). */
  tokenGmail?: string
}

export interface LoginPayload {
  id: string
  username: string
  email: string
  lastLogin: string | null
  token: string | null
  course?: string | null
  avatarUrl?: string | null
  cpf?: string | null
  googleLinked?: boolean | null
  googleEmail?: string | null
}

export interface RegisterPayload {
  id: string
  createdDate: string | null
  email: string
  username: string
  status: string
  roles: string[]
  companyName: string | null
}
