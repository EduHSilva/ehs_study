import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type { CreditPurchase, CreditsFeatureUsage, CreditsStatus } from './types'

interface CreditsFeaturePayload {
  used?: number | null
  limit?: number | null
}

interface CreditsStatusPayload {
  month?: string | null
  timeZone?: string | null
  admin?: boolean | null
  features?: {
    abntReview?: CreditsFeaturePayload | null
    simulation?: CreditsFeaturePayload | null
  } | null
  creditsBalance?: number | null
  creditPriceCents?: number | null
}

interface CreditPurchasePayload {
  paymentId?: string | null
  url?: string | null
  amountCents?: number | null
  currency?: string | null
  status?: string | null
}

function toUsage(payload: CreditsFeaturePayload | null | undefined): CreditsFeatureUsage {
  return {
    used: typeof payload?.used === 'number' ? payload.used : 0,
    limit: typeof payload?.limit === 'number' ? payload.limit : 0
  }
}

function toCreditsStatus(payload: CreditsStatusPayload): CreditsStatus {
  return {
    month: payload.month ?? '',
    timeZone: payload.timeZone ?? 'America/Sao_Paulo',
    admin: payload.admin === true,
    features: {
      abntReview: toUsage(payload.features?.abntReview),
      simulation: toUsage(payload.features?.simulation)
    },
    creditsBalance: typeof payload.creditsBalance === 'number' ? payload.creditsBalance : 0,
    creditPriceCents: typeof payload.creditPriceCents === 'number' ? payload.creditPriceCents : 500
  }
}

export async function getCredits(): Promise<CreditsStatus> {
  const payload = unwrap(await httpClient<DefaultResponse<CreditsStatusPayload>>('/study/credits'))
  return toCreditsStatus(payload)
}

export async function purchaseCredit(returnUrl?: string): Promise<CreditPurchase> {
  const payload = unwrap(
    await httpClient<DefaultResponse<CreditPurchasePayload>>('/study/credits/purchase', {
      method: 'POST',
      body: JSON.stringify(returnUrl ? { returnUrl } : {})
    })
  )
  return {
    paymentId: payload.paymentId ?? '',
    url: payload.url ?? '',
    amountCents: typeof payload.amountCents === 'number' ? payload.amountCents : 0,
    currency: payload.currency ?? 'BRL',
    status: payload.status ?? ''
  }
}
