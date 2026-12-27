package com.studyflow.app.domain.auth

/** Validações de formulário, equivalentes às de `validation.ts`/`useAuth.ts` no web. */
object AuthValidation {
    enum class Error(val messageKey: String) {
        INVALID_EMAIL("invalidEmail"),
        INVALID_LOGIN_IDENTIFIER("invalidLoginIdentifier"),
        PASSWORD_TOO_SHORT("passwordTooShort"),
        USERNAME_TOO_SHORT("usernameTooShort"),
        INVALID_CPF("invalidCpf"),
    }

    private val emailPattern = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")
    private val loginTextPattern = Regex("[a-zA-Z@]")

    fun isValidEmail(value: String): Boolean = emailPattern.matches(value.trim())

    /** Login aceita e-mail ou CPF (mascarado ou com 11 dígitos). */
    fun isValidLoginIdentifier(value: String): Boolean {
        val trimmed = value.trim()
        if (trimmed.isEmpty()) return false
        return isValidEmail(trimmed) || Cpf.isValid(trimmed)
    }

    fun passwordError(password: String): Error? =
        if (password.length < 6) Error.PASSWORD_TOO_SHORT else null

    fun loginError(identifier: String, password: String): Error? = when {
        !isValidLoginIdentifier(identifier) -> Error.INVALID_LOGIN_IDENTIFIER
        else -> passwordError(password)
    }

    fun registerError(email: String, username: String, password: String, cpf: String): Error? = when {
        !isValidEmail(email) -> Error.INVALID_EMAIL
        username.trim().length < 2 -> Error.USERNAME_TOO_SHORT
        password.length < 6 -> Error.PASSWORD_TOO_SHORT
        !Cpf.isValid(cpf) -> Error.INVALID_CPF
        else -> null
    }

    fun usernameError(username: String): Error? =
        if (username.trim().length < 2) Error.USERNAME_TOO_SHORT else null

    /**
     * Formata o identificador de login como CPF apenas enquanto o valor ainda não tem
     * letras nem `@`; a partir daí o texto é tratado como e-mail e não é alterado.
     */
    fun formatLoginIdentifier(value: String): String =
        if (loginTextPattern.containsMatchIn(value)) value else Cpf.format(value)
}
