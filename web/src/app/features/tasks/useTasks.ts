import { computed, ref, watch } from 'vue'
import { copyToClipboard } from '../../composables/useClipboard'
import { useI18n } from '../../composables/useI18n'
import { onSessionCacheReset } from '../../composables/useSessionCache'
import { getProjectDetails, getProjects } from '../projects/projects.api'
import { createTask, deleteTask, getAllTasks, getTasksInRange, updateTask } from './tasks.api'
import { buildCalendarGrid, canComplete, dayKey, dayKeyFrom, parseDayKey, rangeFor, gridRangeFor, startOfDay, taskEnd, taskStart, taskCoversDay, isTaskDone, isCompletedOn, addDays, addMonths } from './calendar'
import { buildTaskStats } from './taskStats'
import type { TaskStats } from './taskStats'
import { formatTaskList, isoToLocalInput, localInputToIso } from './taskFormat'
import { toggleDetailsCheck as toggleCheckText } from './taskDetails'
import { isRecurringType } from './types'
import type { Project, ProjectStage } from '../projects/types'
import type { Task, TaskInput, TaskStatus, TaskType } from './types'

const TITLE_MIN_LENGTH = 1
export const PAGE_SIZE = 10

type TasksView = 'calendar' | 'all'
type TaskTypeFilter = 'all' | 'recurring' | 'unique'

// Cache de módulo: período, dia selecionado, lista e calendário continuam na tela quando o
// usuário sai e volta; a revalidação roda em segundo plano.
const todayKey = ref(dayKey(new Date()))
const anchor = ref(startOfDay(new Date()))
const mode = ref<'week' | 'month'>('week')
const periodTasks = ref<Task[]>([])
const selectedDay = ref<string | null>(dayKey(new Date()))
const items = ref<Task[]>([])
const filteredTasks = ref<Task[]>([])
const loading = ref(true)
const page = ref(0)
const total = ref(0)
const error = ref<string | null>(null)
const projectOptions = ref<Project[]>([])
const stagesByProject = ref<Record<string, ProjectStage[]>>({})
const projectFilter = ref('')
const viewMode = ref<TasksView>('calendar')
const typeFilter = ref<TaskTypeFilter>('all')
const searchQuery = ref('')
// Acervo do modo "Todas": só é buscado na primeira entrada no modo e revalidado nas mutações.
const allTasks = ref<Task[]>([])
let allLoaded = false
let loaded = false
let inFlight: Promise<void> | null = null
let cacheEpoch = 0

onSessionCacheReset(() => {
  cacheEpoch += 1
  loaded = false
  inFlight = null
  allLoaded = false
  todayKey.value = dayKey(new Date())
  anchor.value = startOfDay(new Date())
  mode.value = 'week'
  periodTasks.value = []
  selectedDay.value = todayKey.value
  items.value = []
  filteredTasks.value = []
  page.value = 0
  total.value = 0
  projectOptions.value = []
  stagesByProject.value = {}
  projectFilter.value = ''
  viewMode.value = 'calendar'
  typeFilter.value = 'all'
  searchQuery.value = ''
  allTasks.value = []
  loading.value = true
  error.value = null
})

// O app pode ficar aberto de um domingo para segunda: ao voltar o foco, "hoje" acompanha o
// calendário local, senão a conclusão feita no domingo seria enviada com o dia/de semana errados.
if (typeof window !== 'undefined') {
  const syncToday = () => {
    const current = dayKey(new Date())
    if (current === todayKey.value) return
    const previousToday = todayKey.value
    todayKey.value = current
    if (selectedDay.value === previousToday) selectedDay.value = current
  }
  window.addEventListener('focus', syncToday)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncToday()
  })
}

