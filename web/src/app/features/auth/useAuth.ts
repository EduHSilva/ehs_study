import { computed, ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import {
  ApiError,
  AUTH_STORAGE_KEY,
  notifyUnauthorized,
  UNAUTHORIZED_EVENT
} from '../../composables/httpClient'
import { resetSessionCache } from '../../composables/useSessionCache'
import { navigate } from '../../composables/useNavigation'
import { AppAccessEmailSentError, linkGoogle as linkGoogleRequest, login as loginRequest, loginWithGoogle as googleLoginRequest, me as meRequest, register as registerRequest, unlinkGoogle as unlinkGoogleRequest, updateUserName } from './auth.api'
import { normalizeCpf } from './cpf'
import { decodeGoogleIdToken } from './googleToken'
import { emailsMatch, validateCpf, validateEmail, validateLoginIdentifier, validatePassword, validateUsername } from './validation'
import type { AuthSession, Credentials, RegisterInput } from './types'

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    return parsed && typeof parsed.token === 'string' && !!parsed.user ? parsed : null
  } catch {
    return null
  }
}

function persistSession(session: AuthSession) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
}

const validateCredentials = (credentials: Credentials): string | null => {
  const { t } = useI18n()
  const identifierError = validateLoginIdentifier(credentials.identifier)
  if (identifierError) return t(identifierError)
  const passwordError = validatePassword(credentials.password)
  if (passwordError) return t(passwordError)
  return null
}

const session = ref<AuthSession | null>(readStoredSession())
const pending = ref(false)
const error = ref<string | null>(null)
/** 202 do login: conta sem acesso ao app, instruções enviadas por e-mail. */
const emailSent = ref<string | null>(null)
const isAuthenticated = computed(() => session.value !== null)

const registerPending = ref(false)
const registerError = ref<string | null>(null)
/** Status HTTP do último erro de cadastro (409 = CPF já cadastrado). */
const registerErrorStatus = ref<number | null>(null)
const registerSuccess = ref(false)

/** 409 `GOOGLE_LINK_REQUIRED`: pede a senha da conta existente para vincular o Google e entrar. */
const googleLinkRequired = ref<{ email: string; idToken: string } | null>(null)
const googleLinkPending = ref(false)
const googleLinkError = ref<string | null>(null)

function doLogout() {
  notifyUnauthorized()
  session.value = null
  navigate('dashboard')
}

if (typeof window !== 'undefined') {
  window.addEventListener(UNAUTHORIZED_EVENT, () => {
    session.value = null
    navigate('dashboard')
  })
}

async function login(identifier: string, password: string): Promise<boolean> {
  const credentials = { identifier: identifier.trim(), password }
  const invalidReason = validateCredentials(credentials)
  if (invalidReason) {
    error.value = invalidReason
    return false
  }
  pending.value = true
  error.value = null
  emailSent.value = null
  try {
    const nextSession = await loginRequest(credentials)
    resetSessionCache()
    session.value = nextSession
    persistSession(session.value)
    navigate('dashboard')
    return true
  } catch (e) {
    if (e instanceof AppAccessEmailSentError) {
      emailSent.value = e.message
      return false
    }
    error.value = e instanceof ApiError && e.message ? e.message : useI18n().t('loginFailed')
    return false
  } finally {
    pending.value = false
  }
}

