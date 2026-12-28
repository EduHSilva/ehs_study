package com.studyflow.app.feature.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.ui.components.CardTitle
import com.studyflow.app.core.ui.components.CheckSquare
import com.studyflow.app.core.ui.components.ContentCard
import com.studyflow.app.core.ui.components.EmptyNote
import com.studyflow.app.core.ui.components.ErrorBanner
import com.studyflow.app.core.ui.components.LinkButton
import com.studyflow.app.core.ui.components.LoadingScreen
import com.studyflow.app.core.ui.components.ProgressRing
import com.studyflow.app.core.ui.components.RefreshableLazyColumn
import com.studyflow.app.core.ui.components.Tag
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.data.model.Task
import com.studyflow.app.data.model.TaskStatus
import com.studyflow.app.data.model.TaskType
import com.studyflow.app.domain.ApiDates
import com.studyflow.app.domain.tasks.StudyCalendar
import com.studyflow.app.domain.tasks.TaskFormat
import com.studyflow.app.feature.pomodoro.TimerMode
import com.studyflow.app.navigation.Routes
import com.studyflow.app.ui.LocalContainer
import com.studyflow.app.ui.appViewModel

@Composable
fun DashboardScreen(onNavigate: (String) -> Unit, onOpenNote: (String) -> Unit) {
    val vm: DashboardViewModel = appViewModel {
        DashboardViewModel(it.dashboardRepository, it.focusRepository, it.tasksRepository)
    }
    val state by vm.state.collectAsStateWithLifecycle()
    val session by LocalContainer.current.sessionManager.session.collectAsStateWithLifecycle()
    val timerState by LocalContainer.current.pomodoroTimer.state.collectAsStateWithLifecycle()
    val s = LocalStrings.current

    val firstName = session?.user?.name?.trim()?.split(Regex("\\s+"))?.firstOrNull()
        ?.takeIf { it.isNotBlank() } ?: s["studentFallback"]

    if (state.loading && state.data == null) {
        LoadingScreen(s["dashboardLoading"])
        return
    }

    val data = state.data
    if (data == null) {
        Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            ErrorBanner(
                message = s[state.errorKey ?: "dashboardError"],
                onRetry = vm::load,
                retryLabel = s["retry"],
            )
        }
        return
    }

    val todayTasks = state.todayTasks
    val todayKey = java.time.LocalDate.now().toString()

    RefreshableLazyColumn(
        isRefreshing = state.refreshing,
        onRefresh = { vm.load(silent = true) },
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(
            start = 20.dp,
            end = 20.dp,
            top = 8.dp,
            bottom = 28.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    s.format("greeting", "name" to firstName),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                )
                Text(
                    s["dashboardWelcome"],
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (state.errorKey != null) {
            item {
                ErrorBanner(
                    message = s[state.errorKey!!],
                    onRetry = vm::load,
                    retryLabel = s["retry"],
                )
            }
        }

        item {
            ContentCard {
                CardTitle(s["weeklyProgressTitle"])
                Spacer(Modifier.height(18.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                    ProgressRing(progress = state.progress, size = 104.dp)
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            buildString {
                                append(s["weeklyProgressBefore"])
                                append(' ')
                                append(data.weeklyProgress.completed)
                                append(' ')
                                append(s["of"])
                                append(' ')
                                append(data.weeklyProgress.total)
                                append(' ')
                                append(s["weeklyProgressAfter"])
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            s["weeklyProgressCheer"],
                            style = MaterialTheme.typography.labelMedium,
                            color = StudyFlowTheme.colors.success,
                        )
                    }
                }
            }
        }

        item {
            ContentCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(s["focusTitle"], style = MaterialTheme.typography.titleMedium)
                    if (timerState.isActive) {
                        Tag(
                            text = s["timerActiveTag"],
                            color = MaterialTheme.colorScheme.primary,
                            background = StudyFlowTheme.colors.primarySoft,
                        )
                    } else {
                        Tag(
                            text = s["focusTag"],
                            color = MaterialTheme.colorScheme.primary,
                            background = StudyFlowTheme.colors.primarySoft,
                        )
                    }
                }
                Spacer(Modifier.height(14.dp))
                if (timerState.isActive) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Text(
                            text = timerState.timeLeft,
                            style = MaterialTheme.typography.headlineLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                s[when (timerState.mode) {
                                    TimerMode.FOCUS -> "focusModeShort"
                                    TimerMode.BREAK -> "breakModeShort"
                                    TimerMode.LONG_BREAK -> "longBreakModeShort"
                                }],
                                style = MaterialTheme.typography.titleSmall,
                            )
                            Text(
                                when {
                                    timerState.completed -> s[when (timerState.mode) {
                                        TimerMode.FOCUS -> "focusComplete"
                                        TimerMode.BREAK -> "breakComplete"
                                        TimerMode.LONG_BREAK -> "longBreakComplete"
                                    }]
                                    timerState.running -> s["timerRunning"]
                                    else -> s["timerPaused"]
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = StudyFlowTheme.colors.subtle,
                            )
                        }
                    }
                    if (timerState.started && timerState.mode == TimerMode.FOCUS) {
                        Spacer(Modifier.height(6.dp))
                        Text(
                            s["registerFocusHint"],
                            style = MaterialTheme.typography.bodySmall,
                            color = StudyFlowTheme.colors.success,
                        )
                    }
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Text(
                            text = ApiDates.formatTime(state.focus?.completedAt, s.locale) ?: "—",
                            style = MaterialTheme.typography.headlineLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Column {
                            state.focus?.let {
                                Text(it.title, style = MaterialTheme.typography.titleSmall)
                                Text(
                                    s.format("focusMinutes", "minutes" to it.minutes),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = StudyFlowTheme.colors.subtle,
                                )
                            }
                        }
                    }
                    if (state.focus == null) {
                        Spacer(Modifier.height(10.dp))
                        EmptyNote(s["noFocusToday"])
                    }
                }
                Spacer(Modifier.height(6.dp))
                LinkButton(text = s["goToTimer"], onClick = { onNavigate(Routes.POMODORO) })
            }
        }

        item {
            ContentCard {
                CardTitle(
                    title = s["todayTasks"],
                    action = {
                        LinkButton(text = s["seeAll"], onClick = { onNavigate(Routes.TASKS) })
                    },
                )
                if (todayTasks.isEmpty()) {
                    Spacer(Modifier.height(12.dp))
                    EmptyNote(s["noTasks"])
                } else {
                    Spacer(Modifier.height(8.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        todayTasks.forEach { task ->
                            DashboardTaskRow(
                                task = task,
                                today = todayKey,
                                saving = state.savingTaskId == task.id,
                                onClick = { vm.toggleTask(task.id) },
                            )
                        }
                    }
                }
            }
        }

        item {
            ContentCard {
                Text(s["recentNotes"], style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                if (data.notes.isEmpty()) {
                    EmptyNote(s["noNotesInFolder"])
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 220.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        data.notes.forEach { note ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(MaterialTheme.colorScheme.background, RoundedCornerShape(12.dp))
                                    .clickable { onOpenNote(note.id) }
                                    .padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Text(
                                    note.title.ifBlank { s["untitledNote"] },
                                    style = MaterialTheme.typography.titleSmall,
                                    modifier = Modifier.weight(1f),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Icon(
                                    Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                    contentDescription = null,
                                    tint = StudyFlowTheme.colors.subtle,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DashboardTaskRow(task: Task, today: String, saving: Boolean, onClick: () -> Unit) {
    val s = LocalStrings.current
    val done = StudyCalendar.isTaskDone(task, today)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.background, RoundedCornerShape(12.dp))
            .clickable(enabled = !saving, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        CheckSquare(checked = done)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                task.title,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
                textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None,
                color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                "${s["endDateLabel"]} ${TaskFormat.formatEndDate(task.endDate, s.locale)}",
                style = MaterialTheme.typography.bodySmall,
                color = StudyFlowTheme.colors.subtle,
            )
        }
        if (task.type != TaskType.UNIQUE) {
            Tag(
                text = s[when (task.type) {
                    TaskType.DAILY -> "taskTypeDaily"
                    TaskType.WEEKLY -> "taskTypeWeekly"
                    TaskType.MONTHLY -> "taskTypeMonthly"
                    TaskType.WEEKLY_GOAL -> "taskTypeWeeklyGoal"
                    TaskType.UNIQUE -> "taskTypeUnique"
                }],
                color = MaterialTheme.colorScheme.primary,
                background = StudyFlowTheme.colors.primarySoft,
            )
        }
        if (task.status == TaskStatus.DELAYED) {
            Tag(text = s["taskDelayed"])
        }
    }
}
