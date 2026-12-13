export interface AbntCheck {
  label: string
  passed: boolean
  hint?: string | null
}

export interface ReviewReference {
  citation: string
  status: string
  hint?: string | null
}

export interface ReviewReport {
  documentTitle: string
  fileName?: string | null
  wordCount: number
  characterCount: number
  excerpt: string
  abntChecks: AbntCheck[]
  references: ReviewReference[]
  suggestions: string[]
}