export function useTasks() {
  const { t } = useI18n()

  // Período e calendário navegável
  const calendarLoading = ref(false)

  const pageLoading = ref(false)
  const savingId = ref<string | null>(null)
  const deletingId = ref<string | null>(null)
  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  const formOpen = ref(false)
  const title = ref('')
  const details = ref('')
  const startDate = ref('')
  const endDate = ref('')
  const type = ref<TaskType>('UNIQUE')
  const recurrenceDays = ref<number[]>([])
  const recurrenceDayOfMonth = ref<number | null>(null)
  const weeklyGoal = ref<number | null>(null)
  const projectId = ref('')
  const stageId = ref('')
  const creating = ref(false)
  const updating = ref(false)
  const editingId = ref<string | null>(null)
  const formError = ref<string | null>(null)

  const statsOpen = ref(false)
  const statsLoading = ref(false)
  const statsTasks = ref<TaskStats[]>([])
  const statsError = ref<string | null>(null)

  const stages = computed(() => (projectId.value ? stagesByProject.value[projectId.value] ?? [] : []))
  const projectName = (task: Task) => projectOptions.value.find(project => project.id === task.projectId)?.title ?? ''
  const stageName = (task: Task) =>
    (task.projectId ? stagesByProject.value[task.projectId]?.find(stage => stage.id === task.stageId)?.name : '') ?? ''
  const editingTask = computed<Task | null>(() => {
    if (!editingId.value) return null
    return periodTasks.value.find(task => task.id === editingId.value)
      ?? allTasks.value.find(task => task.id === editingId.value)
      ?? items.value.find(task => task.id === editingId.value)
      ?? null
  })

  const loadStages = async (id: string) => {
    if (stagesByProject.value[id]) return
    try {
      const details = await getProjectDetails(id)
      stagesByProject.value = { ...stagesByProject.value, [id]: details.stages }
    } catch {
      stagesByProject.value = { ...stagesByProject.value, [id]: [] }
    }
  }

  const loadProjectOptions = async () => {
    try {
      projectOptions.value = await getProjects()
    } catch {
      projectOptions.value = []
    }
    if (projectId.value) await loadStages(projectId.value)
  }

  // Nomes de projeto/etapa para as tags da lista: as etapas só vêm no detalhe do projeto.
  const resolveTaskLinks = async () => {
    const ids = [...new Set([...periodTasks.value, ...allTasks.value]
      .map(task => task.projectId)
      .filter((id): id is string => !!id))]
    await Promise.all(ids.filter(id => !stagesByProject.value[id]).map(loadStages))
  }

  // `sync` para o reset da etapa acontecer antes de `openEdit` reaplicar a etapa da tarefa.
  watch(projectId, id => {
    stageId.value = ''
    if (id) void loadStages(id)
  }, { flush: 'sync' })

  // No modo "Todas" o toggle age sempre em hoje, independente do dia selecionado no calendário.
  // No calendário, o dia escolhido — senão hoje. O checkbox e a ação usam o mesmo dia, senão a
  // tela mostraria o estado de hoje enquanto o clique marcaria outro dia.
  const targetDay = computed(() =>
    viewMode.value === 'all' ? todayKey.value : (selectedDay.value ?? todayKey.value)
  )
  const isDone = (task: Task) =>
    isRecurringType(task.type)
      ? isCompletedOn(task, targetDay.value, todayKey.value)
      : task.status === 'DONE'
  const canToggle = (task: Task) => canComplete(task, targetDay.value)
  const range = computed(() => rangeFor(anchor.value, mode.value))
  const gridRange = computed(() => gridRangeFor(anchor.value, mode.value))
  const visibleTasks = computed(() =>
    projectFilter.value
      ? periodTasks.value.filter(task => task.projectId === projectFilter.value)
      : periodTasks.value
  )
  // Busca sem distinguir maiúsculas/acentos: "capitulo" acha "Capítulo".
  const normalizeText = (value: string) =>
    value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const filteredAllTasks = computed(() => {
    const query = normalizeText(searchQuery.value)
    return allTasks.value.filter(task => {
      if (task.status === 'DELETED') return false
      if (projectFilter.value && task.projectId !== projectFilter.value) return false
      if (typeFilter.value === 'recurring' && !isRecurringType(task.type)) return false
      if (typeFilter.value === 'unique' && isRecurringType(task.type)) return false
      if (query && !normalizeText(task.title).includes(query)) return false
      return true
    })
  })
  const calendar = computed(() => buildCalendarGrid(visibleTasks.value, anchor.value, mode.value, todayKey.value))
  const lastPage = computed(() => Math.max(0, Math.ceil(total.value / PAGE_SIZE) - 1))
  const canGoPrev = computed(() => page.value > 0)
  const canGoNext = computed(() => page.value < lastPage.value)
  const pendingCount = computed(() => items.value.filter(item => !isTaskDone(item, todayKey.value)).length)
  const recurringCount = computed(() => items.value.filter(item => isRecurringType(item.type)).length)

  const paginate = (all: Task[]) => {
    filteredTasks.value = all
    total.value = all.length
    const maxPage = Math.max(0, Math.ceil(all.length / PAGE_SIZE) - 1)
    if (page.value > maxPage) page.value = maxPage
    items.value = all.slice(page.value * PAGE_SIZE, (page.value + 1) * PAGE_SIZE)
  }

  // Copia a lista filtrada inteira (não só a página visível) como checklist para colar fora do app.
  const copyTasks = async (): Promise<boolean> => {
    const text = formatTaskList(filteredTasks.value)
    if (!text) return false
    if (!(await copyToClipboard(text))) {
      error.value = t('tasksCopyFailed')
      return false
    }
    copied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 2000)
    return true
  }

  const applyFilter = () => {
    if (viewMode.value === 'all') {
      paginate(filteredAllTasks.value)
      return
    }
    const key = selectedDay.value
    if (key) {
      paginate(visibleTasks.value.filter(task => taskCoversDay(task, key, todayKey.value)))
      return
    }
    const { from, to } = range.value
    const fromMs = startOfDay(from).getTime()
    const toMs = startOfDay(to).getTime()
    paginate(visibleTasks.value.filter(task => {
      if (task.status === 'DELETED') return false
      if (isRecurringType(task.type)) {
        const start = taskStart(task)
        return !start || startOfDay(start).getTime() <= toMs
      }
      const taskFrom = taskStart(task)
      const taskTo = taskEnd(task)
      if (!taskFrom || !taskTo) return false
      const a = startOfDay(taskFrom).getTime()
      const b = startOfDay(taskTo).getTime()
      return b >= fromMs && a <= toMs
    }))
  }

  const fetchPeriod = async () => {
    // Busca a grade completa (inclui dias vizinhos do mês); o filtro da lista usa o período estrito.
    const { from, to } = gridRange.value
    periodTasks.value = await getTasksInRange(from, to)
    await resolveTaskLinks()
  }

  const fetchAllTasks = async () => {
    allTasks.value = await getAllTasks()
    allLoaded = true
    await resolveTaskLinks()
  }

  // Mantém o acervo em cache coerente quando uma mutação acontece com o calendário ativo.
  const refreshAllIfLoaded = async () => {
    if (!allLoaded) return
    try {
      await fetchAllTasks()
    } catch {
      // A lista "Todas" é revalidada ao voltar ao modo; um erro aqui não derruba o calendário.
    }
  }

  const refresh = async () => {
    pageLoading.value = true
    calendarLoading.value = true
    error.value = null
    try {
      await fetchPeriod()
      if (viewMode.value === 'all') {
        await fetchAllTasks()
      } else {
        await refreshAllIfLoaded()
      }
      applyFilter()
    } catch {
      error.value = t('tasksLoadFailed')
    } finally {
      pageLoading.value = false
      calendarLoading.value = false
    }
  }

  const load = (): Promise<void> => {
    if (inFlight) return inFlight
    const epoch = cacheEpoch
    loading.value = !loaded
    inFlight = (async () => {
      try {
        const previousToday = todayKey.value
        todayKey.value = dayKey(new Date())
        // Se o app ficou aberto e o dia virou, o dia selecionado acompanha "hoje".
        if (selectedDay.value === previousToday) selectedDay.value = todayKey.value
        // Projetos (para as opções do formulário) e tarefas do período não dependem entre si:
        // buscar juntos evita a soma das duas esperas no primeiro carregamento.
        await Promise.all([loadProjectOptions(), refresh()])
        if (epoch !== cacheEpoch) return
        loaded = true
      } finally {
        if (epoch === cacheEpoch) {
          loading.value = false
          inFlight = null
        }
      }
    })()
    return inFlight
  }

  const navigate = async (step: number) => {
    anchor.value = mode.value === 'week' ? addDays(anchor.value, step * 7) : addMonths(anchor.value, step)
    selectedDay.value = null
    await refresh()
  }

  const jumpTo = async (key: string) => {
    const day = parseDayKey(key)
    const { from, to } = range.value
    if (day.getTime() < from.getTime() || day.getTime() > to.getTime()) {
      anchor.value = day
      selectedDay.value = null
      await refresh()
      return
    }
    selectedDay.value = selectedDay.value === key ? null : key
    page.value = 0
    applyFilter()
  }

  const setMode = async (next: 'week' | 'month') => {
    if (mode.value === next) return
    mode.value = next
    selectedDay.value = null
    await refresh()
  }

  const setViewMode = async (next: TasksView) => {
    if (viewMode.value === next) return
    viewMode.value = next
    page.value = 0
    // O acervo inteiro só é buscado na primeira vez que o modo "Todas" é aberto.
    if (next === 'all' && !allLoaded) {
      const epoch = cacheEpoch
      pageLoading.value = true
      error.value = null
      try {
        await fetchAllTasks()
      } catch {
        if (epoch === cacheEpoch) error.value = t('tasksLoadFailed')
      } finally {
        if (epoch === cacheEpoch) pageLoading.value = false
      }
      if (epoch !== cacheEpoch) return
    }
    applyFilter()
  }

  const goToPage = (target: number) => {
    const next = Math.min(Math.max(target, 0), lastPage.value)
    if (next === page.value) return
    page.value = next
    applyFilter()
  }

  watch([range, selectedDay], () => {
    page.value = 0
  })

  watch(projectFilter, () => {
    page.value = 0
    applyFilter()
  })

  // Filtros de tipo e busca valem para o modo "Todas"; qualquer mudança volta para a página 0.
  watch([typeFilter, searchQuery], () => {
    page.value = 0
    applyFilter()
  })

  const resetForm = () => {
    title.value = ''
    details.value = ''
    startDate.value = ''
    endDate.value = ''
    type.value = 'UNIQUE'
    recurrenceDays.value = []
    recurrenceDayOfMonth.value = null
    weeklyGoal.value = null
    projectId.value = ''
    stageId.value = ''
    formError.value = null
  }

  const closeForm = () => {
    formOpen.value = false
    editingId.value = null
    resetForm()
  }

  const toggleForm = () => {
    if (formOpen.value) {
      closeForm()
      return
    }
    editingId.value = null
    resetForm()
    formOpen.value = true
  }

  // O `watch` de `projectId` roda em `sync`, então ele limpa a etapa antes da gente reaplicar
  // a etapa da tarefa logo abaixo.
  const openEdit = (task: Task) => {
    formOpen.value = true
    editingId.value = task.id
    formError.value = null
    title.value = task.title
    details.value = task.details ?? ''
    type.value = task.type
    recurrenceDays.value = [...task.recurrenceDays]
    recurrenceDayOfMonth.value = task.recurrenceDayOfMonth
    weeklyGoal.value = task.weeklyGoal
    startDate.value = isoToLocalInput(task.startDate)
    endDate.value = isoToLocalInput(task.endDate)
    projectId.value = task.projectId ?? ''
    stageId.value = task.stageId ?? ''
    if (task.projectId) void loadStages(task.projectId)
  }

  const validate = (): boolean => {
    formError.value = null
    if (title.value.trim().length < TITLE_MIN_LENGTH) {
      formError.value = t('taskTitleRequired')
      return false
    }
    if (startDate.value && !localInputToIso(startDate.value)) {
      formError.value = t('taskStartDateInvalid')
      return false
    }
    if (endDate.value && !localInputToIso(endDate.value)) {
      formError.value = t('taskEndDateInvalid')
      return false
    }
    // Numa UNIQUE o fim não pode vir antes do início.
    if (type.value === 'UNIQUE' && startDate.value && endDate.value && startDate.value > endDate.value) {
      formError.value = t('taskRangeInverted')
      return false
    }
    if (type.value === 'WEEKLY' && recurrenceDays.value.length === 0) {
      formError.value = t('taskWeekdaysRequired')
      return false
    }
    if (type.value === 'MONTHLY'
      && (recurrenceDayOfMonth.value === null || recurrenceDayOfMonth.value < 1 || recurrenceDayOfMonth.value > 31)) {
      formError.value = t('taskMonthDayRequired')
      return false
    }
    if (type.value === 'WEEKLY_GOAL'
      && (weeklyGoal.value === null || weeklyGoal.value < 1 || weeklyGoal.value > 7)) {
      formError.value = t('taskWeeklyGoalRequired')
      return false
    }
    return true
  }

  const recurrenceFields = () => ({
    recurrenceDays: type.value === 'WEEKLY' ? [...recurrenceDays.value].sort((a, b) => a - b) : null,
    recurrenceDayOfMonth: type.value === 'MONTHLY' ? recurrenceDayOfMonth.value : null,
    weeklyGoal: type.value === 'WEEKLY_GOAL' ? weeklyGoal.value : null
  })

  // Numa UNIQUE sem início explícito, o fim define o dia único. Nas recorrentes o início é hoje,
  // porque a recorrência passa a valer a partir do cadastro.
  const buildInput = (): TaskInput => {
    const end = localInputToIso(endDate.value)
    const link = projectId.value ? { projectId: projectId.value, stageId: stageId.value || null } : { projectId: null, stageId: null }
    const recurrence = recurrenceFields()
    const detailsValue = details.value.trim() || null
    if (type.value !== 'UNIQUE') {
      return {
        title: title.value.trim(),
        details: detailsValue,
        startDate: localInputToIso(startDate.value) ?? new Date().toISOString(),
        endDate: end,
        type: type.value,
        ...link,
        ...recurrence
      }
    }
    const start = localInputToIso(startDate.value) ?? end
    return { title: title.value.trim(), details: detailsValue, startDate: start, endDate: end, type: 'UNIQUE', ...link }
  }

  const create = async (): Promise<boolean> => {
    if (creating.value || !validate()) return false
    creating.value = true
    try {
      const input = buildInput()
      const focusDay = dayKey(new Date(input.startDate ?? input.endDate ?? new Date()))
      await createTask(input)

      if (viewMode.value === 'all') {
        // No modo "Todas" permanece nele: atualiza o acervo sem mexer no calendário.
        await Promise.all([fetchPeriod(), fetchAllTasks()])
        page.value = 0
        applyFilter()
      } else {
        // Destaca o dia da task criada; se ele estiver fora do período visível, move o calendário até lá.
        selectedDay.value = focusDay
        const { from, to } = range.value
        const time = parseDayKey(focusDay).getTime()
        if (time < startOfDay(from).getTime() || time > startOfDay(to).getTime()) anchor.value = parseDayKey(focusDay)
        await fetchPeriod()
        await refreshAllIfLoaded()
        page.value = 0
        applyFilter()
      }
      resetForm()
      return true
    } catch {
      formError.value = t('taskCreateFailed')
      return false
    } finally {
      creating.value = false
    }
  }

  // Na edição o início/fim vazios viram `null`; o back mantém o valor atual nesse caso.
  const buildUpdate = (): TaskInput => {
    const link = projectId.value ? { projectId: projectId.value, stageId: stageId.value || null } : { projectId: null, stageId: null }
    return {
      title: title.value.trim(),
      // String vazia limpa os detalhes no back; omitir manteria o valor atual.
      details: details.value.trim(),
      type: type.value,
      startDate: localInputToIso(startDate.value),
      endDate: localInputToIso(endDate.value),
      ...link,
      ...recurrenceFields()
    }
  }

  const saveEdit = async (): Promise<boolean> => {
    const id = editingId.value
    if (!id || updating.value || !validate()) return false
    updating.value = true
    formError.value = null
    let saved: Task
    try {
      saved = await updateTask({ id, ...buildUpdate() })
    } catch {
      formError.value = t('taskEditFailed')
      updating.value = false
      return false
    }
    // O PUT não devolve o histórico completo da DAILY; preserva o que a lista já tinha.
    const previous = periodTasks.value.find(task => task.id === id)
      ?? allTasks.value.find(task => task.id === id)
      ?? items.value.find(task => task.id === id)
    const merged: Task = { ...saved, dailyCompletions: previous?.dailyCompletions ?? saved.dailyCompletions }
    const patch = (task: Task) => (task.id === id ? merged : task)
    periodTasks.value = periodTasks.value.map(patch)
    allTasks.value = allTasks.value.map(patch)
    filteredTasks.value = filteredTasks.value.map(patch)
    items.value = items.value.map(patch)
    closeForm()
    try {
      await fetchPeriod()
      if (viewMode.value === 'all') await fetchAllTasks()
      else await refreshAllIfLoaded()
      applyFilter()
    } catch {
      error.value = t('tasksLoadFailed')
    } finally {
      updating.value = false
    }
    return true
  }

  const submitForm = () => (editingId.value ? saveEdit() : create())

