import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { loadGoogleIdentityScript } from '../../composables/useGoogleIdentity'
import { onSessionCacheReset } from '../../composables/useSessionCache'
import {
  DriveAudioAccessError,
  DriveAudioValidationError,
  FLASHCARD_AUDIO_MIME_TYPES,
  FLASHCARD_AUDIO_PROVIDER,
  downloadDriveAudio,
  fetchDriveAudioMetadata
} from './driveAudio.api'
import type { FlashcardAudio } from './types'

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const GAPI_SRC = 'https://apis.google.com/js/api.js'

const DRIVE_CLIENT_ID = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID ?? ''
const DRIVE_API_KEY = import.meta.env.VITE_GOOGLE_DRIVE_API_KEY ?? ''
const PICKER_APP_ID = import.meta.env.VITE_GOOGLE_DRIVE_APP_ID ?? ''
const DRIVE_ENV_KEYS = [
  ['VITE_GOOGLE_DRIVE_CLIENT_ID', DRIVE_CLIENT_ID],
  ['VITE_GOOGLE_DRIVE_API_KEY', DRIVE_API_KEY],
  ['VITE_GOOGLE_DRIVE_APP_ID', PICKER_APP_ID]
] as const
const MISSING_DRIVE_ENV_KEYS = DRIVE_ENV_KEYS.filter(([, value]) => value.length === 0).map(([key]) => key)
const DRIVE_ENABLED = MISSING_DRIVE_ENV_KEYS.length === 0

if (MISSING_DRIVE_ENV_KEYS.length > 0 && typeof console !== 'undefined') {
  console.warn(
    `[flashcards/audio] Áudio do Google Drive desabilitado. Defina no .env de web/ (dev local) ou no .env da raiz/CI (Docker): ${MISSING_DRIVE_ENV_KEYS.join(', ')}`
  )
} else if (PICKER_APP_ID && !/^\d+$/.test(PICKER_APP_ID) && typeof console !== 'undefined') {
  console.warn(
    '[flashcards/audio] VITE_GOOGLE_DRIVE_APP_ID deve ser o número do projeto do Google Cloud (prefixo numérico do client ID), não o project ID.'
  )
}

class DriveAudioAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DriveAudioAuthError'
  }
}

interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number | string
  error?: string
}

interface GoogleTokenClient {
  requestAccessToken(options?: { prompt?: '' | 'consent' | 'select_account' | 'none' }): void
}

interface GapiNamespace {
  load(libs: string, options: { callback: () => void; onerror?: () => void }): void
}

type PickerData = Record<string, unknown>

interface PickerInstance {
  setVisible(visible: boolean): void
}

interface PickerView {
  setMimeTypes?(mimeTypes: string): void
  setIncludeFolders?(include: boolean): void
}

interface PickerBuilder {
  setDeveloperKey(key: string): PickerBuilder
  setAppId(appId: string): PickerBuilder
  setOAuthToken(token: string): PickerBuilder
  setOrigin?(origin: string): PickerBuilder
  addView(view: unknown): PickerBuilder
  setCallback(callback: (data: PickerData) => void): PickerBuilder
  build(): PickerInstance
}

interface PickerNamespace {
  PickerBuilder: new () => PickerBuilder
  DocsView: new (viewId?: unknown) => PickerView
  DocsUploadView: new () => PickerView
  ViewId: { DOCS: string }
  Action: { PICKED: string; CANCEL: string }
  Response: { ACTION: string; DOCUMENTS: string }
}

interface PickerDocumentPayload {
  id?: string
}

let cachedToken: { value: string; expiresAt: number } | null = null
let pickerPromise: Promise<PickerNamespace> | null = null

onSessionCacheReset(() => { cachedToken = null })

function getInjectedPicker(): PickerNamespace | null {
  const google = (window as unknown as { google?: { picker?: PickerNamespace } }).google
  return google?.picker ?? null
}

function getGapi(): GapiNamespace | null {
  return (window as unknown as { gapi?: GapiNamespace }).gapi ?? null
}

function loadPicker(): Promise<PickerNamespace> {
  if (typeof window === 'undefined') return Promise.reject(new Error('sem window'))
  const injected = getInjectedPicker()
  if (injected) return Promise.resolve(injected)
  if (pickerPromise) return pickerPromise

  pickerPromise = new Promise<PickerNamespace>((resolve, reject) => {
    const start = () => {
      const gapi = getGapi()
      if (!gapi) { reject(new Error('gapi indisponível')); return }
      gapi.load('picker', {
        callback: () => {
          const picker = getInjectedPicker()
          if (picker) resolve(picker)
          else reject(new Error('Google Picker indisponível'))
        },
        onerror: () => reject(new Error('Falha ao carregar o Google Picker'))
      })
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GAPI_SRC}"]`)
    if (existing) {
      if (getGapi()) start()
      else {
        existing.addEventListener('load', start)
        existing.addEventListener('error', () => reject(new Error('Falha ao carregar o Google Picker')))
      }
      return
    }
    const script = document.createElement('script')
    script.src = GAPI_SRC
    script.async = true
    script.defer = true
    script.addEventListener('load', start)
    script.addEventListener('error', () => reject(new Error('Falha ao carregar o Google Picker')))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    pickerPromise = null
    throw error
  })
  return pickerPromise
}

