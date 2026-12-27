package com.studyflow.app.feature.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.studyflow.app.core.network.ApiException
import com.studyflow.app.core.network.EmailConfirmationRequiredException
import com.studyflow.app.core.settings.AppSettings
import com.studyflow.app.data.repository.AuthRepository
import com.studyflow.app.domain.auth.AuthValidation
import com.studyflow.app.domain.auth.Cpf
import com.studyflow.app.domain.auth.GoogleIdToken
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
    /** Status HTTP do último erro de cadastro (409 = CPF já cadastrado). */
    val registerErrorStatus: Int? = null,
    val registerSuccess: Boolean = false,
    val registerGoogleLinked: Boolean = false,
    /** E-mail/nome decodificados do token Google para pré-preencher o cadastro. */
    val registerGoogleEmail: String? = null,
    val registerGoogleName: String? = null,
    /** 409 GOOGLE_LINK_REQUIRED: e-mail Google exibido no diálogo (não nulo = aberto). */
    val googleLinkRequiredEmail: String? = null,
    val googleLinkPending: Boolean = false,
    val googleLinkErrorKey: String? = null,
    val googleLinkErrorMessage: String? = null,
)

class AuthViewModel(
    private val authRepository: AuthRepository,
    private val settings: AppSettings,
) : ViewModel() {

    private val _state = MutableStateFlow(AuthUiState())
    val state: StateFlow<AuthUiState> = _state.asStateFlow()

    private var registerGoogleToken: String? = null
    private var googleLinkToken: String? = null

    fun login(identifier: String, password: String) {
        val validation = AuthValidation.loginError(identifier, password)
        if (validation != null) {
            _state.update { it.copy(errorKey = validation.messageKey, errorMessage = null) }
            return
        }
        if (_state.value.pending) return
        viewModelScope.launch {
            _state.update { it.copy(pending = true, errorKey = null, errorMessage = null, noticeKey = null) }
            try {
                authRepository.login(identifier, password)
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
                if (e.status == 409 && e.code == GOOGLE_LINK_REQUIRED) {
                    // Conta com o e-mail Google já existe sem vínculo: pede a senha para vincular e entrar.
                    val email = GoogleIdToken.decode(idToken).email.orEmpty()
                    googleLinkToken = idToken
                    _state.update {
                        it.copy(
                            googleLinkRequiredEmail = email,
                            googleLinkErrorKey = null,
                            googleLinkErrorMessage = null,
                        )
                    }
                } else {
                    _state.update {
                        if (e.status == 401) {
                            it.copy(
                                errorKey = "googleLoginUnlinked",
                                errorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                            )
                        } else {
                            it.copy(
                                errorKey = "googleLoginFailed",
                                errorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                            )
                        }
                    }
                }
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "googleLoginFailed") }
            } finally {
                _state.update { it.copy(pending = false) }
            }
        }
    }

    /** Confirma a senha no diálogo de vínculo (`tokenGmail` + senha, sem `email`). */
    fun confirmGoogleLink(password: String) {
        val token = googleLinkToken ?: return
        if (_state.value.googleLinkPending) return
        val validation = AuthValidation.passwordError(password)
        if (validation != null) {
            _state.update {
                it.copy(googleLinkErrorKey = validation.messageKey, googleLinkErrorMessage = null)
            }
            return
        }
        viewModelScope.launch {
            _state.update {
                it.copy(
                    googleLinkPending = true,
                    googleLinkErrorKey = null,
                    googleLinkErrorMessage = null,
                    errorKey = null,
                    errorMessage = null,
                    noticeKey = null,
                )
            }
            try {
                authRepository.loginWithGoogleAndPassword(token, password)
                googleLinkToken = null
                _state.update {
                    it.copy(
                        googleLinkRequiredEmail = null,
                        googleLinkErrorKey = null,
                        googleLinkErrorMessage = null,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: EmailConfirmationRequiredException) {
                googleLinkToken = null
                _state.update {
                    it.copy(
                        googleLinkRequiredEmail = null,
                        googleLinkErrorKey = null,
                        googleLinkErrorMessage = null,
                        noticeKey = "accessEmailSent",
                    )
                }
            } catch (e: ApiException) {
                val message = e.message.takeIf { msg -> msg.isNotBlank() }
                _state.update {
                    if (e.status == 400 || e.status == 409) {
                        it.copy(
                            googleLinkErrorKey = if (message == null) "googleLoginFailed" else null,
                            googleLinkErrorMessage = message,
                        )
                    } else {
                        it.copy(
                            googleLinkErrorKey = "googleLoginFailed",
                            googleLinkErrorMessage = message,
                        )
                    }
                }
            } catch (_: Exception) {
                _state.update {
                    it.copy(googleLinkErrorKey = "googleLoginFailed", googleLinkErrorMessage = null)
                }
            } finally {
                _state.update { it.copy(googleLinkPending = false) }
            }
        }
    }

    fun clearGoogleLinkError() {
        _state.update { it.copy(googleLinkErrorKey = null, googleLinkErrorMessage = null) }
    }

    fun dismissGoogleLinkPrompt() {
        if (_state.value.googleLinkPending) return
        googleLinkToken = null
        _state.update {
            it.copy(
                googleLinkRequiredEmail = null,
                googleLinkErrorKey = null,
                googleLinkErrorMessage = null,
            )
        }
    }

    fun register(email: String, username: String, password: String, cpf: String) {
        val validation = AuthValidation.registerError(email, username, password, cpf)
        if (validation != null) {
            _state.update {
                it.copy(
                    registerErrorKey = validation.messageKey,
                    registerErrorMessage = null,
                    registerErrorStatus = null,
                )
            }
            return
        }
        if (_state.value.registerPending) return
        viewModelScope.launch {
            _state.update {
                it.copy(
                    registerPending = true,
                    registerErrorKey = null,
                    registerErrorMessage = null,
                    registerErrorStatus = null,
                    registerSuccess = false,
                )
            }
            try {
                authRepository.register(email, username, password, Cpf.digits(cpf), registerGoogleToken)
                registerGoogleToken = null
                _state.update {
                    it.copy(
                        registerSuccess = true,
                        registerGoogleLinked = false,
                        registerGoogleEmail = null,
                        registerGoogleName = null,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                _state.update {
                    it.copy(
                        registerErrorKey = "registerFailed",
                        registerErrorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                        registerErrorStatus = e.status,
                    )
                }
            } catch (_: Exception) {
                _state.update {
                    it.copy(
                        registerErrorKey = "registerFailed",
                        registerErrorStatus = null,
                    )
                }
            } finally {
                _state.update { it.copy(registerPending = false) }
            }
        }
    }

    fun setRegisterGoogleToken(token: String) {
        val profile = GoogleIdToken.decode(token)
        registerGoogleToken = token
        _state.update {
            it.copy(
                registerGoogleLinked = true,
                registerGoogleEmail = profile.email,
                registerGoogleName = profile.name,
                registerErrorKey = null,
                registerErrorMessage = null,
                registerErrorStatus = null,
            )
        }
    }

    fun clearRegisterGoogleToken() {
        registerGoogleToken = null
        _state.update {
            it.copy(
                registerGoogleLinked = false,
                registerGoogleEmail = null,
                registerGoogleName = null,
            )
        }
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
                registerErrorStatus = null,
            )
        }
    }

    fun reportGoogleFailure() {
        _state.update { it.copy(errorKey = "googleLoginFailed", errorMessage = null) }
    }

    private companion object {
        const val GOOGLE_LINK_REQUIRED = "GOOGLE_LINK_REQUIRED"
    }
}

class SessionViewModel(private val authRepository: AuthRepository) : ViewModel() {
    val session = authRepository.session

    init {
        viewModelScope.launch { authRepository.initAuth() }
    }

    fun logout() = authRepository.logout()
}