const nextStatus = (status: TaskStatus): TaskStatus => (status === 'DONE' ? 'PENDING' : 'DONE')

  const toggle = async (id: string) => {
    const current = items.value.find(item => item.id === id)
    if (!current || savingId.value === id) return
    const day = targetDay.value
    error.value = null

    // O back recusa `completionDate` futuro e dias fora da recorrência — avisamos antes de
    // chamar em vez de deixar a conclusão cair num dia diferente do que o usuário escolheu.
    if (isRecurringType(current.type)) {
      if (day > todayKey.value) {
        error.value = t('taskCompletionFuture')
        return
      }
      if (!canComplete(current, day)) {
        error.value = t('taskCompletionNotScheduled')
        return
      }
    }

    const wasDone = isDone(current)
    const next = nextStatus(wasDone ? 'DONE' : 'PENDING')
    const previous = { ...current }

    // O dia escolhido vai explícito para o back: sem `completionDate` ele usa o "hoje" do
    // servidor, que já pode ser segunda (UTC) quando o usuário conclui no domingo à noite — e a
    // conclusão escorregava para a semana seguinte.
    const completionDate = day
    const optimistic: Task = {
      ...current,
      status: next,
      completedDate: isRecurringType(current.type) ? current.completedDate : (next === 'DONE' ? day : null),
      dailyStatistics: current.dailyStatistics
        ? { ...current.dailyStatistics, completedToday: next === 'DONE' && day === todayKey.value }
        : null,
      dailyCompletions: next === 'DONE'
        ? [...current.dailyCompletions.filter(e => dayKeyFrom(e.completionDate) !== day),
           { completionDate: day, completedAt: new Date().toISOString() }]
        : current.dailyCompletions.filter(e => dayKeyFrom(e.completionDate) !== day)
    }
    Object.assign(current, optimistic)
    savingId.value = id
    try {
      const saved = await updateTask({ id: current.id, status: next, completionDate })
      // A resposta do PUT vem sem `dailyCompletions` (só o detalhe as traz), então reaplicar ela
      // apagaria o histórico. Numa recorrente recarrega a lista, que é onde o back devolve os dias.
      if (isRecurringType(current.type)) {
        Object.assign(current, { ...saved, dailyCompletions: optimistic.dailyCompletions })
        const patch = (task: Task) =>
          task.id === saved.id ? { ...saved, dailyCompletions: optimistic.dailyCompletions } : task
        periodTasks.value = periodTasks.value.map(patch)
        allTasks.value = allTasks.value.map(patch)
        filteredTasks.value = filteredTasks.value.map(patch)
        items.value = items.value.map(patch)
        await fetchPeriod()
        if (viewMode.value === 'all') await fetchAllTasks()
        else await refreshAllIfLoaded()
        applyFilter()
      } else {
        Object.assign(current, saved)
        const patch = (task: Task) => (task.id === saved.id ? saved : task)
        periodTasks.value = periodTasks.value.map(patch)
        allTasks.value = allTasks.value.map(patch)
        filteredTasks.value = filteredTasks.value.map(patch)
        items.value = items.value.map(patch)
        // No modo "Todas" a linha permanece na mesma lista; no calendário mantém o comportamento atual.
        if (viewMode.value === 'all') applyFilter()
      }
    } catch {
      Object.assign(current, previous)
      error.value = t('taskSaveFailed')
    } finally {
      savingId.value = null
    }
  }

  // Checklist dos detalhes: o texto é a fonte da verdade, então a marcação é otimista e manda
  // só `details` — sem passar pelo formulário de edição.
  const saveDetails = async (id: string, text: string) => {
    const current = items.value.find(item => item.id === id)
      ?? periodTasks.value.find(task => task.id === id)
      ?? allTasks.value.find(task => task.id === id)
    if (!current) return
    const previous = current.details
    current.details = text
    error.value = null
    try {
      const saved = await updateTask({ id, details: text })
      const patch = (task: Task) => (task.id === id ? { ...task, details: saved.details } : task)
      periodTasks.value = periodTasks.value.map(patch)
      allTasks.value = allTasks.value.map(patch)
      filteredTasks.value = filteredTasks.value.map(patch)
      items.value = items.value.map(patch)
    } catch {
      current.details = previous
      error.value = t('taskSaveFailed')
    }
  }

  const toggleDetailsCheck = (id: string, index: number) => {
    const current = items.value.find(item => item.id === id)
      ?? periodTasks.value.find(task => task.id === id)
      ?? allTasks.value.find(task => task.id === id)
    if (!current?.details) return
    void saveDetails(id, toggleCheckText(current.details, index))
  }

  const loadStats = async () => {
    statsLoading.value = true
    statsError.value = null
    try {
      const to = startOfDay(new Date())
      const from = addDays(to, -29) // últimos 30 dias
      const tasks = await getTasksInRange(from, to)
      const filtered = projectFilter.value ? tasks.filter(task => task.projectId === projectFilter.value) : tasks
      statsTasks.value = buildTaskStats(filtered, from, to, todayKey.value)
    } catch {
      statsError.value = t('taskStatsLoadFailed')
      statsTasks.value = []
    } finally {
      statsLoading.value = false
    }
  }

  const toggleStats = async () => {
    statsOpen.value = !statsOpen.value
    if (statsOpen.value) await loadStats()
  }

  const remove = async (id: string) => {
    if (deletingId.value === id) return
    deletingId.value = id
    try {
      await deleteTask(id)
      if (editingId.value === id) closeForm()
      const keep = (task: Task) => task.id !== id
      periodTasks.value = periodTasks.value.filter(keep)
      allTasks.value = allTasks.value.filter(keep)
      filteredTasks.value = filteredTasks.value.filter(keep)
      items.value = items.value.filter(keep)
      applyFilter()
    } catch {
      error.value = t('taskDeleteFailed')
    } finally {
      deletingId.value = null
    }
  }

  return {
    items,
    loading,
    pageLoading,
    calendarLoading,
    page,
    total,
    lastPage,
    canGoPrev,
    canGoNext,
    error,
    savingId,
    deletingId,
    copied,
    pendingCount,
    recurringCount,
    anchor,
    mode,
    calendar,
    selectedDay,
    projectFilter,
    viewMode,
    typeFilter,
    searchQuery,
    formOpen,
    title,
    details,
    startDate,
    endDate,
    type,
    recurrenceDays,
    recurrenceDayOfMonth,
    weeklyGoal,
    projectId,
    stageId,
    projectOptions,
    stages,
    projectName,
    stageName,
    creating,
    updating,
    editingId,
    editingTask,
    formError,
    todayKey,
    isDone,
    canToggle,
    statsOpen,
    statsLoading,
    statsTasks,
    statsError,
    toggleStats,
    loadStats,
    load,
    refresh,
    goToPage,
    navigate,
    jumpTo,
    setMode,
    setViewMode,
    toggle,
    toggleDetailsCheck,
    copyTasks,
    remove,
    toggleForm,
    create,
    openEdit,
    submitForm
  }
}
