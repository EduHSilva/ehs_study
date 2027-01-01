import type { Page, Route } from '@playwright/test'

export interface Note {
  id: string
  folderId: string
  title: string
  content: string
}

export interface Folder {
  id: string
  name: string
  parentId?: string | null
  notes: Note[]
  subfolders?: Folder[]
}

function flattenMockFolders(folders: Folder[]): Folder[] {
  return folders.flatMap(folder => [folder, ...flattenMockFolders(folder.subfolders ?? [])])
}

function findMockFolder(folders: Folder[], id: string | null | undefined): Folder | undefined {
  if (!id) return undefined
  for (const folder of folders) {
    if (folder.id === id) return folder
    const nested = findMockFolder(folder.subfolders ?? [], id)
    if (nested) return nested
  }
  return undefined
}

function removeMockFolder(folders: Folder[], id: string): boolean {
  const index = folders.findIndex(folder => folder.id === id)
  if (index >= 0) {
    folders.splice(index, 1)
    return true
  }
  return folders.some(folder => removeMockFolder(folder.subfolders ?? [], id))
}

export interface DashboardPayload {
  weeklyProgress: { completed: number; total: number }
  tasks: unknown[]
  notes: Note[]
}

export interface MockTask {
  id: string
  title: string
  details?: string | null
  createdDate?: string | null
  startDate?: string | null
  endDate?: string | null
  type: 'UNIQUE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'WEEKLY_GOAL'
  status: string
  completedDate?: string | null
  recurrenceDays?: number[] | null
  recurrenceDayOfMonth?: number | null
  weeklyGoal?: number | null
  projectId?: string | null
  stageId?: string | null
  dailyStatistics?: unknown
  dailyCompletions?: Array<{ completionDate: string; completedAt: string | null }>
}

export interface MockFlashcardAudio {
  provider: string
  fileId: string
  name: string
  mimeType: string
  sizeBytes: number
}

export interface MockFlashcard {
  id: string
  deckId: string | null
  front: string
  back: string
  dueDate: string
  intervalDays: number
  easeFactor: number
  repetitions: number
  lastReviewedAt: string | null
  audio: MockFlashcardAudio | null
}

export interface MockFlashcardDeck {
  id: string
  name: string
  description: string | null
  cards?: unknown[]
  dueCount?: number
}

export interface MockSimulationQuestion {
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string | null
  sourceNoteTitle: string | null
}

export interface MockSimulationAttempt {
  id: string
  simulationId: string
  correct: number
  total: number
  answers: Array<number | null>
  submittedAt: string
}

export interface MockSimulation {
  id: string
  title: string
  difficulty: string
  questionCount: number
  createdAt: string
  questions: MockSimulationQuestion[]
  attempts: MockSimulationAttempt[]
}

export interface MockCreditsFeature {
  used: number
  limit: number
}

export interface MockCredits {
  month: string
  timeZone: string
  admin: boolean
  features: {
    abntReview: MockCreditsFeature
    simulation: MockCreditsFeature
  }
  creditsBalance: number
  creditPriceCents: number
}

export interface MockRequest {
  method: string
  path: string
  body?: unknown
}

export interface MockState {
  folders: Folder[]
  dashboard?: DashboardPayload
  sessions?: unknown[]
  projects?: unknown[]
  projectDetails?: Record<string, unknown>
  tasks?: MockTask[]
  flashcardDecks?: MockFlashcardDeck[]
  flashcards?: MockFlashcard[]
  simulations?: MockSimulation[]
  credits?: MockCredits
  creditsFailure?: { status: number; message: string }
  creditsPurchaseFailure?: { status: number; message: string }
  creditsPurchaseUrl?: string
  simulationLimitExceeded?: boolean
  abntLimitExceeded?: boolean
  requests?: MockRequest[]
  registerFailure?: { status: number; message: string }
  loginFailure?: { status: number; message: string }
  /** 202 no login (conta sem acesso ao app): instruções enviadas por e-mail. */
  loginAppAccessRequired?: boolean
  /** 409 GOOGLE_LINK_REQUIRED para login só com tokenGmail em conta existente sem vínculo. */
  googleLinkRequired?: boolean
  /** Senha esperada no modal de vínculo Google (padrão: 123456). */
  googleLinkPassword?: string
  /** 409 extra ao confirmar a senha no modal de vínculo. */
  googleLinkConflict?: { status: number; message: string }
  googleLinkFailure?: { status: number; message: string }
  googleUnlinkFailure?: { status: number; message: string }
  googleLinked?: boolean
  googleEmail?: string | null
  nextProjectId?: number
  nextFolderId?: number
  nextNoteId?: number
  nextTaskId?: number
  nextFlashcardDeckId?: number
  nextFlashcardId?: number
  nextSimulationId?: number
  nextSimulationAttemptId?: number
}

