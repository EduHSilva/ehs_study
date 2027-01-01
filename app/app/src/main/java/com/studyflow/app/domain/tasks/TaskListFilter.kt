package com.studyflow.app.domain.tasks

import com.studyflow.app.data.model.Task
import com.studyflow.app.data.model.TaskStatus
import com.studyflow.app.data.model.TaskType
import java.text.Normalizer
import java.util.Locale

enum class TaskTypeFilter { ALL, RECURRING, UNIQUE }

/**
 * Filtro do modo "Todas" da tela de tarefas: projeto + tipo + busca (lógica AND), sempre
 * escondendo tarefas `DELETED`. Puro para testar na JVM.
 */
object TaskListFilter {
    fun filter(
        tasks: List<Task>,
        projectId: String? = null,
        typeFilter: TaskTypeFilter = TaskTypeFilter.ALL,
        query: String = "",
    ): List<Task> {
        val needle = normalize(query)
        return tasks.filter { task ->
            if (task.status == TaskStatus.DELETED) return@filter false
            if (projectId != null && task.projectId != projectId) return@filter false
            val recurring = task.type != TaskType.UNIQUE
            if (typeFilter == TaskTypeFilter.RECURRING && !recurring) return@filter false
            if (typeFilter == TaskTypeFilter.UNIQUE && recurring) return@filter false
            // Busca sem distinguir maiúsculas/acentos: "capitulo" acha "Capítulo".
            needle.isEmpty() || normalize(task.title).contains(needle)
        }
    }

    private fun normalize(value: String): String {
        val decomposed = Normalizer.normalize(value.trim().lowercase(Locale.ROOT), Normalizer.Form.NFD)
        return decomposed.replace(Regex("\\p{M}+"), "")
    }
}
