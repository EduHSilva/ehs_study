export type SimulationDifficulty = 'easy' | 'medium' | 'hard'

export interface SimulationQuestion {
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string | null
  sourceNoteTitle: string | null
}

export interface Simulation {
  id?: string | null
  title: string
  questions: SimulationQuestion[]
  difficulty?: string | null
  createdAt?: string | null
}

export interface SimulationAttempt {
  id: string
  simulationId: string
  correct: number
  total: number
  answers: Array<number | null>
  submittedAt: string
}

export interface SimulationSummary {
  id: string
  title: string
  difficulty: string
  questionCount: number
  createdAt: string | null
  attemptsCount: number
  bestCorrect: number | null
  lastCorrect: number | null
  lastAttemptAt: string | null
}

export interface SimulationDetail {
  id: string
  title: string
  difficulty: string
  questionCount: number
  createdAt: string | null
  questions: SimulationQuestion[]
  attempts: SimulationAttempt[]
}

export interface SimulationPage {
  items: SimulationSummary[]
  total: number
  page: number
  size: number
}

export interface SimulationGenerateRequest {
  folderIds?: string[]
  noteIds?: string[]
  questionCount: number
  difficulty: SimulationDifficulty
}
