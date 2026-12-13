import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { analyzeReviewFile, analyzeReviewUrl } from './review.api'
import type { ReviewReport } from './types'

export function useReview() {
  const { t } = useI18n()
  const report = ref<ReviewReport | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const run = async (task: () => Promise<ReviewReport>) => {
    if (loading.value) return false
    loading.value = true
    error.value = null
    try {
      report.value = await task()
      return true
    } catch (e) {
      report.value = null
      error.value = e instanceof Error && e.message && !e.message.startsWith('Falha na API')
        ? e.message
        : t('reviewAnalyzeFailed')
      return false
    } finally {
      loading.value = false
    }
  }

  const analyzeFile = (file: File) => run(() => analyzeReviewFile(file))
  const analyzeUrl = (url: string) => run(() => analyzeReviewUrl(url))

  const reset = () => {
    report.value = null
    error.value = null
    loading.value = false
  }

  return { report, loading, error, analyzeFile, analyzeUrl, reset }
}
