export interface CreditsFeatureUsage {
  used: number
  limit: number
}

export interface CreditsFeatures {
  abntReview: CreditsFeatureUsage
  simulation: CreditsFeatureUsage
}

export interface CreditsStatus {
  month: string
  timeZone: string
  admin: boolean
  features: CreditsFeatures
  creditsBalance: number
  creditPriceCents: number
}

export interface CreditPurchase {
  paymentId: string
  url: string
  amountCents: number
  currency: string
  status: string
}
