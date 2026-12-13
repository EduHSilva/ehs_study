import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type { ReviewReport } from './types'

export async function analyzeReviewFile(file: File): Promise<ReviewReport> {
  const body = new FormData()
  body.append('file', file)
  return unwrap(
    await httpClient<DefaultResponse<ReviewReport>>('/study/review/analyze', {
      method: 'POST',
      body
    })
  )
}

export async function analyzeReviewUrl(url: string): Promise<ReviewReport> {
  return unwrap(
    await httpClient<DefaultResponse<ReviewReport>>('/study/review/analyze-url', {
      method: 'POST',
      body: JSON.stringify({ url })
    })
  )
}
