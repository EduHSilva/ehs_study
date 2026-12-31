package com.studyflow.app.data.model

enum class TaskStatus { PENDING, WORKING, DONE, DELAYED, DELETED }

enum class TaskType { UNIQUE, DAILY, WEEKLY, MONTHLY, WEEKLY_GOAL }

data class DailyTaskStatistics(
    val scheduledDays: Int,
    val completedDays: Int,
    val skippedDays: Int,
    val completedToday: Boolean,
)

data class DailyTaskCompletion(
    val completionDate: String,
    val completedAt: String?,
)

data class Task(
    val id: String,
    val title: String,
    // Texto livre com anotações e links (ex.: gravações de aula); nulo quando não há detalhes.
    val details: String? = null,
    val createdDate: String?,
    val startDate: String?,
    val endDate: String?,
    val type: TaskType,
    val status: TaskStatus,
    // Dia em que uma tarefa UNIQUE foi concluída. Concluída, o calendário mostra a tarefa só
    // nesse dia; DAILY não usa (tem `dailyCompletions`).
    val completedDate: String? = null,
    // Dias da semana (1 = segunda .. 7 = domingo) usados pela WEEKLY.
    val recurrenceDays: List<Int> = emptyList(),
    // Dia do mês (1..31) usado pela MONTHLY; meses mais curtos usam o último dia.
    val recurrenceDayOfMonth: Int? = null,
    // Conclusões esperadas por semana na WEEKLY_GOAL.
    val weeklyGoal: Int? = null,
    val projectId: String? = null,
    val stageId: String? = null,
    val dailyStatistics: DailyTaskStatistics?,
    val dailyCompletions: List<DailyTaskCompletion>,
)

data class TaskInput(
    val title: String,
    val details: String? = null,
    val startDate: String?,
    val endDate: String?,
    val type: TaskType,
    val projectId: String? = null,
    val stageId: String? = null,
    val recurrenceDays: List<Int>? = null,
    val recurrenceDayOfMonth: Int? = null,
    val weeklyGoal: Int? = null,
)

/**
 * Campos opcionais: o back só recebe o que for enviado (`UpdateTaskDTO`).
 * `clearProjectLink` envia `projectId`/`stageId` como null explícito, desvinculando a tarefa
 * do projeto — sem ele, um id nulo é apenas omitido do corpo.
 */
data class TaskUpdate(
    val title: String? = null,
    val details: String? = null,
    val type: TaskType? = null,
    val startDate: String? = null,
    val endDate: String? = null,
    val status: TaskStatus? = null,
    val completionDate: String? = null,
    val projectId: String? = null,
    val stageId: String? = null,
    val clearProjectLink: Boolean = false,
    val recurrenceDays: List<Int>? = null,
    val recurrenceDayOfMonth: Int? = null,
    val weeklyGoal: Int? = null,
)

data class TaskPage(
    val total: Int,
    val page: Int,
    val size: Int,
    val items: List<Task>,
)

data class Note(val id: String, val folderId: String?, val title: String, val content: String)

data class NoteFolder(
    val id: String,
    val name: String,
    val parentId: String? = null,
    val notes: List<Note>,
    val subfolders: List<NoteFolder> = emptyList(),
)

data class NotePreview(val id: String, val title: String, val content: String)

data class FocusSession(val id: String, val title: String, val minutes: Int, val completedAt: String?)

data class WeeklyProgress(val completed: Int, val total: Int)

data class DashboardData(
    val weeklyProgress: WeeklyProgress,
    val tasks: List<Task>,
    val notes: List<NotePreview>,
)

enum class ProjectStatus { WAITING, WORKING, DONE }

data class Project(
    val id: String,
    val title: String,
    val progress: Int,
    val status: ProjectStatus,
    val advisor: String,
    val link: String = "",
)

data class ProjectStage(val id: String, val name: String, val done: Boolean, val projectProgress: Int? = null)

data class ProjectStagesBatch(val stages: List<ProjectStage>, val projectProgress: Int?)

data class ProjectVersion(val id: String, val title: String, val dueDate: String)

data class ProjectDetails(
    val project: Project,
    val stages: List<ProjectStage>,
    val versions: List<ProjectVersion>,
)

data class AbntCheck(val label: String, val passed: Boolean)

enum class ReferenceStatus { VALID, ATTENTION }

data class ReferenceCheck(val citation: String, val status: ReferenceStatus)

data class ReviewReport(
    val documentTitle: String,
    val excerpt: String,
    val flaggedExcerpt: String,
    val similarityPercent: Int,
    val abntChecks: List<AbntCheck>,
    val references: List<ReferenceCheck>,
)

data class FlashcardAudio(
    val provider: String,
    val fileId: String,
    val name: String,
    val mimeType: String,
    val sizeBytes: Long,
)

data class Flashcard(
    val id: String,
    val deckId: String?,
    val front: String,
    val back: String,
    val dueDate: String?,
    val intervalDays: Int,
    val easeFactor: Double,
    val repetitions: Int,
    val lastReviewedAt: String?,
    val audio: FlashcardAudio?,
)

data class FlashcardDeck(
    val id: String,
    val name: String,
    val description: String?,
    val dueCount: Long,
)

data class CreditsFeatureUsage(
    val used: Int,
    val limit: Int,
)

data class CreditsFeatures(
    val abntReview: CreditsFeatureUsage,
    val simulation: CreditsFeatureUsage,
)

data class CreditsStatus(
    val month: String,
    val timeZone: String,
    val admin: Boolean,
    val features: CreditsFeatures,
    val creditsBalance: Int,
    val creditPriceCents: Int,
)
