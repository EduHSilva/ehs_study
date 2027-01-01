import { computed, ref } from 'vue'
import { useI18n } from '../../composables/useI18n'
import { onSessionCacheReset } from '../../composables/useSessionCache'
import { createProject as createProjectRequest, createStage as createStageRequest, createStages as createStagesRequest, createVersion as createVersionRequest, deleteProject as deleteProjectRequest, getProjectDetails, getProjects, updateProject as updateProjectRequest, updateStage, updateVersion as updateVersionRequest } from './projects.api'
import { getTasksForProject } from '../tasks/tasks.api'
import { isTaskDone } from '../tasks/calendar'
import type { Task } from '../tasks/types'
import type { Project, ProjectDetails, ProjectStatus } from './types'

// Pendentes primeiro, depois em andamento e concluídos no fim; cada grupo em ordem alfabética.
const statusRank = (status: Project['status']) =>
  status === 'Concluído' ? 2 : status === 'Em andamento' ? 1 : 0

// O domínio usa os rótulos em pt-BR; a API espera o enum em inglês.
const STATUS_TO_API: Record<ProjectStatus, 'WAITING' | 'WORKING' | 'DONE'> = {
  Pendente: 'WAITING',
  'Em andamento': 'WORKING',
  Concluído: 'DONE'
}

const sortProjects = (list: Project[]): Project[] =>
  [...list].sort((a, b) => {
    const rank = statusRank(a.status) - statusRank(b.status)
    if (rank !== 0) return rank
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  })

// Cache de módulo: a lista, o projeto selecionado e as tarefas continuam disponíveis quando o
// usuário volta para a tela; a revalidação acontece em segundo plano.
const projects = ref<Project[]>([])
const details = ref<ProjectDetails | null>(null)
const selectedId = ref<string | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const projectTasks = ref<Task[]>([])
const tasksLoading = ref(false)
const tasksError = ref<string | null>(null)
let loaded = false
let inFlight: Promise<void> | null = null
let cacheEpoch = 0
let selectToken = 0

onSessionCacheReset(() => {
  cacheEpoch += 1
  loaded = false
  inFlight = null
  selectToken += 1
  projects.value = []
  details.value = null
  selectedId.value = null
  projectTasks.value = []
  tasksLoading.value = false
  tasksError.value = null
  loading.value = true
  error.value = null
})