async function loginWithGoogle(idToken: string): Promise<boolean> {
  pending.value = true
  error.value = null
  emailSent.value = null
  googleLinkError.value = null
  try {
    const nextSession = await googleLoginRequest(idToken)
    resetSessionCache()
    session.value = nextSession
    persistSession(session.value)
    navigate('dashboard')
    return true
  } catch (e) {
    if (e instanceof AppAccessEmailSentError) {
      emailSent.value = e.message
      return false
    }
    if (e instanceof ApiError && e.status === 409 && e.code === 'GOOGLE_LINK_REQUIRED') {
      // Conta com o e-mail Google já existe sem vínculo: pede a senha para vincular e entrar.
      googleLinkRequired.value = { email: decodeGoogleIdToken(idToken).email ?? '', idToken }
      googleLinkError.value = null
      return false
    }
    if (e instanceof ApiError && e.status === 401) {
      // Login com Google sem vínculo: o backend não cria conta e orienta a entrar por
      // e-mail/senha para vincular no perfil. Mostra a orientação, não "sessão expirada".
      error.value = e.message || useI18n().t('googleLoginUnlinked')
      return false
    }
    error.value = e instanceof ApiError && e.message ? e.message : useI18n().t('googleLoginFailed')
    return false
  } finally {
    pending.value = false
  }
}

/** Confirma a senha no modal de vínculo (`tokenGmail` + senha, sem `email`). */
async function confirmGoogleLink(password: string): Promise<boolean> {
  const prompt = googleLinkRequired.value
  if (!prompt || googleLinkPending.value) return false
  const passwordError = validatePassword(password)
  if (passwordError) {
    googleLinkError.value = useI18n().t(passwordError)
    return false
  }
  googleLinkPending.value = true
  googleLinkError.value = null
  try {
    const nextSession = await googleLoginRequest(prompt.idToken, password)
    resetSessionCache()
    session.value = nextSession
    persistSession(session.value)
    googleLinkRequired.value = null
    navigate('dashboard')
    return true
  } catch (e) {
    if (e instanceof AppAccessEmailSentError) {
      googleLinkRequired.value = null
      emailSent.value = e.message
      return false
    }
    if (e instanceof ApiError && (e.status === 400 || e.status === 409) && e.message) {
      googleLinkError.value = e.message
      return false
    }
    googleLinkError.value = e instanceof ApiError && e.message ? e.message : useI18n().t('googleLoginFailed')
    return false
  } finally {
    googleLinkPending.value = false
  }
}

function cancelGoogleLink() {
  googleLinkRequired.value = null
  googleLinkError.value = null
}

function logout() {
  doLogout()
}

async function initAuth(): Promise<void> {
  const stored = readStoredSession()
  if (!stored) return
  try {
    const fresh = await meRequest()
    // `/users/auth/me` renova o token (expiração deslizante). Se não devolver `id`,
    // preserva o do login — sem ele o header X-User-ID some e a listagem de tasks
    // volta vazia.
    session.value = {
      token: fresh.token || stored.token,
      user: { ...fresh.user, id: fresh.user.id || stored.user.id }
    }
    persistSession(session.value)
  } catch {
    doLogout()
  }
}

async function refreshCurrentUser(): Promise<void> {
  const current = session.value
  if (!current) return
  const fresh = await meRequest()
  session.value = {
    token: fresh.token || current.token,
    user: { ...fresh.user, id: fresh.user.id || current.user.id }
  }
  persistSession(session.value)
}

async function register(input: Omit<RegisterInput, 'role'>): Promise<boolean> {
  const { t } = useI18n()
  const email = input.email.trim()
  const username = input.username.trim()
  const cpf = normalizeCpf(input.cpf)
  const emailError = validateEmail(email)
  if (emailError) {
    registerError.value = t(emailError)
    registerErrorStatus.value = null
    return false
  }
  const usernameError = validateUsername(username)
  if (usernameError) {
    registerError.value = t(usernameError)
    registerErrorStatus.value = null
    return false
  }
  const passwordError = validatePassword(input.password)
  if (passwordError) {
    registerError.value = t(passwordError)
    registerErrorStatus.value = null
    return false
  }
  const cpfError = validateCpf(cpf)
  if (cpfError) {
    registerError.value = t(cpfError)
    registerErrorStatus.value = null
    return false
  }
  registerPending.value = true
  registerError.value = null
  registerErrorStatus.value = null
  registerSuccess.value = false
  try {
    const tokenGmail = input.tokenGmail?.trim()
    await registerRequest({
      email,
      username,
      password: input.password,
      cpf,
      role: 'STUDY',
      ...(tokenGmail ? { tokenGmail } : {})
    })
    registerSuccess.value = true
    return true
  } catch (e) {
    registerError.value = e instanceof ApiError && e.message ? e.message : t('registerFailed')
    registerErrorStatus.value = e instanceof ApiError ? e.status : null
    return false
  } finally {
    registerPending.value = false
  }
}

