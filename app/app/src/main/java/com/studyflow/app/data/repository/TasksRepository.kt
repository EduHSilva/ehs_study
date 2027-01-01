package com.studyflow.app.data.repository

import com.studyflow.app.data.mappers.Mappers
import com.studyflow.app.data.model.Task
import com.studyflow.app.data.model.TaskInput
import com.studyflow.app.data.model.TaskPage
import com.studyflow.app.data.model.TaskStatus
import com.studyflow.app.data.model.TaskType
import com.studyflow.app.data.model.TaskUpdate
import com.studyflow.app.data.remote.CreateTaskRequest
import com.studyflow.app.data.remote.TasksApi
import com.studyflow.app.data.remote.UpdateTaskRequest
import com.studyflow.app.core.network.unwrap
import com.studyflow.app.domain.tasks.StudyCalendar
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import java.time.LocalDate

class TasksRepository(private val api: TasksApi) {
    suspend fun getTasks(page: Int = 0, size: Int = 10): TaskPage {
        val payload = api.list(page = page, size = size).unwrap()
        return TaskPage(
            total = payload.total ?: 0,
            page = payload.page ?: page,
            size = payload.size ?: size,
            items = payload.items.orEmpty().map { Mappers.task(it) },
        )
    }

    /**
     * Filtro por período. O back responde 500 quando `start`/`end` recebem valor; nesse caso o
     * web refaz a busca com uma janela larga e filtra no cliente — e é o que fazemos aqui também.
     * O recorte final usa o calendário local, com um dia de folga em cada lado na consulta.
     */
    suspend fun getTasksInRange(from: LocalDate, to: LocalDate): List<Task> {
        val collected = try {
            fetchAllPages(
                start = StudyCalendar.dayKey(from.minusDays(1)),
                end = StudyCalendar.dayKey(to.plusDays(1)),
            )
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            fetchAllPages(
                start = LocalDate.of(from.year - 2, 1, 1).toString(),
                end = LocalDate.of(to.year + 2, 12, 31).toString(),
            )
        }
        return collected.filter { task ->
            if (task.status == TaskStatus.DELETED) return@filter false
            if (task.type != TaskType.UNIQUE) {
                val start = StudyCalendar.taskStart(task)
                start == null || !start.isAfter(to)
            } else {
                val taskFrom = StudyCalendar.taskStart(task) ?: return@filter false
                val taskTo = StudyCalendar.taskEnd(task) ?: return@filter false
                !taskTo.isBefore(from) && !taskFrom.isAfter(to)
            }
        }
    }

    private suspend fun fetchAllPages(start: String?, end: String?, projectId: String? = null): List<Task> {
        val collected = ArrayList<Task>()
        var page = 0
        while (true) {
            val payload = api.list(
                page = page,
                size = RANGE_PAGE_SIZE,
                start = start,
                end = end,
                projectId = projectId,
            ).unwrap()
            val items = payload.items.orEmpty().map { Mappers.task(it) }
            collected += items
            val total = payload.total ?: collected.size
            if (items.isEmpty() || collected.size >= total || page >= MAX_RANGE_PAGES) break
            page += 1
        }
        return collected
    }

    suspend fun getTasksForProject(projectId: String): List<Task> {
        val today = LocalDate.now()
        val tasks = fetchAllPages(
            start = LocalDate.of(today.year - 2, 1, 1).toString(),
            end = LocalDate.of(today.year + 2, 12, 31).toString(),
            projectId = projectId,
        )
        return tasks.filter { it.status != TaskStatus.DELETED }
    }

    /**
     * Acervo inteiro (Kanban e modo "Todas" da tela de Tarefas), sem recorte de período. A janela
     * larga evita o padrão `[hoje, +7 dias]` do back e, se o filtro de período falhar, cai para a
     * listagem sem params.
     */
    suspend fun getAll(): List<Task> {
        val today = LocalDate.now()
        val tasks = try {
            fetchAllPages(
                start = LocalDate.of(today.year - 2, 1, 1).toString(),
                end = LocalDate.of(today.year + 2, 12, 31).toString(),
            )
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            fetchAllPages(start = null, end = null)
        }
        return tasks.filter { it.status != TaskStatus.DELETED }
    }

    suspend fun create(input: TaskInput): Task {
        val payload = api.create(
            CreateTaskRequest(
                title = input.title,
                details = input.details,
                startDate = input.startDate,
                endDate = input.endDate,
                type = input.type.name,
                projectId = input.projectId,
                stageId = input.stageId,
                recurrenceDays = input.recurrenceDays,
                recurrenceDayOfMonth = input.recurrenceDayOfMonth,
                weeklyGoal = input.weeklyGoal,
            ),
        ).unwrap()
        return Mappers.task(payload)
    }

    suspend fun update(id: String, update: TaskUpdate): Task {
        // `null` em projectId/stageId é omitido pelo Json (explicitNulls = false); o JsonNull
        // explícito é o que desvincula a tarefa do projeto, igual ao web.
        val projectId: JsonElement? = when {
            update.clearProjectLink -> JsonNull
            update.projectId != null -> JsonPrimitive(update.projectId)
            else -> null
        }
        val stageId: JsonElement? = when {
            update.clearProjectLink -> JsonNull
            update.projectId != null -> update.stageId?.let(::JsonPrimitive) ?: JsonNull
            else -> null
        }
        val payload = api.update(
            id,
            UpdateTaskRequest(
                title = update.title,
                details = update.details,
                type = update.type?.name,
                startDate = update.startDate,
                endDate = update.endDate,
                status = update.status?.name,
                completionDate = update.completionDate,
                projectId = projectId,
                stageId = stageId,
                recurrenceDays = update.recurrenceDays,
                recurrenceDayOfMonth = update.recurrenceDayOfMonth,
                weeklyGoal = update.weeklyGoal,
            ),
        ).unwrap()
        return Mappers.task(payload)
    }

    suspend fun delete(id: String) {
        api.delete(id)
    }

    private companion object {
        const val RANGE_PAGE_SIZE = 100
        const val MAX_RANGE_PAGES = 50
    }
}
