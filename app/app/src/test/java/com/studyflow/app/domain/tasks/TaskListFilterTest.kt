package com.studyflow.app.domain.tasks

import com.studyflow.app.data.model.Task
import com.studyflow.app.data.model.TaskStatus
import com.studyflow.app.data.model.TaskType
import org.junit.Assert.assertEquals
import org.junit.Test

class TaskListFilterTest {

    private fun task(
        id: String,
        title: String,
        type: TaskType = TaskType.UNIQUE,
        status: TaskStatus = TaskStatus.PENDING,
        projectId: String? = null,
    ) = Task(
        id = id,
        title = title,
        createdDate = null,
        startDate = null,
        endDate = null,
        type = type,
        status = status,
        projectId = projectId,
        dailyStatistics = null,
        dailyCompletions = emptyList(),
    )

    private val tasks = listOf(
        task("1", "Revisar capítulo 2", TaskType.MONTHLY, projectId = "p1"),
        task("2", "Ler artigo", TaskType.UNIQUE, projectId = "p1"),
        task("3", "Entregar resumo", TaskType.DAILY, projectId = "p2"),
        task("4", "Tarefa apagada", TaskType.UNIQUE, status = TaskStatus.DELETED, projectId = "p1"),
    )

    @Test
    fun `hides deleted tasks`() {
        val result = TaskListFilter.filter(tasks)
        assertEquals(listOf("1", "2", "3"), result.map { it.id })
    }

    @Test
    fun `filters by project`() {
        val result = TaskListFilter.filter(tasks, projectId = "p1")
        assertEquals(listOf("1", "2"), result.map { it.id })
    }

    @Test
    fun `filters recurring tasks`() {
        val result = TaskListFilter.filter(tasks, typeFilter = TaskTypeFilter.RECURRING)
        assertEquals(listOf("1", "3"), result.map { it.id })
    }

    @Test
    fun `filters unique tasks`() {
        val result = TaskListFilter.filter(tasks, typeFilter = TaskTypeFilter.UNIQUE)
        assertEquals(listOf("2"), result.map { it.id })
    }

    @Test
    fun `search is case and accent insensitive with trim`() {
        assertEquals(listOf("1"), TaskListFilter.filter(tasks, query = "  CAPITULO ").map { it.id })
        assertEquals(listOf("2"), TaskListFilter.filter(tasks, query = "ARTIGO").map { it.id })
    }

    @Test
    fun `combines project type and search with and logic`() {
        assertEquals(
            listOf("1"),
            TaskListFilter.filter(tasks, projectId = "p1", typeFilter = TaskTypeFilter.RECURRING, query = "cap").map { it.id },
        )
        assertEquals(
            emptyList<String>(),
            TaskListFilter.filter(tasks, projectId = "p1", typeFilter = TaskTypeFilter.UNIQUE, query = "cap").map { it.id },
        )
    }
}
