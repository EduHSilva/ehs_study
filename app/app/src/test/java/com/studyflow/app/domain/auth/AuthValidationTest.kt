package com.studyflow.app.domain.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthValidationTest {

    @Test
    fun `valid credentials pass with email or cpf`() {
        assertNull(AuthValidation.loginError("aluno@universidade.br", "segredo123"))
        assertNull(AuthValidation.loginError("52998224725", "segredo123"))
        assertNull(AuthValidation.loginError("529.982.247-25", "segredo123"))
    }

    @Test
    fun `login identifier must be an email or a valid cpf`() {
        assertEquals(
            AuthValidation.Error.INVALID_LOGIN_IDENTIFIER,
            AuthValidation.loginError("aluno", "segredo123"),
        )
        assertEquals(
            AuthValidation.Error.INVALID_LOGIN_IDENTIFIER,
            AuthValidation.loginError("aluno@universidade", "segredo123"),
        )
        assertEquals(
            AuthValidation.Error.INVALID_LOGIN_IDENTIFIER,
            AuthValidation.loginError("529.982.247-24", "segredo123"),
        )
        assertEquals(
            AuthValidation.Error.INVALID_LOGIN_IDENTIFIER,
            AuthValidation.loginError("", "segredo123"),
        )
    }

    @Test
    fun `login identifier helpers distinguish email and cpf`() {
        assertTrue(AuthValidation.isValidEmail("aluno@universidade.br"))
        assertFalse(AuthValidation.isValidEmail("52998224725"))
        assertTrue(AuthValidation.isValidLoginIdentifier("aluno@universidade.br"))
        assertTrue(AuthValidation.isValidLoginIdentifier("529.982.247-25"))
        assertFalse(AuthValidation.isValidLoginIdentifier("529.982.247-24"))
    }

    @Test
    fun `login identifier formats digits as cpf and keeps emails untouched`() {
        assertEquals("529.982.247-25", AuthValidation.formatLoginIdentifier("52998224725"))
        assertEquals("529.982.247-25", AuthValidation.formatLoginIdentifier("529.982.247-25"))
        assertEquals("ana@uni.br", AuthValidation.formatLoginIdentifier("ana@uni.br"))
        assertEquals("52998224725a", AuthValidation.formatLoginIdentifier("52998224725a"))
    }

    @Test
    fun `password needs six characters`() {
        assertEquals(
            AuthValidation.Error.PASSWORD_TOO_SHORT,
            AuthValidation.loginError("aluno@universidade.br", "12345"),
        )
        assertEquals(
            AuthValidation.Error.PASSWORD_TOO_SHORT,
            AuthValidation.loginError("529.982.247-25", "12345"),
        )
        assertEquals(
            AuthValidation.Error.PASSWORD_TOO_SHORT,
            AuthValidation.passwordError("12345"),
        )
        assertNull(AuthValidation.passwordError("123456"))
    }

    @Test
    fun `register requires a username`() {
        assertEquals(
            AuthValidation.Error.USERNAME_TOO_SHORT,
            AuthValidation.registerError("aluno@universidade.br", " a ", "segredo123", "52998224725"),
        )
    }

    @Test
    fun `register validates email before password`() {
        assertEquals(
            AuthValidation.Error.INVALID_EMAIL,
            AuthValidation.registerError("invalido", "Aluno", "123", "52998224725"),
        )
    }

    @Test
    fun `register requires a valid cpf`() {
        assertEquals(
            AuthValidation.Error.INVALID_CPF,
            AuthValidation.registerError("aluno@universidade.br", "Aluno", "segredo123", ""),
        )
        assertEquals(
            AuthValidation.Error.INVALID_CPF,
            AuthValidation.registerError("aluno@universidade.br", "Aluno", "segredo123", "529.982.247-24"),
        )
        assertEquals(
            AuthValidation.Error.INVALID_CPF,
            AuthValidation.registerError("aluno@universidade.br", "Aluno", "segredo123", "111.111.111-11"),
        )
    }

    @Test
    fun `valid registration passes with masked cpf`() {
        assertNull(
            AuthValidation.registerError("aluno@universidade.br", "Aluno", "segredo123", "529.982.247-25"),
        )
    }

    @Test
    fun `validation errors expose their i18n key`() {
        assertEquals("invalidEmail", AuthValidation.Error.INVALID_EMAIL.messageKey)
        assertEquals("invalidLoginIdentifier", AuthValidation.Error.INVALID_LOGIN_IDENTIFIER.messageKey)
        assertEquals("passwordTooShort", AuthValidation.Error.PASSWORD_TOO_SHORT.messageKey)
        assertEquals("usernameTooShort", AuthValidation.Error.USERNAME_TOO_SHORT.messageKey)
        assertEquals("invalidCpf", AuthValidation.Error.INVALID_CPF.messageKey)
    }
}
