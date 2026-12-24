package com.studyflow.app.feature.credits

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import com.studyflow.app.core.network.PlanLimitExceededException

data class PlanLimitPrompt(
    val feature: String?,
    val limit: Int,
    val current: Int?,
    val message: String?,
)

/**
 * Estado global do diálogo de limite do plano gratuito. Como o 402 pode surgir de qualquer
 * ação (revisão ABNT, simulado), as telas chamam [handle] no catch específico e o shell
 * exibe o [PlanLimitDialog] com atalho para comprar crédito no site.
 */
object PlanLimitCenter {
    private val _prompt = MutableStateFlow<PlanLimitPrompt?>(null)
    val prompt: StateFlow<PlanLimitPrompt?> = _prompt.asStateFlow()

    fun show(error: PlanLimitExceededException) {
        _prompt.value = PlanLimitPrompt(
            feature = error.feature,
            limit = error.limit,
            current = error.current,
            message = error.message,
        )
    }

    fun show(feature: String?, limit: Int, current: Int?, message: String?) {
        _prompt.value = PlanLimitPrompt(feature, limit, current, message)
    }

    /** Retorna `true` quando a exceção era 402 de limite (já exibida); `false` para outros erros. */
    fun handle(error: Throwable): Boolean {
        val planLimit = error as? PlanLimitExceededException ?: return false
        show(planLimit)
        return true
    }

    fun dismiss() {
        _prompt.value = null
    }
}
