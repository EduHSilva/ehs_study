import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useTheme } from './useTheme'

const GSI_SRC = 'https://accounts.google.com/gsi/client'

interface GoogleCredentialResponse {
  credential?: string
}

interface GoogleAccountsId {
  initialize(config: { client_id: string; callback: (response: GoogleCredentialResponse) => void }): void
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void
}

interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number | string
  error?: string
  error_description?: string
}

interface GoogleTokenClientConfig {
  client_id: string
  scope: string
  callback: (response: GoogleTokenResponse) => void
  error_callback?: (error: { type?: string; message?: string }) => void
}

interface GoogleTokenClient {
  requestAccessToken(options?: { prompt?: '' | 'consent' | 'select_account' | 'none' }): void
}

interface GoogleAccountsOauth2 {
  initTokenClient(config: GoogleTokenClientConfig): GoogleTokenClient
}

interface GoogleAccounts {
  id: GoogleAccountsId
  oauth2?: GoogleAccountsOauth2
}

export interface GoogleNamespace {
  accounts: GoogleAccounts
}

declare global {
  interface Window {
    google?: GoogleNamespace
  }
}

// O script do Google entra uma vez por sessão; o `promise` fica em cache para que varias
// montagens compartilhem a mesma requisicao em vez de injetar a tag duas vezes.
let scriptPromise: Promise<GoogleNamespace> | null = null

export function loadGoogleIdentityScript(): Promise<GoogleNamespace> {
  if (typeof window === 'undefined') return Promise.reject(new Error('sem window'))
  if (window.google?.accounts?.id || window.google?.accounts?.oauth2) return Promise.resolve(window.google)
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise<GoogleNamespace>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`)
    const script = existing ?? document.createElement('script')
    const done = () => (window.google?.accounts ? resolve(window.google) : reject(new Error('Google indisponivel')))
    script.addEventListener('load', done)
    script.addEventListener('error', () => reject(new Error('Falha ao carregar o Google')))
    if (!existing) {
      script.src = GSI_SRC
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }
  }).catch((error: unknown) => {
    // Libera o cache para uma nova tentativa na proxima montagem.
    scriptPromise = null
    throw error
  })

  return scriptPromise
}

// Desenha o botao oficial do Google dentro do `container` que o consumidor passa por template
// ref. Sem `VITE_GOOGLE_CLIENT_ID` nada e desenhado e `enabled` fica falso, para a tela nao
// abrir um espaco vazio.
export function useGoogleIdentity(container: Ref<HTMLElement | null>, onCredential: (idToken: string) => void) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
  const enabled = clientId.length > 0
  if (!enabled && typeof console !== 'undefined') {
    console.warn('[auth/google] VITE_GOOGLE_CLIENT_ID ausente: botão "Entrar com Google" desabilitado. Defina no .env de web/ (dev local) ou no .env da raiz/CI (Docker).')
  }
  const failed = ref(false)
  const { theme } = useTheme()

  let renderedTheme = ''
  let renderedWidth = 0
  let renderedEl: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null
  let observedEl: HTMLElement | null = null

  const measureWidth = (el: HTMLElement): number => {
    const available = Math.floor(el.clientWidth || el.getBoundingClientRect().width || 0)
    // O GSI aceita de 200 a 400px; em telas estreitas o slot ocupa 100% do card e o
    // botão acompanha a largura real para não vazar nem ficar desalinhado.
    return Math.max(200, Math.min(400, available || 300))
  }

  const observeResize = (el: HTMLElement) => {
    if (typeof ResizeObserver === 'undefined' || observedEl === el) return
    resizeObserver?.disconnect()
    observedEl = el
    resizeObserver = new ResizeObserver(() => {
      if (container.value === el) void render(el)
    })
    resizeObserver.observe(el)
  }

  const render = async (el: HTMLElement) => {
    if (!enabled) return
    try {
      const google = await loadGoogleIdentityScript()
      // A tela pode ter desmontado enquanto o script carregava.
      if (container.value !== el) return
      // O GSI nao aceita largura percentual e o tema e fixado no desenho do botao,
      // entao cada mudanca de largura ou de tema exige um novo render. Trocar de
      // formulario (login <-> cadastro) recria o elemento: precisa redesenhar e
      // reinicializar o callback, mesmo com o mesmo tema e largura.
      const mode = theme.value === 'dark' ? 'filled_black' : 'outline'
      const width = measureWidth(el)
      if (renderedEl === el && mode === renderedTheme && width === renderedWidth) return
      renderedTheme = mode
      renderedWidth = width
      renderedEl = el
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) onCredential(response.credential)
        }
      })
      el.replaceChildren()
      google.accounts.id.renderButton(el, {
        type: 'standard',
        theme: mode,
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width
      })
    } catch {
      failed.value = true
    }
  }

  // `flush: 'post'` garante que o elemento ja esteja no documento quando o Google tentar
  // medir a largura do botao. O ResizeObserver redesenha quando o card muda de largura
  // (troca de formulário, rotação ou breakpoint mobile), evitando iframe maior que o card.
  watch(container, (el) => {
    if (!el) {
      resizeObserver?.disconnect()
      resizeObserver = null
      observedEl = null
      renderedEl = null
      renderedTheme = ''
      renderedWidth = 0
      return
    }
    observeResize(el)
    void render(el)
  }, { flush: 'post' })
  watch(theme, () => { if (container.value) void render(container.value) })
  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = null
    observedEl = null
  })

  return { enabled, failed, clientId }
}