export function useAuth() {
  return {
    user: computed(() => session.value?.user ?? null),
    isAuthenticated,
    pending,
    error,
    emailSent,
    login,
    loginWithGoogle,
    googleLinkRequired,
    googleLinkPending,
    googleLinkError,
    confirmGoogleLink,
    cancelGoogleLink,
    logout,
    initAuth,
    register,
    registerPending,
    registerError,
    registerErrorStatus,
    registerSuccess
  }
}

const profilePending = ref(false)
const profileError = ref<string | null>(null)
const profileSaved = ref(false)

async function updateProfile(username: string): Promise<boolean> {
  const current = session.value
  if (!current) return false
  const name = username.trim()
  if (name.length < 2) {
    profileError.value = useI18n().t('usernameTooShort')
    return false
  }
  profilePending.value = true
  profileError.value = null
  profileSaved.value = false
  try {
    await updateUserName(current.user.id, name)
    session.value = { token: current.token, user: { ...current.user, name } }
    persistSession(session.value)
    profileSaved.value = true
    return true
  } catch {
    profileError.value = useI18n().t('profileSaveFailed')
    return false
  } finally {
    profilePending.value = false
  }
}

export function useProfileUpdate() {
  return { pending: profilePending, error: profileError, saved: profileSaved, updateProfile }
}

const googleAccountPending = ref(false)
const googleAccountError = ref<string | null>(null)
const googleAccountNotice = ref<string | null>(null)

async function linkGoogleAccount(idToken: string): Promise<boolean> {
  const { t } = useI18n()
  googleAccountPending.value = true
  googleAccountError.value = null
  googleAccountNotice.value = null
  try {
    const accountEmail = session.value?.user.email
    const googleEmail = decodeGoogleIdToken(idToken).email
    if (accountEmail && googleEmail && !emailsMatch(accountEmail, googleEmail)) {
      googleAccountError.value = t('googleLinkEmailMismatch', { account: accountEmail, google: googleEmail })
      return false
    }
    const message = await linkGoogleRequest(idToken)
    await refreshCurrentUser()
    googleAccountNotice.value = message || t('googleLinkSuccess')
    return true
  } catch (e) {
    googleAccountError.value = e instanceof ApiError && e.message ? e.message : t('googleLinkFailed')
    return false
  } finally {
    googleAccountPending.value = false
  }
}

async function unlinkGoogleAccount(): Promise<boolean> {
  const { t } = useI18n()
  googleAccountPending.value = true
  googleAccountError.value = null
  googleAccountNotice.value = null
  try {
    const message = await unlinkGoogleRequest()
    await refreshCurrentUser()
    googleAccountNotice.value = message || t('googleUnlinkSuccess')
    return true
  } catch (e) {
    googleAccountError.value = e instanceof ApiError && e.message ? e.message : t('googleUnlinkFailed')
    return false
  } finally {
    googleAccountPending.value = false
  }
}

export function useGoogleAccount() {
  return {
    pending: googleAccountPending,
    error: googleAccountError,
    notice: googleAccountNotice,
    linkGoogle: linkGoogleAccount,
    unlinkGoogle: unlinkGoogleAccount
  }
}

const FALLBACK_AVATAR = `${import.meta.env.BASE_URL}assets/avatar.png`

export function useStudentProfile() {
  const { user } = useAuth()
  const { t } = useI18n()
  const student = computed(() => ({
    name: user.value?.name ?? t('studentFallback'),
    course: user.value?.course ?? '—',
    avatarUrl: user.value?.avatarUrl || FALLBACK_AVATAR
  }))
  return { student }
}
