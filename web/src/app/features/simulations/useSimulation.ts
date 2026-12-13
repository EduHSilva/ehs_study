import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { generateSimulation } from './simulations.api'
import type { Simulation } from './types'

export function useSimulation() {
  const { t } = useI18n()
  const simulation = ref<Simulation | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const answers = ref<Record<number, number>>({})
  const submitted = ref(false)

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
    try {
      simulation.value = await generateSimulation({
        folderIds: payload.folderIds.length ? payload.folderIds : undefined,
        noteIds: payload.noteIds.length ? payload.noteIds : undefined,
        questionCount: payload.questionCount,
        difficulty: payload.difficulty
      })
      return true
    } catch (e) {
      // O httpClient genérico devolve "Falha na API (status)"; mostramos uma mensagem
      // amigável e deixamos o detalhe técnico fora da UI.
      error.value = e instanceof Error && e.message && !e.message.startsWith('Falha na API')
        ? e.message
        : t('simulationGenerateFailed')
      return false
    } finally {
      loading.value = false
    }
  }

  const choose = (questionIndex: number, optionIndex: number) => {
    if (submitted.value) return
    answers.value = { ...answers.value, [questionIndex]: optionIndex }
  }

  const submit = () => { submitted.value = true }

  const score = () => {
    const sim = simulation.value
    if (!sim) return { correct: 0, total: 0 }
    let correct = 0
    sim.questions.forEach((q, i) => { if (answers.value[i] === q.correctIndex) correct++ })
    return { correct, total: sim.questions.length }
  }

  const reset = () => {
    simulation.value = null
    answers.value = {}
    submitted.value = false
    error.value = null
  }

  return { simulation, loading, error, answers, submitted, generate, choose, submit, score, reset }
}
