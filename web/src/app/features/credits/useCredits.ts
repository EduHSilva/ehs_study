import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { ApiError, PlanLimitExceededError } from '../../composables/httpClient'
import { onSessionCacheReset } from '../../composables/useSessionCache'
import { getCredits, purchaseCredit } from './credits.api'
import { formatCreditPrice } from './creditsFormat'
import type { CreditsStatus } from './types'

// Estado de módulo: o saldo/cota aparece em mais de uma tela e precisa continuar consistente
// entre navegações, além de ser revalidado ao voltar do pagamento.
const status = ref<CreditsStatus | null>(null)
const loading = ref(false)
const loaded = ref(false)
const error = ref<string | null>(null)
const purchasing = ref(false)
const purchaseError = ref<string | null>(null)
const limitPrompt = ref<PlanLimitExceededError | null>(null)
const returnNotice = ref<'success' | 'pending' | null>(null)
let returnFromCheckout = false
let inFlight: Promise<void> | null = null
let cacheEpoch = 0

onSessionCacheReset(() => {
  cacheEpoch += 1
  inFlight = null
  status.value = null
  loading.value = false
  loaded.value = false
  error.value = null
  purchasing.value = false
  purchaseError.value = null
  limitPrompt.value = null
  returnNotice.value = null
  returnFromCheckout = false
})

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message && !error.message.startsWith('Falha na API')
    ? error.message
    : fallback
}

/** Detecta `?credits=return` (retorno do Stripe) e limpa o parâmetro preservando o hash. */
function consumeReturnFlag(): boolean {
  if (typeof window === 'undefined') return false
  const url = new URL(window.location.href)
  if (url.searchParams.get('credits') !== 'return') return false
  url.searchParams.delete('credits')
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  return true
}

function buildReturnUrl(): string {
  if (typeof window === 'undefined') return ''
  const url = new URL(window.location.href)
  url.searchParams.set('credits', 'return')
  return url.toString()
}

const load = (silent = false): Promise<void> => {
  if (inFlight) return inFlight
  const epoch = cacheEpoch
  loading.value = !loaded.value && !silent
  error.value = null
  inFlight = (async () => {
    try {
      const next = await getCredits()
      if (epoch !== cacheEpoch) return
      status.value = next
      loaded.value = true
      if (returnFromCheckout) {
        returnFromCheckout = false
        returnNotice.value = next.creditsBalance > 0 ? 'success' : 'pending'
      } else if (returnNotice.value === 'pending' && next.creditsBalance > 0) {
        returnNotice.value = 'success'
      }
    } catch {
      if (epoch !== cacheEpoch) return
      error.value = useI18n().t('creditsLoadFailed')
    } finally {
      if (epoch === cacheEpoch) {
        loading.value = false
        inFlight = null
      }
    }
  })()
  return inFlight
}

/** Chamado no shell autenticado: carrega o status e detecta retorno do pagamento. */
const start = (): Promise<void> => {
  if (consumeReturnFlag()) returnFromCheckout = true
  return load(false)
}

const purchase = async (): Promise<boolean> => {
  if (purchasing.value) return false
  const { t } = useI18n()
  purchasing.value = true
  purchaseError.value = null
  try {
    const result = await purchaseCredit(buildReturnUrl())
    if (!result.url) throw new Error('Checkout sem URL')
    if (typeof window !== 'undefined') window.location.assign(result.url)
    return true
  } catch (e) {
    if (e instanceof ApiError && e.status === 503 && (!e.message || e.message.startsWith('Falha na API'))) {
      purchaseError.value = t('creditsPurchaseUnavailable')
    } else {
      purchaseError.value = errorMessage(e, t('creditsPurchaseFailed'))
    }
    return false
  } finally {
    purchasing.value = false
  }
}

const handlePlanLimit = (limitError: PlanLimitExceededError) => {
  limitPrompt.value = limitError
  purchaseError.value = null
  void load(true)
}

const closeLimitPrompt = () => {
  limitPrompt.value = null
  purchaseError.value = null
}

const dismissReturnNotice = () => {
  returnNotice.value = null
}

const touchCredits = () => {
  void load(true)
}

export function useCredits() {
  const { t } = useI18n()
  const priceLabel = () => formatCreditPrice(status.value?.creditPriceCents ?? 500)
  const limitMessage = (prompt: PlanLimitExceededError) =>
    prompt.message && !prompt.message.startsWith('Falha na API') ? prompt.message : t('planLimitFallback')
  return {
    status,
    loading,
    loaded,
    error,
    purchasing,
    purchaseError,
    limitPrompt,
    returnNotice,
    start,
    load,
    refresh: () => load(true),
    purchase,
    handlePlanLimit,
    closeLimitPrompt,
    dismissReturnNotice,
    touchCredits,
    priceLabel,
    limitMessage
  }
}
