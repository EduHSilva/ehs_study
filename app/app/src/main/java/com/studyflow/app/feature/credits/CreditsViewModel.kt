package com.studyflow.app.feature.credits

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.studyflow.app.core.network.PlanLimitExceededException
import com.studyflow.app.data.model.CreditsFeatureUsage
import com.studyflow.app.data.model.CreditsStatus
import com.studyflow.app.data.repository.CreditsRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CreditsUiState(
    val status: CreditsStatus? = null,
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val errorKey: String? = null,
) {
    val admin: Boolean get() = status?.admin == true
    val creditsBalance: Int get() = status?.creditsBalance ?: 0
    val creditPriceCents: Int get() = status?.creditPriceCents ?: DEFAULT_PRICE_CENTS
    val abntReview: CreditsFeatureUsage
        get() = status?.features?.abntReview ?: CreditsFeatureUsage(0, DEFAULT_FREE_LIMIT)
    val simulation: CreditsFeatureUsage
        get() = status?.features?.simulation ?: CreditsFeatureUsage(0, DEFAULT_FREE_LIMIT)

    private companion object {
        const val DEFAULT_FREE_LIMIT = 1
        const val DEFAULT_PRICE_CENTS = 500
    }
}

class CreditsViewModel(
    private val repository: CreditsRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(CreditsUiState())
    val state: StateFlow<CreditsUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load(silent: Boolean = false) {
        viewModelScope.launch {
            if (silent) {
                _state.update { it.copy(refreshing = true, errorKey = null) }
            } else {
                _state.update { it.copy(loading = true, errorKey = null) }
            }
            try {
                val status = repository.getStatus()
                _state.update {
                    it.copy(
                        status = status,
                        loading = false,
                        refreshing = false,
                        errorKey = null,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        errorKey = "creditsLoadFailed",
                    )
                }
            }
        }
    }

    fun refresh() = load(silent = true)

    /**
     * Trata o erro de uma ação (ex.: gerar simulado/analisar ABNT): no 402 abre o diálogo de
     * limite e revalida o saldo; nos demais casos devolve `false` para a tela seguir com o erro.
     */
    fun handleActionError(error: Throwable): Boolean {
        if (error !is PlanLimitExceededException) return false
        PlanLimitCenter.show(error)
        load(silent = true)
        return true
    }
}