export function useProjects() {
  const { t } = useI18n()
  const savingStageId = ref<string | null>(null)
  const savingVersionId = ref<string | null>(null)
  const savingNewStage = ref(false)
  const savingNewVersion = ref(false)
  const savingProject = ref(false)

  const tasksByStage = computed(() => {
    const map = new Map<string, Task[]>()
    for (const task of projectTasks.value) {
      const key = task.stageId ?? ''
      const list = map.get(key)
      if (list) list.push(task)
      else map.set(key, [task])
    }
    return map
  })

  const stageTasks = (stageId: string) => tasksByStage.value.get(stageId) ?? []
  const unassignedTasks = computed(() => tasksByStage.value.get('') ?? [])

  const loadTasks = async (id: string) => {
    tasksLoading.value = true
    tasksError.value = null
    try {
      projectTasks.value = await getTasksForProject(id)
    } catch {
      projectTasks.value = []
      tasksError.value = t('projectTasksLoadFailed')
    } finally {
      tasksLoading.value = false
    }
  }

  const load = (): Promise<void> => {
    if (inFlight) return inFlight
    const epoch = cacheEpoch
    loading.value = !loaded
    error.value = null
    inFlight = (async () => {
      try {
        const list = sortProjects(await getProjects())
        if (epoch !== cacheEpoch) return
        projects.value = list
        // Mantém o projeto aberto na visita anterior; se ele sumiu, abre o primeiro.
        const target = list.find(project => project.id === selectedId.value) ?? list[0] ?? null
        if (target) {
          await selectProject(target.id)
        } else {
          details.value = null
          selectedId.value = null
          projectTasks.value = []
        }
        loaded = true
      } catch {
        if (epoch !== cacheEpoch) return
        error.value = t('projectsLoadFailed')
      } finally {
        if (epoch === cacheEpoch) {
          loading.value = false
          inFlight = null
        }
      }
    })()
    return inFlight
  }

  const selectProject = async (id: string) => {
    const token = ++selectToken
    const changed = id !== selectedId.value
    selectedId.value = id
    // Trocar de projeto limpa o painel; revalidar o mesmo projeto mantém o conteúdo na tela e
    // não exibe de novo o aviso de carregamento das tarefas.
    const silent = !changed && details.value !== null
    if (changed) {
      details.value = null
      projectTasks.value = []
    }
    error.value = null
    tasksError.value = null
    tasksLoading.value = !silent
    // Detalhe e tarefas são independentes: buscar os dois juntos evita a espera em série, que
    // era o principal motivo do painel demorar a ficar "completo".
    const [detailsResult, tasksResult] = await Promise.allSettled([getProjectDetails(id), getTasksForProject(id)])
    if (token !== selectToken) return
    if (detailsResult.status === 'fulfilled') {
      details.value = detailsResult.value
    } else {
      error.value = t('projectDetailsLoadFailed')
    }
    if (tasksResult.status === 'fulfilled') {
      projectTasks.value = tasksResult.value
    } else {
      projectTasks.value = []
      tasksError.value = t('projectTasksLoadFailed')
    }
    tasksLoading.value = false
  }

  // O progresso é calculado no back; a etapa recém-salva devolve o valor já atualizado para o
  // painel e para a lista, sem recalcular no front.
  const applyStageProgress = (projectProgress: number | undefined) => {
    if (projectProgress === undefined || !details.value) return
    details.value.project.progress = projectProgress
    const listProject = projects.value.find(project => project.id === details.value?.project.id)
    if (listProject) listProject.progress = projectProgress
  }

  // `moduleTitles` já chega numerado pelo idioma ativo (ex.: "Módulo 1"); o usuário renomeia
  // depois. As etapas são criadas em uma única chamada, junto com o projeto recém-criado.
  const createProject = async (title: string, advisor: string, link: string, moduleTitles: string[] = []) => {
    if (!title.trim()) {
      error.value = t('projectTitleRequired')
      return false
    }
    savingProject.value = true
    error.value = null
    try {
      const created = await createProjectRequest(title.trim(), advisor.trim(), link.trim())
      if (moduleTitles.length) {
        try {
          const batch = await createStagesRequest(created.project.id, moduleTitles)
          created.stages = batch.stages
          if (batch.projectProgress !== undefined) created.project.progress = batch.projectProgress
        } catch {
          // O projeto já existe; só as etapas numeradas falharam e podem ser criadas à mão.
          error.value = t('stageCreateFailed')
        }
      }
      projects.value = sortProjects([created.project, ...projects.value])
      details.value = created
      selectedId.value = created.project.id
      projectTasks.value = []
      return true
    } catch {
      error.value = t('projectCreateFailed')
      return false
    } finally {
      savingProject.value = false
    }
  }

  const applyProjectUpdate = (updated: ProjectDetails) => {
    details.value = updated
    projects.value = sortProjects(projects.value.map(project => (project.id === updated.project.id ? updated.project : project)))
  }

  const saveProject = async (title: string, advisor: string, link: string): Promise<boolean> => {
    if (!selectedId.value) return false
    if (!title.trim()) {
      error.value = t('projectTitleRequired')
      return false
    }
    savingProject.value = true
    error.value = null
    try {
      applyProjectUpdate(await updateProjectRequest(selectedId.value, { title: title.trim(), advisor: advisor.trim(), link: link.trim() }))
      return true
    } catch {
      error.value = t('projectEditFailed')
      return false
    } finally {
      savingProject.value = false
    }
  }

  const setProjectStatus = async (status: ProjectStatus): Promise<boolean> => {
    if (!details.value || !selectedId.value) return false
    if (details.value.project.status === status) return true
    savingProject.value = true
    error.value = null
    try {
      applyProjectUpdate(await updateProjectRequest(selectedId.value, {
        title: details.value.project.title,
        advisor: details.value.project.advisor,
        status: STATUS_TO_API[status]
      }))
      return true
    } catch {
      error.value = t('projectUpdateFailed')
      return false
    } finally {
      savingProject.value = false
    }
  }

  const removeProject = async (): Promise<boolean> => {
    if (!selectedId.value) return false
    const id = selectedId.value
    savingProject.value = true
    error.value = null
    try {
      await deleteProjectRequest(id)
      projects.value = projects.value.filter(project => project.id !== id)
      details.value = null
      selectedId.value = null
      projectTasks.value = []
      const next = projects.value[0]
      if (next) await selectProject(next.id)
      return true
    } catch {
      error.value = t('projectDeleteFailed')
      return false
    } finally {
      savingProject.value = false
    }
  }

  const toggleStage = async (stageId: string) => {
    if (!details.value || !selectedId.value) return
    const stage = details.value.stages.find(entry => entry.id === stageId)
    if (!stage) return
    savingStageId.value = stageId
    try {
      const saved = await updateStage(selectedId.value, stageId, stage.name, !stage.done)
      Object.assign(stage, saved)
      applyStageProgress(saved.projectProgress)
    } catch {
      error.value = t('stageSaveFailed')
    } finally {
      savingStageId.value = null
    }
  }

  // Renomear a etapa reenvia o mesmo estado de conclusão; o back devolve o progresso novo.
  const saveStageTitle = async (stageId: string, title: string): Promise<boolean> => {
    if (!details.value || !selectedId.value || !title.trim()) return false
    const stage = details.value.stages.find(entry => entry.id === stageId)
    if (!stage) return false
    savingStageId.value = stageId
    error.value = null
    try {
      Object.assign(stage, await updateStage(selectedId.value, stageId, title.trim(), stage.done))
      return true
    } catch {
      error.value = t('stageSaveFailed')
      return false
    } finally {
      savingStageId.value = null
    }
  }

  const createStage = async (title: string) => {
    if (!details.value || !selectedId.value || !title.trim()) return false
    savingNewStage.value = true
    error.value = null
    try {
      const stage = await createStageRequest(selectedId.value, title.trim())
      details.value.stages.push(stage)
      applyStageProgress(stage.projectProgress)
      return true
    } catch {
      error.value = t('stageCreateFailed')
      return false
    } finally {
      savingNewStage.value = false
    }
  }

  const createVersion = async (title: string, dueDate: string) => {
    if (!details.value || !selectedId.value || !title.trim() || !dueDate) return false
    savingNewVersion.value = true
    error.value = null
    try {
      const version = await createVersionRequest(selectedId.value, title.trim(), new Date(dueDate).toISOString())
      details.value.versions.push(version)
      return true
    } catch {
      error.value = t('versionCreateFailed')
      return false
    } finally {
      savingNewVersion.value = false
    }
  }

  const updateVersion = async (versionId: string, title: string, dueDate: string) => {
    if (!details.value || !selectedId.value || !title.trim() || !dueDate) return false
    const version = details.value.versions.find(entry => entry.id === versionId)
    if (!version) return false
    savingVersionId.value = versionId
    error.value = null
    try {
      Object.assign(version, await updateVersionRequest(selectedId.value, versionId, title.trim(), new Date(dueDate).toISOString()))
      return true
    } catch {
      error.value = t('versionSaveFailed')
      return false
    } finally {
      savingVersionId.value = null
    }
  }

  return {
    projects,
    details,
    selectedId,
    loading,
    savingStageId,
    savingVersionId,
    savingNewStage,
    savingNewVersion,
    savingProject,
    error,
    projectTasks,
    tasksLoading,
    tasksError,
    stageTasks,
    unassignedTasks,
    isTaskDone,
    load,
    selectProject,
    loadTasks,
    createProject,
    saveProject,
    setProjectStatus,
    removeProject,
    createStage,
    createVersion,
    toggleStage,
    saveStageTitle,
    updateVersion
  }
}
