package com.studyflow.app.navigation

object Routes {
    const val DASHBOARD = "dashboard"
    const val TASKS = "tasks"
    const val NOTES = "notes"
    const val POMODORO = "pomodoro"
    const val MORE = "more"

    const val PROJECTS = "projects"
    const val KANBAN = "kanban"
    const val FLASHCARDS = "flashcards"
    const val PROFILE = "profile"
    const val PROJECT_DETAIL = "project/{projectId}"

    fun projectDetail(id: String): String = "project/$id"
}
