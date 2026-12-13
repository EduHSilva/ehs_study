export interface SimulationQuestion {
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string | null
  sourceNoteTitle: string | null
}

export interface Simulation {
  title: string
  questions: SimulationQuestion[]
}

export interface SimulationGenerateRequest {
  folderIds?: string[]
  noteIds?: string[]
  questionCount: number
  difficulty: 'easy' | 'medium' | 'hard'
}