async function requestDriveToken(forceConsent: boolean): Promise<string> {
  if (!forceConsent && cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value
  }
  const google = await loadGoogleIdentityScript()
  const oauth2 = google.accounts.oauth2
  if (!oauth2) throw new DriveAudioAuthError('Google OAuth indisponível')
  return new Promise<string>((resolve, reject) => {
    const client: GoogleTokenClient = oauth2.initTokenClient({
      client_id: DRIVE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (response: GoogleTokenResponse) => {
        if (!response.access_token) {
          reject(new DriveAudioAuthError(response.error ?? 'drive_token_failed'))
          return
        }
        const expiresIn = Number(response.expires_in ?? 3600)
        cachedToken = { value: response.access_token, expiresAt: Date.now() + expiresIn * 1000 }
        resolve(response.access_token)
      },
      error_callback: (error) => reject(new DriveAudioAuthError(error?.message ?? 'drive_token_failed'))
    })
    try {
      client.requestAccessToken(forceConsent ? { prompt: 'consent' } : undefined)
    } catch (error) {
      reject(error instanceof Error ? error : new DriveAudioAuthError('drive_token_failed'))
    }
  })
}

async function retryOnUnauthorized<T>(token: string, operation: (accessToken: string) => Promise<T>): Promise<T> {
  try {
    return await operation(token)
  } catch (error) {
    if (error instanceof DriveAudioAccessError && error.status === 401) {
      cachedToken = null
      const freshToken = await requestDriveToken(false)
      return operation(freshToken)
    }
    throw error
  }
}

function openPicker(picker: PickerNamespace, accessToken: string): Promise<{ fileId: string } | null> {
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (action: () => void) => {
      if (settled) return
      settled = true
      action()
    }

    const docsView = new picker.DocsView(picker.ViewId.DOCS)
    docsView.setMimeTypes?.(FLASHCARD_AUDIO_MIME_TYPES.join(','))
    docsView.setIncludeFolders?.(true)
    const uploadView = new picker.DocsUploadView()
    uploadView.setIncludeFolders?.(true)

    let builder = new picker.PickerBuilder()
      .setDeveloperKey(DRIVE_API_KEY)
      .setAppId(PICKER_APP_ID)
      .setOAuthToken(accessToken)
      .addView(docsView)
      .addView(uploadView)
      .setCallback((data) => {
        const action = data[picker.Response.ACTION]
        if (action === picker.Action.PICKED) {
          const documents = data[picker.Response.DOCUMENTS] as PickerDocumentPayload[] | undefined
          const first = Array.isArray(documents) ? documents[0] : undefined
          const fileId = typeof first?.id === 'string' ? first.id : ''
          finish(() => {
            if (fileId) resolve({ fileId })
            else reject(new Error('Nenhum arquivo selecionado'))
          })
        } else if (action === picker.Action.CANCEL) {
          finish(() => resolve(null))
        }
      })
    if (typeof builder.setOrigin === 'function') builder = builder.setOrigin(window.location.origin)
    builder.build().setVisible(true)
  })
}

// O script do Picker pode levar alguns segundos na primeira vez; pré-carregar ao abrir a tela
// mantém o clique de "anexar" dentro do gesto do usuário para o popup de consentimento.
function preload(): void {
  if (!DRIVE_ENABLED) return
  void loadGoogleIdentityScript().catch(() => undefined)
  void loadPicker().catch(() => undefined)
}

export function useGoogleDriveAudio() {
  const { t } = useI18n()
  const picking = ref(false)
  const selectError = ref<string | null>(null)

  const describeSelectError = (error: unknown): string => {
    if (error instanceof DriveAudioValidationError) {
      if (error.reason === 'mimeType') return t('flashcardAudioInvalidType')
      if (error.reason === 'sizeTooLarge') return t('flashcardAudioTooLarge')
      return t('flashcardAudioInvalidFile')
    }
    if (error instanceof DriveAudioAuthError) return t('flashcardAudioAuthFailed')
    return t('flashcardAudioPickFailed')
  }

  const pickAudioFile = async (forceConsent = false): Promise<FlashcardAudio | null> => {
    if (!DRIVE_ENABLED) {
      selectError.value = t('flashcardAudioUnavailable')
      return null
    }
    picking.value = true
    selectError.value = null
    try {
      let token = await requestDriveToken(forceConsent)
      const picker = await loadPicker()
      const picked = await openPicker(picker, token)
      if (!picked) return null
      try {
        return await fetchDriveAudioMetadata(picked.fileId, token)
      } catch (error) {
        if (error instanceof DriveAudioAccessError && error.status === 401) {
          token = await requestDriveToken(false)
          return await fetchDriveAudioMetadata(picked.fileId, token)
        }
        throw error
      }
    } catch (error) {
      selectError.value = describeSelectError(error)
      return null
    } finally {
      picking.value = false
    }
  }

  const downloadAudio = async (audio: FlashcardAudio): Promise<Blob> => {
    if (audio.provider !== FLASHCARD_AUDIO_PROVIDER) throw new Error('Provedor de áudio não suportado')
    const token = await requestDriveToken(false)
    return retryOnUnauthorized(token, (accessToken) => downloadDriveAudio(audio.fileId, accessToken))
  }

  return { driveEnabled: DRIVE_ENABLED, picking, selectError, pickAudioFile, downloadAudio, preload }
}
