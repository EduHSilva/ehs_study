package com.studyflow.app.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.studyflow.app.core.network.ApiException
import com.studyflow.app.data.repository.AuthRepository
import com.studyflow.app.domain.auth.AuthValidation
import com.studyflow.app.domain.auth.GoogleIdToken
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ProfileUiState(
    val pending: Boolean = false,
    val errorKey: String? = null,
    val saved: Boolean = false,
    val googlePending: Boolean = false,
    val googleErrorKey: String? = null,
    val googleErrorMessage: String? = null,
    /** E-mails usados no aviso `googleLinkEmailMismatch` (conta vs. Google). */
    val googleErrorAccount: String? = null,
    val googleErrorGoogle: String? = null,
    val googleSuccessKey: String? = null,
    val googleSuccessMessage: String? = null,
)

class ProfileViewModel(
    private val authRepository: AuthRepository,
) : ViewModel() {

    val session = authRepository.session

    private val _state = MutableStateFlow(ProfileUiState())
    val state: StateFlow<ProfileUiState> = _state.asStateFlow()

    fun updateName(name: String) {
        val validation = AuthValidation.usernameError(name)
        if (validation != null) {
            _state.update { it.copy(errorKey = validation.messageKey, saved = false) }
            return
        }
        if (_state.value.pending) return
        viewModelScope.launch {
            _state.update { it.copy(pending = true, errorKey = null, saved = false) }
            try {
                authRepository.updateUserName(name)
                _state.update { it.copy(saved = true) }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _state.update { it.copy(errorKey = "profileSaveFailed") }
            } finally {
                _state.update { it.copy(pending = false) }
            }
        }
    }

    fun linkGoogle(idToken: String) {
        if (_state.value.googlePending) return
        viewModelScope.launch {
            _state.update {
                it.copy(
                    googlePending = true,
                    googleErrorKey = null,
                    googleErrorMessage = null,
                    googleErrorAccount = null,
                    googleErrorGoogle = null,
                    googleSuccessKey = null,
                    googleSuccessMessage = null,
                )
            }
            try {
                // Compara no cliente antes da API: evita o erro 400 e deixa claro qual conta
                // Google foi selecionada. A API continua validando no servidor.
                val accountEmail = session.value?.user?.email
                val googleEmail = GoogleIdToken.decode(idToken).email
                if (!accountEmail.isNullOrBlank() && !googleEmail.isNullOrBlank() &&
                    !GoogleIdToken.emailsMatch(accountEmail, googleEmail)
                ) {
                    _state.update {
                        it.copy(
                            googleErrorKey = "googleLinkEmailMismatch",
                            googleErrorAccount = accountEmail,
                            googleErrorGoogle = googleEmail,
                        )
                    }
                    return@launch
                }
                val message = authRepository.linkGoogle(idToken)
                _state.update {
                    it.copy(googleSuccessKey = "googleLinkSuccess", googleSuccessMessage = message)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                _state.update {
                    it.copy(
                        googleErrorKey = "googleLinkFailed",
                        googleErrorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                    )
                }
            } catch (_: Exception) {
                _state.update { it.copy(googleErrorKey = "googleLinkFailed") }
            } finally {
                _state.update { it.copy(googlePending = false) }
            }
        }
    }

    fun unlinkGoogle() {
        if (_state.value.googlePending) return
        viewModelScope.launch {
            _state.update {
                it.copy(
                    googlePending = true,
                    googleErrorKey = null,
                    googleErrorMessage = null,
                    googleErrorAccount = null,
                    googleErrorGoogle = null,
                    googleSuccessKey = null,
                    googleSuccessMessage = null,
                )
            }
            try {
                val message = authRepository.unlinkGoogle()
                _state.update {
                    it.copy(googleSuccessKey = "googleUnlinkSuccess", googleSuccessMessage = message)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                _state.update {
                    it.copy(
                        googleErrorKey = "googleUnlinkFailed",
                        googleErrorMessage = e.message.takeIf { msg -> msg.isNotBlank() },
                    )
                }
            } catch (_: Exception) {
                _state.update { it.copy(googleErrorKey = "googleUnlinkFailed") }
            } finally {
                _state.update { it.copy(googlePending = false) }
            }
        }
    }

    fun reportGoogleLinkFailure() {
        _state.update {
            it.copy(
                googleErrorKey = "googleLinkFailed",
                googleErrorMessage = null,
                googleErrorAccount = null,
                googleErrorGoogle = null,
                googleSuccessKey = null,
                googleSuccessMessage = null,
            )
        }
    }

    fun logout() {
        authRepository.logout()
    }
}
