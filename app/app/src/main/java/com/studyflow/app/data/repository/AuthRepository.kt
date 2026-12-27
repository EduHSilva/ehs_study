package com.studyflow.app.data.repository

import com.studyflow.app.core.network.ApiException
import com.studyflow.app.core.network.EmailConfirmationRequiredException
import com.studyflow.app.core.network.Envelope
import com.studyflow.app.core.network.unwrap
import com.studyflow.app.core.session.AuthSession
import com.studyflow.app.core.session.AuthUser
import com.studyflow.app.core.session.SessionManager
import com.studyflow.app.data.remote.AuthApi
import com.studyflow.app.data.remote.LinkGoogleRequest
import com.studyflow.app.data.remote.LoginRequest
import com.studyflow.app.data.remote.LoginDto
import com.studyflow.app.data.remote.RegisterRequest
import com.studyflow.app.data.remote.UpdateUserRequest
import com.studyflow.app.domain.auth.Cpf
import kotlinx.coroutines.CancellationException

private const val APP_SCOPE = "STUDY"

class AuthRepository(
    private val api: AuthApi,
    private val sessionManager: SessionManager,
) {
    val session = sessionManager.session

    /** `identifier` pode ser e-mail ou CPF (mascarado); o back aceita os dois no campo `email`. */
    suspend fun login(identifier: String, password: String): AuthSession =
        sessionFrom(
            api.login(
                LoginRequest(email = identifier.trim(), password = password, app = APP_SCOPE),
            ),
        )

    /** Mesmo endpoint; o back aceita `tokenGmail` no lugar de e-mail/senha. */
    suspend fun loginWithGoogle(idToken: String): AuthSession =
        sessionFrom(api.login(LoginRequest(tokenGmail = idToken, app = APP_SCOPE)))

    /** Confirma a senha da conta existente para vincular o Google e entrar (sem `email`). */
    suspend fun loginWithGoogleAndPassword(idToken: String, password: String): AuthSession =
        sessionFrom(
            api.login(
                LoginRequest(tokenGmail = idToken, password = password, app = APP_SCOPE),
            ),
        )

    suspend fun register(
        email: String,
        username: String,
        password: String,
        cpf: String,
        tokenGmail: String? = null,
    ) {
        // 202 genérico (inclusive quando o e-mail já existe): não exigir `data`.
        api.register(
            RegisterRequest(
                email = email.trim(),
                username = username.trim(),
                password = password,
                cpf = Cpf.digits(cpf),
                role = "STUDY",
                tokenGmail = tokenGmail?.takeIf { it.isNotBlank() },
            ),
        )
    }

    suspend fun linkGoogle(idToken: String): String {
        val response = api.linkGoogle(LinkGoogleRequest(idToken))
        refreshSession()
        return response.message?.takeIf { it.isNotBlank() } ?: "Conta Google vinculada com sucesso"
    }

    suspend fun unlinkGoogle(): String {
        val response = api.unlinkGoogle()
        refreshSession()
        return response.message?.takeIf { it.isNotBlank() } ?: "Conta Google desvinculada com sucesso"
    }

    private suspend fun refreshSession() {
        val current = sessionManager.session.value ?: return
        val fresh = api.me().unwrap()
        sessionManager.save(
            AuthSession(
                token = fresh.token?.takeIf { it.isNotBlank() } ?: current.token,
                user = toUser(fresh).copy(id = fresh.id.ifBlank { current.user.id }),
            ),
        )
    }

    /**
     * Revalida a sessão salva no início do app. `/users/auth/me` devolve um token
     * renovado (expiração deslizante); se não devolver `id`, preserva o do login — sem
     * ele o `X-User-ID` some e as tasks vêm vazias.
     */
    suspend fun initAuth() {
        val stored = sessionManager.session.value ?: return
        try {
            val fresh = api.me().unwrap()
            sessionManager.save(
                AuthSession(
                    token = fresh.token?.takeIf { it.isNotBlank() } ?: stored.token,
                    user = toUser(fresh).copy(id = fresh.id.ifBlank { stored.user.id }),
                ),
            )
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            sessionManager.expire()
        }
    }

    suspend fun updateUserName(name: String): AuthUser? {
        val current = sessionManager.session.value ?: return null
        val trimmed = name.trim()
        api.updateUser(current.user.id, UpdateUserRequest(trimmed)).unwrap()
        val updated = current.user.copy(name = trimmed)
        sessionManager.updateUser(updated)
        return updated
    }

    fun logout() = sessionManager.expire()

    private fun sessionFrom(envelope: Envelope<LoginDto>): AuthSession {
        val dto = envelope.data
            ?: throw EmailConfirmationRequiredException(
                envelope.message ?: "Enviamos as instruções de acesso para o seu e-mail.",
            )
        return saveSession(dto)
    }

    private fun saveSession(dto: LoginDto): AuthSession {
        val token = dto.token ?: throw ApiException("Login sem token")
        val session = AuthSession(token = token, user = toUser(dto))
        sessionManager.save(session)
        return session
    }

    private fun toUser(dto: LoginDto): AuthUser = AuthUser(
        id = dto.id,
        name = dto.username,
        email = dto.email,
        course = dto.course,
        avatarUrl = dto.avatarUrl,
        cpf = dto.cpf,
        googleLinked = dto.googleLinked == true,
        googleEmail = dto.googleEmail,
    )
}
