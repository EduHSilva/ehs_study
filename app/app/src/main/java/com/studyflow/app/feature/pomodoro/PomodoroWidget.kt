package com.studyflow.app.feature.pomodoro

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.studyflow.app.core.i18n.LocalStrings
import com.studyflow.app.core.settings.AppSettings
import com.studyflow.app.core.ui.theme.StudyFlowTheme
import com.studyflow.app.data.repository.FocusRepository
import com.studyflow.app.ui.appViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Finaliza a sessão pelo widget flutuante, sem depender da tela do Pomodoro. */
class PomodoroWidgetViewModel(
    private val timer: PomodoroTimer,
    private val focusRepository: FocusRepository,
    private val settings: AppSettings,
) : ViewModel() {

    val timerState: StateFlow<PomodoroTimerState> = timer.state

    private val _saving = MutableStateFlow(false)
    val saving: StateFlow<Boolean> = _saving.asStateFlow()

    fun toggle() = timer.toggle()

    fun dismiss() = timer.reset()

    fun finish() {
        val current = timer.state.value
        if (!current.started || current.mode != TimerMode.FOCUS || _saving.value) return
        _saving.value = true
        viewModelScope.launch {
            try {
                focusRepository.createSession(settings.strings()["focusSessionTitle"], current.elapsedMinutes)
                timer.advanceAfterFocus()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                // Widget silencioso: a tela do Pomodoro exibe o erro completo.
            } finally {
                _saving.value = false
            }
        }
    }
}

/** Equivalente ao `PomodoroWidget.vue`: flutua nas telas que não são o Pomodoro. */
@Composable
fun PomodoroWidget(onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val vm: PomodoroWidgetViewModel = appViewModel {
        PomodoroWidgetViewModel(it.pomodoroTimer, it.focusRepository, it.settings)
    }
    val timer by vm.timerState.collectAsStateWithLifecycle()
    val saving by vm.saving.collectAsStateWithLifecycle()
    val s = LocalStrings.current

    if (!timer.isActive) return

    val colors = StudyFlowTheme.colors
    val borderColor = when {
        timer.completed -> colors.success
        timer.mode != TimerMode.FOCUS -> MaterialTheme.colorScheme.primary
        else -> colors.border
    }
    val modeLabel = s[when (timer.mode) {
        TimerMode.FOCUS -> "focusModeShort"
        TimerMode.BREAK -> "breakModeShort"
        TimerMode.LONG_BREAK -> "longBreakModeShort"
    }]
    val stateLabel = when {
        timer.completed -> s[when (timer.mode) {
            TimerMode.FOCUS -> "focusComplete"
            TimerMode.BREAK -> "breakComplete"
            TimerMode.LONG_BREAK -> "longBreakComplete"
        }]
        timer.running -> s["timerRunning"]
        else -> s["timerPaused"]
    }
    val canFinish = timer.mode == TimerMode.FOCUS && timer.started

    val progress = if (timer.durationSeconds > 0) {
        timer.remainingSeconds.toFloat() / timer.durationSeconds
    } else {
        0f
    }
    val accent = if (timer.completed) colors.success else MaterialTheme.colorScheme.primary

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, borderColor),
        shadowElevation = 8.dp,
    ) {
        Row(
            modifier = Modifier.padding(start = 12.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Box(Modifier.size(38.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    progress = { progress.coerceIn(0f, 1f) },
                    modifier = Modifier.size(38.dp),
                    strokeWidth = 3.dp,
                    color = accent,
                    trackColor = colors.border,
                )
                Icon(
                    Icons.Filled.Timer,
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(16.dp),
                )
            }
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clickable(onClick = onOpen)
                    .padding(start = 6.dp, top = 2.dp, bottom = 2.dp),
                verticalArrangement = Arrangement.spacedBy(1.dp),
            ) {
                Text(
                    modeLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = StudyFlowTheme.colors.subtle,
                )
                Text(
                    timer.timeLeft,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                )
                Text(
                    stateLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (timer.completed) colors.success else colors.subtle,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (!timer.completed) {
                IconButton(onClick = vm::toggle) {
                    Icon(
                        imageVector = if (timer.running) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                        contentDescription = if (timer.running) s["pause"] else s["start"],
                        tint = accent,
                    )
                }
            }
            if (canFinish) {
                TextButton(onClick = vm::finish, enabled = !saving) {
                    Text(
                        if (saving) s["saving"] else s["finishSession"],
                        style = MaterialTheme.typography.labelMedium,
                        maxLines = 1,
                    )
                }
            }
            IconButton(onClick = vm::dismiss) {
                Icon(
                    Icons.Filled.Close,
                    contentDescription = s["dismissTimer"],
                    tint = StudyFlowTheme.colors.subtle,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}