const USER = {
  id: 'user-1',
  username: 'Ana Souza',
  email: 'ana@uni.br',
  lastLogin: null,
  token: null,
  course: 'História',
  avatarUrl: null,
  cpf: '52998224725',
  googleLinked: false,
  googleEmail: null as string | null
}

const DEFAULT_DASHBOARD: DashboardPayload = {
  weeklyProgress: { completed: 0, total: 0 },
  tasks: [],
  notes: []
}

function defaultCredits(): MockCredits {
  const now = new Date()
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  return {
    month,
    timeZone: 'America/Sao_Paulo',
    admin: false,
    features: {
      abntReview: { used: 0, limit: 1 },
      simulation: { used: 0, limit: 1 }
    },
    creditsBalance: 0,
    creditPriceCents: 500
  }
}

function envelope(data: unknown, message = 'ok') {
  return { message, data, links: null }
}

function localDayKey(date = new Date()): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function fulfill(route: Route, data: unknown, status = 200, message = 'ok') {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(envelope(data, message)) })
}

async function fulfillError(route: Route, status: number, message: string, data: unknown = null) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(envelope(data, message)) })
}

async function fulfillPlanLimit(
  route: Route,
  feature: 'abntReview' | 'simulation',
  limit: number,
  current: number | null,
  message: string
) {
  await route.fulfill({
    status: 402,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'PLAN_LIMIT_EXCEEDED', feature, limit, current, message })
  })
}

function mockReviewReport(documentTitle: string) {
  return {
    documentTitle,
    fileName: 'trabalho.pdf',
    wordCount: 120,
    characterCount: 720,
    excerpt: 'Trecho de exemplo do documento analisado.',
    abntChecks: [
      { label: 'Fonte Arial 12', passed: true, hint: null },
      { label: 'Margens ABNT', passed: false, hint: 'Ajuste as margens para 3 cm.' }
    ],
    references: [],
    suggestions: ['Ajustar margens conforme a ABNT.']
  }
}

export async function signIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'studyflow-auth',
      JSON.stringify({
        token: 'test-token',
        user: { id: 'user-1', name: 'Ana Souza', email: 'ana@uni.br', course: 'História' }
      })
    )
    localStorage.setItem('studyflow-locale', 'pt-BR')
    localStorage.setItem('studyflow-theme', 'light')
  })
}

export interface GoogleTokenPayload {
  email?: string
  name?: string
  given_name?: string
  family_name?: string
}

