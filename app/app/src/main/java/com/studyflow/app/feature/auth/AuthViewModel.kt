package com.studyflow.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.studyflow.app.core.network.ApiException
import com.studyflow.app.core.network.EmailConfirmationRequiredException
import com.studyflow.app.core.settings.AppSettings
import com.studyflow.app.data.repository.AuthRepository
import com.studyflow.app.domain.auth.AuthValidation
import com.studyflow.app.domain.auth.Cpf
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val pending: Boolean = false,
    val errorKey: String? = null,
    val errorMessage: String? = null,
    /** 202 do login: conta sem acesso ao app, instruções enviadas por e-mail. */
    val noticeKey: String? = null,
    val registerPending: Boolean = false,
    val registerErrorKey: String? = null,
    val registerErrorMessage: String? = null,
    val registerSuccess: Boolean = false,
    val registerGoogleLinked: Boolean = false,
)

class AuthViewModel(
    private val authRepository: AuthRepository,
    private val settings: AppSettings,
) : ViewModel() {

    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    private var registerGoogleToken: String? = null

    fun login(email: String, password: String) {
        val validation = AuthValidation.loginError(email, password)
        if (validation != null) {
            _state.update { it.copy(errorKey = validation.messageKey, errorMessage = null) }
            return
        }
        if (_state.value.pending) return
        viewModelScope.launch {
            _state.update { it.copy(pending = true, errorKey = null, errorMessage = null, noticeKey = null) }
            try {
                authRepository.login(email, password)
            } catch (e: CancellationException) {
                throw e
            } catch (_: EmailConfirmationRequiredException) {
                _state.update { it.copy(noticeKey = "accessEmailSent") }
            } catch (e: ApiException) {
                _state.update {
                    it.copy(errorKey = "loginFailed", errorMessage = e.message.takeIf { msg -> msg.isNotBlank() })
                }
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "loginFailed") }
            } finally {
                _state.update { it.copy(pending = false) }
            }
        }
    }

    fun loginWithGoogle(idToken: String) {
        if (_state.value.pending) return
        viewModelScope.launch {
            _state.update { it.copy(pending = true, errorKey = null, errorMessage = null, noticeKey = null) }
            try {
                authRepository.loginWithGoogle(idToken)
            } catch (e: CancellationException) {
                throw e
            } catch (_: EmailConfirmationRequiredException) {
                _state.update { it.copy(noticeKey = "accessEmailSent") }
            } catch (e: ApiException) {
                _state.update {
                    if (e.status == 401) {
                        it.copy(
                            errorKey = "googleLoginUnlinked",
                            errorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                        )
                    } else {
                        it.copy(errorKey = "googleLoginFailed")
                    }
                }
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "googleLoginFailed") }
            } finally {
                _state.update { it.copy(pending = false) }
            }
        }
    }

    fun register(email: String, username: String, password: String, cpf: String) {
        val validation = AuthValidation.registerError(email, username, password, cpf)
        if (validation != null) {
            _state.update { it.copy(registerErrorKey = validation.messageKey, registerErrorMessage = null) }
            return
        }
        if (_state.value.registerPending) return
        viewModelScope.launch {
            _state.update {
                it.copy(
                    registerPending = true,
                    registerErrorKey = null,
                    registerErrorMessage = null,
                    registerSuccess = false,
                )
            }
            try {
                authRepository.register(email, username, password, Cpf.digits(cpf), registerGoogleToken)
                registerGoogleToken = null
                _state.update { it.copy(registerSuccess = true, registerGoogleLinked = false) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                _state.update {
                    it.copy(
                        registerErrorKey = "registerFailed",
                        registerErrorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                    )
                }
            } catch (_: Exception) {
                _state.update { it.copy(registerErrorKey = "registerFailed") }
            } finally {
                _state.update { it.copy(registerPending = false) }
            }
        }
    }

    fun setRegisterGoogleToken(token: String) {
        registerGoogleToken = token
        _state.update {
            it.copy(registerGoogleLinked = true, registerErrorKey = null, registerErrorMessage = null)
        }
    }

    fun clearRegisterGoogleToken() {
        registerGoogleToken = null
        _state.update { it.copy(registerGoogleLinked = false) }
    }

    fun reportRegisterGoogleFailure() {
        _state.update {
            it.copy(registerErrorKey = "registerGoogleFailed", registerErrorMessage = null)
        }
    }

    fun resetRegisterSuccess() {
        _state.update { it.copy(registerSuccess = false) }
    }

    fun clearError() {
        _state.update {
            it.copy(
                errorKey = null,
                errorMessage = null,
                noticeKey = null,
                registerErrorKey = null,
                registerErrorMessage = null,
            )
        }
    }

    fun reportGoogleFailure() {
        _state.update { it.copy(errorKey = "googleLoginFailed", errorMessage = null) }
    }
}

class SessionViewModel(private val authRepository: AuthRepository) : ViewModel() {
    val session = authRepository.session

    init {
        viewModelScope.launch { authRepository.initAuth() }
    }

    fun logout() = authRepository.logout()
}
