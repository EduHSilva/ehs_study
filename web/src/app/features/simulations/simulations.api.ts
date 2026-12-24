import { httpClient, unwrap } from '../../composables/httpClient'
import type { DefaultResponse } from '../../composables/httpClient'
import type {
  Simulation,
  SimulationAttempt,
  SimulationDetail,
  SimulationGenerateRequest,
  SimulationPage,
  SimulationQuestion,
  SimulationSummary
} from './types'

interface QuestionPayload {
  prompt?: string | null
  options?: string[] | null
  correctIndex?: number | null
  explanation?: string | null
  sourceNoteTitle?: string | null
}

interface SimulationPayload {
  id?: string | null
  title?: string | null
  questions?: QuestionPayload[] | null
  difficulty?: string | null
  createdAt?: string | null
}

interface SimulationSummaryPayload {
  id: string
  title?: string | null
  difficulty?: string | null
  questionCount?: number | null
  createdAt?: string | null
  attemptsCount?: number | null
  bestCorrect?: number | null
  lastCorrect?: number | null
  lastAttemptAt?: string | null
}

interface SimulationDetailPayload extends SimulationPayload {
  questionCount?: number | null
  attempts?: AttemptPayload[] | null
}

interface AttemptPayload {
  id: string
  simulationId: string
  correct?: number | null
  total?: number | null
  answers?: Array<number | null> | null
  submittedAt?: string | null
}

interface SimulationPagePayload {
  total?: number
  page?: number
  size?: number
  items?: SimulationSummaryPayload[]
}

function toQuestion(payload: QuestionPayload): SimulationQuestion {
  return {
    prompt: payload.prompt ?? '',
    options: payload.options ?? [],
    correctIndex: payload.correctIndex ?? 0,
    explanation: payload.explanation ?? null,
    sourceNoteTitle: payload.sourceNoteTitle ?? null
  }
}

function toAttempt(payload: AttemptPayload): SimulationAttempt {
  return {
    id: payload.id,
    simulationId: payload.simulationId,
    correct: payload.correct ?? 0,
    total: payload.total ?? 0,
    answers: (payload.answers ?? []).map(value => (typeof value === 'number' ? value : null)),
    submittedAt: payload.submittedAt ?? new Date().toISOString()
  }
}

function toSummary(payload: SimulationSummaryPayload): SimulationSummary {
  return {
    id: payload.id,
    title: payload.title ?? '',
    difficulty: payload.difficulty ?? 'medium',
    questionCount: payload.questionCount ?? 0,
    createdAt: payload.createdAt ?? null,
    attemptsCount: payload.attemptsCount ?? 0,
    bestCorrect: payload.bestCorrect ?? null,
    lastCorrect: payload.lastCorrect ?? null,
    lastAttemptAt: payload.lastAttemptAt ?? null
  }
}

function toDetail(payload: SimulationDetailPayload): SimulationDetail {
  const questions = (payload.questions ?? []).map(toQuestion)
  return {
    id: payload.id ?? '',
    title: payload.title ?? '',
    difficulty: payload.difficulty ?? 'medium',
    questionCount: payload.questionCount ?? questions.length,
    createdAt: payload.createdAt ?? null,
    questions,
    attempts: (payload.attempts ?? []).map(toAttempt)
  }
}

export async function generateSimulation(request: SimulationGenerateRequest): Promise<Simulation> {
  const payload = unwrap(await httpClient<DefaultResponse<SimulationPayload>>('/study/simulations/generate', {
    method: 'POST',
    body: JSON.stringify(request)
  }))
  return {
    id: payload.id ?? null,
    title: payload.title ?? '',
    questions: (payload.questions ?? []).map(toQuestion),
    difficulty: payload.difficulty ?? request.difficulty,
    createdAt: payload.createdAt ?? null
  }
}

export async function getSimulations(page = 0, size = 20): Promise<SimulationPage> {
  const res = await httpClient<DefaultResponse<SimulationPagePayload>>(`/study/simulations?page=${page}&size=${size}`)
  const payload = unwrap(res)
  return {
    total: payload.total ?? 0,
    page: payload.page ?? page,
    size: payload.size ?? size,
    items: (payload.items ?? []).map(toSummary)
  }
}

export async function getSimulation(id: string): Promise<SimulationDetail> {
  const payload = unwrap(await httpClient<DefaultResponse<SimulationDetailPayload>>(`/study/simulations/${id}`))
  return toDetail(payload)
}

export async function submitSimulationAttempt(id: string, answers: Array<number | null>): Promise<SimulationAttempt> {
  const payload = unwrap(await httpClient<DefaultResponse<AttemptPayload>>(`/study/simulations/${id}/attempts`, {
    method: 'POST',
    body: JSON.stringify({ answers })
  }))
  return toAttempt(payload)
}

export async function deleteSimulation(id: string): Promise<void> {
  await httpClient<DefaultResponse<null>>(`/study/simulations/${id}`, { method: 'DELETE' })
}