/** Monta um JWT sem assinatura válida só para o decode local do front (o back valida). */
export function googleIdToken(payload: GoogleTokenPayload): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`
}

export function decodeTokenPayload(token: string | undefined | null): GoogleTokenPayload | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const raw = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return JSON.parse(raw) as GoogleTokenPayload
  } catch {
    return null
  }
}

/** Stub do Google Identity Services: desenha um botão que devolve `credential` ao clicar. */
export async function mockGoogleIdentity(
  page: Page,
  credential = googleIdToken({ email: 'ana@uni.br', name: 'Ana Souza' })
) {
  await page.addInitScript((token: string) => {
    let lastCallback: ((response: { credential?: string }) => void) | null = null
    ;(window as unknown as { google: { accounts: { id: { initialize: (c: unknown) => void; renderButton: (parent: HTMLElement, options?: { width?: number }) => void } } } }).google = {
      accounts: {
        id: {
          initialize(config: { callback: (response: { credential?: string }) => void }) {
            lastCallback = config.callback
          },
          renderButton(parent: HTMLElement, options?: { width?: number }) {
            const callback = lastCallback
            const wrapper = document.createElement('div')
            // Simula o iframe do GSI com largura fixa igual à configurada pelo front.
            wrapper.style.width = `${options?.width ?? 300}px`
            wrapper.style.maxWidth = '100%'
            wrapper.style.display = 'flex'
            wrapper.style.justifyContent = 'center'
            const button = document.createElement('button')
            button.type = 'button'
            button.textContent = 'Continuar com Google'
            button.addEventListener('click', () => callback?.({ credential: token }))
            wrapper.appendChild(button)
            parent.replaceChildren(wrapper)
          }
        }
      }
    }
  }, credential)
}

export async function mockApi(page: Page, state: MockState) {
  state.requests ??= []
  const user = {
    ...USER,
    googleLinked: state.googleLinked ?? false,
    googleEmail: state.googleEmail ?? null
  }
  const record = (method: string, path: string, body?: unknown) => {
    state.requests!.push({ method, path, body })
  }

  await page.route('**/users/auth/me', route => fulfill(route, user))

  await page.route('**/users/auth/login', async route => {
    const body = route.request().postDataJSON() as { email?: string; password?: string; tokenGmail?: string } | null
    record('POST', '/users/auth/login', body)
    if (state.loginFailure) {
      return fulfillError(route, state.loginFailure.status, state.loginFailure.message)
    }
    if (body?.tokenGmail) {
      const googleEmail = decodeTokenPayload(body.tokenGmail)?.email ?? state.googleEmail ?? 'ana@uni.br'
      if (body.password !== undefined && body.password !== '') {
        if (state.googleLinkRequired) {
          const expected = state.googleLinkPassword ?? '123456'
          if (body.password !== expected) {
            return fulfillError(route, 400, 'Senha incorreta. Tente novamente.')
          }
          if (state.googleLinkConflict) {
            return fulfillError(route, state.googleLinkConflict.status, state.googleLinkConflict.message)
          }
          user.googleLinked = true
          user.googleEmail = googleEmail
          state.googleLinked = true
          state.googleEmail = googleEmail
          if (state.loginAppAccessRequired) return fulfill(route, null, 202, 'Enviamos as instruções de acesso para o seu e-mail.')
          return fulfill(route, { ...user, token: 'test-token' })
        }
        return fulfillError(
          route,
          401,
          'Conta Google não vinculada. Entre com e-mail e senha e vincule o Google no seu perfil.'
        )
      }
      if (state.googleLinkRequired) {
        return fulfill(
          route,
          { code: 'GOOGLE_LINK_REQUIRED' },
          409,
          'Já existe uma conta com este e-mail. Confirme sua senha para vincular o Google e entrar.'
        )
      }
      if (!user.googleLinked) {
        return fulfillError(
          route,
          401,
          'Conta Google não vinculada. Entre com e-mail e senha e vincule o Google no seu perfil.'
        )
      }
      if (state.loginAppAccessRequired) return fulfill(route, null, 202, 'Enviamos as instruções de acesso para o seu e-mail.')
      await fulfill(route, { ...user, token: 'test-token' })
      return
    }
    if (state.loginAppAccessRequired) return fulfill(route, null, 202, 'Enviamos as instruções de acesso para o seu e-mail.')
    const identifier = body?.email ?? user.email
    const resolvedEmail = identifier.includes('@') ? identifier : user.email
    await fulfill(route, { ...user, email: resolvedEmail, token: 'test-token' })
  })

  await page.route('**/users/auth/register', async route => {
    const body = route.request().postDataJSON() as Record<string, unknown> | null
    record('POST', '/users/auth/register', body)
    if (state.registerFailure) {
      return fulfillError(route, state.registerFailure.status, state.registerFailure.message)
    }
    await fulfill(route, null, 202)
  })

  await page.route('**/users/auth/google/link', async route => {
    const body = route.request().postDataJSON() as { tokenGmail?: string } | null
    record('POST', '/users/auth/google/link', body)
    if (state.googleLinkFailure) {
      return fulfillError(route, state.googleLinkFailure.status, state.googleLinkFailure.message)
    }
    const googleEmail = decodeTokenPayload(body?.tokenGmail)?.email ?? 'ana@uni.br'
    if (googleEmail.toLowerCase() !== user.email.toLowerCase()) {
      return fulfillError(route, 400, 'Use uma conta Google com o mesmo e-mail da sua conta EHS.')
    }
    user.googleLinked = true
    user.googleEmail = googleEmail
    state.googleLinked = true
    state.googleEmail = user.googleEmail
    await fulfill(route, null, 200, 'Conta Google vinculada com sucesso')
  })

  await page.route('**/users/auth/google/unlink', async route => {
    record('DELETE', '/users/auth/google/unlink')
    if (state.googleUnlinkFailure) {
      return fulfillError(route, state.googleUnlinkFailure.status, state.googleUnlinkFailure.message)
    }
    user.googleLinked = false
    user.googleEmail = null
    state.googleLinked = false
    state.googleEmail = null
    await fulfill(route, null, 200, 'Conta Google desvinculada com sucesso')
  })

  await page.route(url => url.pathname === '/tasks' || url.pathname.startsWith('/tasks/'), async route => {
    const request = route.request()
    const method = request.method()
    const tasks = (state.tasks ??= [])

    if (method === 'GET') {
      return fulfill(route, { total: tasks.length, page: 0, size: 100, items: tasks })
    }

    if (method === 'POST') {
      const body = request.postDataJSON() as Partial<MockTask>
      const task: MockTask = {
        id: `task-${state.nextTaskId ?? 100}`,
        createdDate: new Date().toISOString(),
        type: 'UNIQUE',
        status: 'PENDING',
        dailyStatistics: null,
        dailyCompletions: [],
        ...body,
        title: body.title ?? ''
      }
      state.nextTaskId = (state.nextTaskId ?? 100) + 1
      tasks.push(task)
      return fulfill(route, task)
    }

    const id = new URL(request.url()).pathname.split('/').pop()
    const task = tasks.find(item => item.id === id)
    if (!task) return fulfill(route, null, 404)

    if (method === 'PUT') {
      const body = request.postDataJSON() as Partial<MockTask> & { completionDate?: string | null }
      Object.assign(task, body)
      if (task.type === 'UNIQUE' && body.status) {
        task.completedDate = body.status === 'DONE' ? (body.completionDate ?? localDayKey()) : null
      }
      return fulfill(route, task)
    }

    if (method === 'DELETE') {
      state.tasks = tasks.filter(item => item.id !== id)
      return fulfill(route, null)
    }

    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: `unmocked ${method} ${new URL(request.url()).pathname}` })
    })
  })

  await page.route('**/study/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()

    const rawBody = request.postData()
    let parsedBody: unknown
    if (rawBody) {
      try { parsedBody = JSON.parse(rawBody) } catch { parsedBody = rawBody }
    }
    state.requests ??= []
    state.requests.push({ method, path, body: parsedBody })

    if (path === '/study/dashboard' && method === 'GET') {
      return fulfill(route, state.dashboard ?? DEFAULT_DASHBOARD)
    }

    if (path === '/study/credits' && method === 'GET') {
      if (state.creditsFailure) {
        return fulfillError(route, state.creditsFailure.status, state.creditsFailure.message)
      }
      state.credits ??= defaultCredits()
      return fulfill(route, state.credits)
    }

    if (path === '/study/credits/purchase' && method === 'POST') {
      if (state.creditsPurchaseFailure) {
        return fulfillError(route, state.creditsPurchaseFailure.status, state.creditsPurchaseFailure.message)
      }
      return fulfill(route, {
        paymentId: 'payment-1',
        url: state.creditsPurchaseUrl ?? 'https://checkout.stripe.test/session/credits',
        amountCents: state.credits?.creditPriceCents ?? 500,
        currency: 'BRL',
        status: 'PENDING'
      })
    }

    if ((path === '/study/review/analyze' || path === '/study/review/analyze-url') && method === 'POST') {
      const credits = (state.credits ??= defaultCredits())
      const feature = credits.features.abntReview
      if (state.abntLimitExceeded || (!credits.admin && feature.used >= feature.limit && credits.creditsBalance <= 0)) {
        return fulfillPlanLimit(
          route,
          'abntReview',
          feature.limit,
          state.abntLimitExceeded ? feature.limit : feature.used,
          'Você já usou sua revisão ABNT gratuita do mês. Compre um crédito avulso para analisar outro documento.'
        )
      }
      if (!credits.admin) {
        if (feature.used < feature.limit) feature.used += 1
        else credits.creditsBalance = Math.max(0, credits.creditsBalance - 1)
      }
      let title = 'Documento analisado'
      if (path === '/study/review/analyze-url') {
        try {
          const body = request.postDataJSON() as { url?: string } | null
          if (body?.url) title = body.url
        } catch { /* corpo inválido: mantém título padrão */ }
      }
      return fulfill(route, mockReviewReport(title))
    }

    if (path === '/study/simulations/generate' && method === 'POST') {
      const credits = (state.credits ??= defaultCredits())
      const usage = credits.features.simulation
      if (state.simulationLimitExceeded || (!credits.admin && usage.used >= usage.limit && credits.creditsBalance <= 0)) {
        return fulfillPlanLimit(
          route,
          'simulation',
          usage.limit,
          state.simulationLimitExceeded ? usage.limit : usage.used,
          'Você já usou seu simulado gratuito do mês. Compre um crédito avulso para gerar outro simulado.'
        )
      }
      if (!credits.admin) {
        if (usage.used < usage.limit) usage.used += 1
        else credits.creditsBalance = Math.max(0, credits.creditsBalance - 1)
      }
      const body = request.postDataJSON() as { questionCount?: number; difficulty?: string }
      const count = Math.max(1, Math.min(20, Number(body.questionCount ?? 5)))
      const difficulty = body.difficulty === 'easy' || body.difficulty === 'hard' ? body.difficulty : 'medium'
      const id = `simulation-${state.nextSimulationId ?? 10}`
      state.nextSimulationId = (state.nextSimulationId ?? 10) + 1
      const questions: MockSimulationQuestion[] = Array.from({ length: count }, (_, index) => ({
        prompt: `Pergunta ${index + 1}?`,
        options: ['Alternativa A', 'Alternativa B', 'Alternativa C', 'Alternativa D'],
        correctIndex: 0,
        explanation: `Explicação ${index + 1}`,
        sourceNoteTitle: 'Biologia'
      }))
      const simulation: MockSimulation = {
        id,
        title: 'Simulado de Biologia',
        difficulty,
        questionCount: count,
        createdAt: new Date().toISOString(),
        questions,
        attempts: []
      }
      state.simulations ??= []
      state.simulations.unshift(simulation)
      return fulfill(route, {
        id: simulation.id,
        title: simulation.title,
        difficulty: simulation.difficulty,
        createdAt: simulation.createdAt,
        questions: simulation.questions
      })
    }

    if (path === '/study/simulations' && method === 'GET') {
      const page = Number(url.searchParams.get('page') ?? 0)
      const size = Number(url.searchParams.get('size') ?? 20)
      const all = state.simulations ?? []
      const items = all.slice(page * size, page * size + size).map(simulation => {
        const attempts = [...simulation.attempts]
        const last = attempts[0] ?? null
        const best = attempts.length ? Math.max(...attempts.map(attempt => attempt.correct)) : null
        return {
          id: simulation.id,
          title: simulation.title,
          difficulty: simulation.difficulty,
          questionCount: simulation.questionCount,
          createdAt: simulation.createdAt,
          attemptsCount: attempts.length,
          bestCorrect: best,
          lastCorrect: last?.correct ?? null,
          lastAttemptAt: last?.submittedAt ?? null
        }
      })
      return fulfill(route, { total: all.length, page, size, items })
    }

    const simulationMatch = path.match(/^\/study\/simulations\/([^/]+)$/)
    if (simulationMatch && method === 'GET') {
      const simulation = (state.simulations ?? []).find(item => item.id === simulationMatch[1])
      if (!simulation) return fulfill(route, null, 404)
      return fulfill(route, simulation)
    }

    if (simulationMatch && method === 'DELETE') {
      const before = state.simulations ?? []
      state.simulations = before.filter(item => item.id !== simulationMatch[1])
      return fulfill(route, null)
    }

    const simulationAttemptMatch = path.match(/^\/study\/simulations\/([^/]+)\/attempts$/)
    if (simulationAttemptMatch && method === 'POST') {
      const simulation = (state.simulations ?? []).find(item => item.id === simulationAttemptMatch[1])
      if (!simulation) return fulfill(route, null, 404)
      const body = request.postDataJSON() as { answers?: Array<number | null> }
      const rawAnswers = body.answers ?? []
      const answers = simulation.questions.map((_, index) => {
        const value = rawAnswers[index]
        return typeof value === 'number' ? value : null
      })
      const correct = simulation.questions.reduce((total, question, index) => (
        answers[index] === question.correctIndex ? total + 1 : total
      ), 0)
      const attempt: MockSimulationAttempt = {
        id: `attempt-${state.nextSimulationAttemptId ?? 10}`,
        simulationId: simulation.id,
        correct,
        total: simulation.questions.length,
        answers,
        submittedAt: new Date().toISOString()
      }
      state.nextSimulationAttemptId = (state.nextSimulationAttemptId ?? 10) + 1
      simulation.attempts.unshift(attempt)
      return fulfill(route, attempt)
    }

    if (path === '/study/focus' && method === 'GET') {
      return fulfill(route, {
        total: state.sessions?.length ?? 0,
        page: 0,
        size: 100,
        items: state.sessions ?? []
      })
    }

    if (path === '/study/focus' && method === 'POST') {
      const body = request.postDataJSON() as { title: string; minutes: number }
      const session = { id: `session-${Date.now()}`, title: body.title, minutes: body.minutes, completedAt: new Date().toISOString() }
      state.sessions ??= []
      state.sessions.unshift(session)
      return fulfill(route, session)
    }

    if (path === '/study/projects' && method === 'GET') {
      return fulfill(route, {
        total: state.projects?.length ?? 0,
        page: 0,
        size: 100,
        items: state.projects ?? []
      })
    }

    if (path === '/study/projects' && method === 'POST') {
      const body = request.postDataJSON() as { title: string; status: string; advisor: string | null; link?: string | null }
      const project = {
        id: `project-${state.nextProjectId ?? 10}`,
        title: body.title,
        status: body.status,
        progress: 0,
        advisor: body.advisor ?? '',
        link: body.link ?? '',
        stages: [],
        versions: []
      }
      state.nextProjectId = (state.nextProjectId ?? 10) + 1
      state.projects ??= []
      state.projects.unshift(project)
      state.projectDetails ??= {}
      state.projectDetails[project.id] = project
      return fulfill(route, project)
    }

    if (path.startsWith('/study/projects/') && method === 'GET') {
      const id = path.split('/').pop()
      return fulfill(route, state.projectDetails?.[id ?? ''] ?? null)
    }

    if (path.startsWith('/study/projects/') && method === 'PUT') {
      const id = path.split('/').pop() ?? ''
      const body = request.postDataJSON() as { title?: string; advisor?: string | null; link?: string | null; status?: string | null }
      const details = state.projectDetails?.[id] as Record<string, unknown> | undefined
      const listProject = (state.projects as Array<Record<string, unknown>> | undefined)?.find(item => item.id === id)
      const target = details ?? listProject
      if (!target) return fulfill(route, null, 404)
      if (body.title !== undefined) target.title = body.title
      if (body.advisor !== undefined) target.advisor = body.advisor ?? ''
      if (body.link !== undefined) target.link = body.link ?? ''
      if (body.status) target.status = body.status
      if (listProject && listProject !== target) Object.assign(listProject, target)
      return fulfill(route, target)
    }

    if (path.startsWith('/study/projects/') && method === 'DELETE') {
      const id = path.split('/').pop() ?? ''
      state.projects = (state.projects ?? []).filter(item => (item as { id?: string }).id !== id)
      if (state.projectDetails) delete state.projectDetails[id]
      return fulfill(route, null)
    }

    const stageMatch = path.match(/^\/study\/project\/stage\/([^/]+)$/)
    if (stageMatch && method === 'PUT') {
      const stageId = stageMatch[1]
      const body = request.postDataJSON() as { idProject: string; title: string; done: boolean }
      const project = state.projectDetails?.[body.idProject] as { stages?: Array<{ id: string; name: string; done: boolean }> } | undefined
      const stage = project?.stages?.find(entry => entry.id === stageId)
      if (!stage) return fulfill(route, null, 404)
      Object.assign(stage, { name: body.title, done: body.done })
      return fulfill(route, stage)
    }

    if (path === '/study/project/stage' && method === 'POST') {
      const body = request.postDataJSON() as { idProject: string; title: string; done: boolean }
      const project = state.projectDetails?.[body.idProject] as { stages?: Array<{ id: string; name: string; done: boolean }> } | undefined
      if (!project) return fulfill(route, null, 404)
      project.stages ??= []
      const stage = { id: `stage-${Date.now()}`, name: body.title, done: body.done }
      project.stages.push(stage)
      return fulfill(route, stage)
    }

    if (path === '/study/project/stage/bulk' && method === 'POST') {
      const body = request.postDataJSON() as { idProject: string; titles: string[] }
      const project = state.projectDetails?.[body.idProject] as { stages?: Array<{ id: string; name: string; done: boolean }>; progress?: number } | undefined
      if (!project) return fulfill(route, null, 404)
      project.stages ??= []
      const stages = (body.titles ?? []).map((title, index) => ({ id: `stage-${Date.now()}-${index}`, name: title, done: false }))
      project.stages.push(...stages)
      return fulfill(route, { stages, projectProgress: project.progress ?? 0 })
    }

    const versionMatch = path.match(/^\/study\/project\/version\/([^/]+)$/)
    if (versionMatch && method === 'PUT') {
      const versionId = versionMatch[1]
      const body = request.postDataJSON() as { idProject: string; title: string; dueDate: string }
      const project = state.projectDetails?.[body.idProject] as { versions?: Array<{ id: string; title: string; dueDate: string }> } | undefined
      const version = project?.versions?.find(entry => entry.id === versionId)
      if (!version) return fulfill(route, null, 404)
      Object.assign(version, { title: body.title, dueDate: body.dueDate })
      return fulfill(route, version)
    }

    if (path === '/study/project/version' && method === 'POST') {
      const body = request.postDataJSON() as { idProject: string; title: string; dueDate: string }
      const project = state.projectDetails?.[body.idProject] as { versions?: Array<{ id: string; title: string; dueDate: string }> } | undefined
      if (!project) return fulfill(route, null, 404)
      project.versions ??= []
      const version = { id: `version-${Date.now()}`, title: body.title, dueDate: body.dueDate }
      project.versions.push(version)
      return fulfill(route, version)
    }

    if (path === '/study/flashcards/due' && method === 'GET') {
      const cards = state.flashcards ?? []
      const due = cards.filter(card => new Date(card.dueDate).getTime() <= Date.now())
      return fulfill(route, { total: due.length, page: 0, size: 500, items: due })
    }

    if (path === '/study/flashcards/decks' && method === 'GET') {
      const decks = state.flashcardDecks ?? []
      const cards = state.flashcards ?? []
      const items = decks.map(deck => ({
        ...deck,
        cards: [],
        dueCount: cards.filter(card => card.deckId === deck.id && new Date(card.dueDate).getTime() <= Date.now()).length
      }))
      return fulfill(route, { total: items.length, page: 0, size: 100, items })
    }

    if (path === '/study/flashcards/decks' && method === 'POST') {
      const body = request.postDataJSON() as { name: string; description?: string | null }
      const deck: MockFlashcardDeck = {
        id: `deck-${state.nextFlashcardDeckId ?? 10}`,
        name: body.name,
        description: body.description ?? null,
        cards: [],
        dueCount: 0
      }
      state.nextFlashcardDeckId = (state.nextFlashcardDeckId ?? 10) + 1
      state.flashcardDecks ??= []
      state.flashcardDecks.unshift(deck)
      return fulfill(route, deck)
    }

    const flashcardDeckMatch = path.match(/^\/study\/flashcards\/decks\/([^/]+)$/)
    if (flashcardDeckMatch) {
      const deckId = flashcardDeckMatch[1]
      const decks = state.flashcardDecks ?? []
      const deck = decks.find(item => item.id === deckId)
      if (!deck) return fulfill(route, null, 404)
      if (method === 'PUT') {
        const body = request.postDataJSON() as { name: string; description?: string | null }
        deck.name = body.name
        deck.description = body.description ?? null
        return fulfill(route, { ...deck, cards: [], dueCount: deck.dueCount ?? 0 })
      }
      if (method === 'DELETE') {
        state.flashcardDecks = decks.filter(item => item.id !== deckId)
        state.flashcards = (state.flashcards ?? []).filter(card => card.deckId !== deckId)
        return fulfill(route, null)
      }
    }

    const deckCardsMatch = path.match(/^\/study\/flashcards\/decks\/([^/]+)\/cards$/)
    if (deckCardsMatch) {
      const deckId = deckCardsMatch[1]
      const cards = (state.flashcards ??= [])
      if (method === 'GET') {
        const items = cards.filter(card => card.deckId === deckId)
        return fulfill(route, { total: items.length, page: 0, size: 500, items })
      }
      if (method === 'POST') {
        const body = request.postDataJSON() as { front: string; back: string; dueDate?: string | null; audio?: MockFlashcardAudio | null }
        const card: MockFlashcard = {
          id: `card-${state.nextFlashcardId ?? 10}`,
          deckId,
          front: body.front,
          back: body.back,
          dueDate: body.dueDate ?? new Date().toISOString(),
          intervalDays: 0,
          easeFactor: 2.5,
          repetitions: 0,
          lastReviewedAt: null,
          audio: body.audio ?? null
        }
        state.nextFlashcardId = (state.nextFlashcardId ?? 10) + 1
        cards.unshift(card)
        return fulfill(route, card)
      }
    }

    const cardAudioMatch = path.match(/^\/study\/flashcards\/cards\/([^/]+)\/audio$/)
    if (cardAudioMatch && method === 'DELETE') {
      const cardId = cardAudioMatch[1]
      const card = (state.flashcards ?? []).find(item => item.id === cardId)
      if (!card || !card.audio) return fulfill(route, null, 404)
      card.audio = null
      return fulfill(route, null)
    }

    const cardReviewMatch = path.match(/^\/study\/flashcards\/cards\/([^/]+)\/review$/)
    if (cardReviewMatch && method === 'POST') {
      const cardId = cardReviewMatch[1]
      const card = (state.flashcards ?? []).find(item => item.id === cardId)
      if (!card) return fulfill(route, null, 404)
      const body = request.postDataJSON() as { quality?: string }
      const now = Date.now()
      if ((body.quality ?? '').toLowerCase() === 'good') {
        card.repetitions += 1
        card.intervalDays = card.repetitions === 1 ? 1 : card.repetitions === 2 ? 3 : Math.max(1, Math.round(card.intervalDays * card.easeFactor))
        card.easeFactor = Math.max(1.3, card.easeFactor + 0.05)
      } else {
        card.repetitions = 0
        card.intervalDays = 1
        card.easeFactor = Math.max(1.3, card.easeFactor - 0.2)
      }
      card.lastReviewedAt = new Date(now).toISOString()
      card.dueDate = new Date(now + card.intervalDays * 86_400_000).toISOString()
      return fulfill(route, card)
    }

    const cardMatch = path.match(/^\/study\/flashcards\/cards\/([^/]+)$/)
    if (cardMatch) {
      const cardId = cardMatch[1]
      const cards = state.flashcards ?? []
      const card = cards.find(item => item.id === cardId)
      if (!card) return fulfill(route, null, 404)
      if (method === 'PUT') {
        const body = request.postDataJSON() as { front: string; back: string; dueDate?: string | null; audio?: MockFlashcardAudio | null }
        card.front = body.front
        card.back = body.back
        if (body.dueDate) card.dueDate = body.dueDate
        if (body.audio) card.audio = body.audio
        return fulfill(route, card)
      }
      if (method === 'DELETE') {
        state.flashcards = cards.filter(item => item.id !== cardId)
        return fulfill(route, null)
      }
    }

    if (path === '/study/notes/folders' && method === 'GET') {
      return fulfill(route, { total: state.folders.length, page: 0, size: 100, items: state.folders })
    }

    if (path === '/study/notes/folders' && method === 'POST') {
      const body = request.postDataJSON() as { name: string; parentId?: string | null }
      const parent = findMockFolder(state.folders, body.parentId)
      const folder: Folder = {
        id: `folder-${state.nextFolderId ?? 10}`,
        name: body.name,
        parentId: parent?.id ?? null,
        notes: [],
        subfolders: []
      }
      state.nextFolderId = (state.nextFolderId ?? 10) + 1
      if (parent) {
        parent.subfolders = parent.subfolders ?? []
        parent.subfolders.push(folder)
      } else {
        state.folders.push(folder)
      }
      return fulfill(route, folder)
    }

    if (path.startsWith('/study/notes/folders/') && method === 'PUT') {
      const id = path.split('/').pop()
      const body = request.postDataJSON() as { name: string }
      const folder = findMockFolder(state.folders, id)
      if (folder) folder.name = body.name
      return fulfill(route, folder ?? null)
    }

    if (path.startsWith('/study/notes/folders/') && method === 'DELETE') {
      const id = path.split('/').pop()
      if (id) removeMockFolder(state.folders, id)
      return fulfill(route, null)
    }

    if (path.startsWith('/study/notes/') && method === 'POST') {
      const folderId = path.split('/').pop()
      const folder = findMockFolder(state.folders, folderId)
      if (!folder) return fulfill(route, null, 404)
      const body = request.postDataJSON() as { title: string; content: string }
      const note: Note = {
        id: `note-${state.nextNoteId ?? 10}`,
        folderId: folder.id,
        title: body.title,
        content: body.content
      }
      state.nextNoteId = (state.nextNoteId ?? 10) + 1
      folder.notes.push(note)
      return fulfill(route, note)
    }

    if (path.startsWith('/study/notes/') && method === 'PUT') {
      const id = path.split('/').pop()
      const body = request.postDataJSON() as { title: string; content: string; folderId?: string }
      const source = flattenMockFolders(state.folders).find(folder => folder.notes.some(item => item.id === id))
      const note = source?.notes.find(item => item.id === id)
      if (source && note) {
        note.title = body.title
        note.content = body.content
        if (body.folderId && body.folderId !== note.folderId) {
          const target = findMockFolder(state.folders, body.folderId)
          if (target) {
            source.notes = source.notes.filter(item => item.id !== id)
            note.folderId = target.id
            target.notes.push(note)
          }
        }
      }
      return fulfill(route, note ?? null)
    }

    if (path.startsWith('/study/notes/') && method === 'DELETE') {
      const id = path.split('/').pop()
      flattenMockFolders(state.folders).forEach(folder => {
        folder.notes.splice(0, folder.notes.length, ...folder.notes.filter(note => note.id !== id))
      })
      return fulfill(route, null)
    }

    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: `unmocked ${method} ${path}` })
    })
  })
}
