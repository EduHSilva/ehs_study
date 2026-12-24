import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { PlanLimitExceededError } from '../../composables/httpClient'
import { useCredits } from '../credits/useCredits'
import {
  deleteSimulation as deleteSimulationRequest,
  generateSimulation,
  getSimulation,
  getSimulations,
  submitSimulationAttempt
} from './simulations.api'
import type { SimulationAttempt, SimulationDetail, SimulationSummary } from './types'

const HISTORY_PAGE_SIZE = 20

function friendlyError(error: unknown, fallback: string): string {
  // O httpClient genérico devolve "Falha na API (status)"; mostramos uma mensagem
  // amigável e deixamos o detalhe técnico fora da UI.
  return error instanceof Error && error.message && !error.message.startsWith('Falha na API')
    ? error.message
    : fallback
}

export function useSimulation() {
  const { t } = useI18n()
  const { handlePlanLimit, refresh: refreshCredits } = useCredits()
  const simulation = ref<SimulationDetail | null>(null)
  const loading = ref(false)
  const detailLoading = ref(false)
  const submitting = ref(false)
  const deletingId = ref<string | null>(null)
  const error = ref<string | null>(null)
  const answers = ref<Record<number, number>>({})
  const submitted = ref(false)
  const attempt = ref<SimulationAttempt | null>(null)
  const history = ref<SimulationSummary[]>([])
  const historyLoading = ref(false)
  const historyError = ref<string | null>(null)

  const loadHistory = async (silent = false) => {
    if (!silent) historyLoading.value = true
    historyError.value = null
    try {
      const page = await getSimulations(0, HISTORY_PAGE_SIZE)
      history.value = page.items
    } catch (e) {
      historyError.value = friendlyError(e, t('simulationHistoryLoadFailed'))
    } finally {
      if (!silent) historyLoading.value = false
    }
  }

  const generate = async (payload: { folderIds: string[]; noteIds: string[]; questionCount: number; difficulty: 'easy' | 'medium' | 'hard' }) => {
    if (!payload.folderIds.length && !payload.noteIds.length) {
      error.value = t('simulationSelectRequired')
      return false
    }
    loading.value = true
    error.value = null
    simulation.value = null
    answers.value = {}
    submitted.value = false
    attempt.value = null
    try {
      const generated = await generateSimulation({
        folderIds: payload.folderIds.length ? payload.folderIds : undefined,
        noteIds: payload.noteIds.length ? payload.noteIds : undefined,
        questionCount: payload.questionCount,
        difficulty: payload.difficulty
      })
      simulation.value = {
        id: generated.id ?? '',
        title: generated.title,
        difficulty: generated.difficulty ?? payload.difficulty,
        questionCount: generated.questions.length,
        createdAt: generated.createdAt ?? new Date().toISOString(),
        questions: generated.questions,
        attempts: []
      }
      void loadHistory(true)
      void refreshCredits()
      return true
    } catch (e) {
      if (e instanceof PlanLimitExceededError) {
        handlePlanLimit(e)
        return false
      }
      error.value = friendlyError(e, t('simulationGenerateFailed'))
      return false
    } finally {
      loading.value = false
    }
  }

  const openSimulation = async (id: string) => {
    if (detailLoading.value) return
    detailLoading.value = true
    error.value = null
    try {
      const detail = await getSimulation(id)
      const latest = detail.attempts[0] ?? null
      simulation.value = detail
      attempt.value = latest
      const restored: Record<number, number> = {}
      latest?.answers.forEach((value, index) => {
        if (typeof value === 'number') restored[index] = value
      })
      answers.value = restored
      submitted.value = Boolean(latest)
    } catch (e) {
      error.value = friendlyError(e, t('simulationHistoryOpenFailed'))
    } finally {
      detailLoading.value = false
    }
  }

  const choose = (questionIndex: number, optionIndex: number) => {
    if (submitted.value || submitting.value) return
    answers.value = { ...answers.value, [questionIndex]: optionIndex }
  }

  const submit = async () => {
    const sim = simulation.value
    if (!sim || !sim.id || submitting.value) {
      if (sim && !sim.id) error.value = t('simulationAttemptFailed')
      return
    }
    submitting.value = true
    error.value = null
    const payload = sim.questions.map((_, index) => {
      const value = answers.value[index]
      return typeof value === 'number' ? value : null
    })
    try {
      const saved = await submitSimulationAttempt(sim.id, payload)
      attempt.value = saved
      submitted.value = true
      simulation.value = {
        ...sim,
        attempts: [saved, ...sim.attempts.filter(item => item.id !== saved.id)]
      }
      void loadHistory(true)
    } catch (e) {
      error.value = friendlyError(e, t('simulationAttemptFailed'))
    } finally {
      submitting.value = false
    }
  }

  const score = () => {
    if (attempt.value) return { correct: attempt.value.correct, total: attempt.value.total }
    const sim = simulation.value
    if (!sim) return { correct: 0, total: 0 }
    let correct = 0
    sim.questions.forEach((q, i) => { if (answers.value[i] === q.correctIndex) correct++ })
    return { correct, total: sim.questions.length }
  }

  const redo = () => {
    answers.value = {}
    submitted.value = false
    attempt.value = null
    error.value = null
  }

  const reset = () => {
    simulation.value = null
    answers.value = {}
    submitted.value = false
    attempt.value = null
    error.value = null
  }

  const removeSimulation = async (id: string) => {
    if (deletingId.value) return
    deletingId.value = id
    historyError.value = null
    try {
      await deleteSimulationRequest(id)
      if (simulation.value?.id === id) reset()
      await loadHistory(true)
    } catch (e) {
      historyError.value = friendlyError(e, t('simulationDeleteFailed'))
    } finally {
      deletingId.value = null
    }
  }

  return {
    simulation,
    loading,
    detailLoading,
    submitting,
    deletingId,
    error,
    answers,
    submitted,
    attempt,
    history,
    historyLoading,
    historyError,
    loadHistory,
    generate,
    openSimulation,
    choose,
    submit,
    score,
    redo,
    reset,
    removeSimulation
  }
}
