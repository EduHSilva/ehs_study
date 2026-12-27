package com.studyflow.app.data.remote

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthSerializationTest {

    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = false
    }

    @Test
    fun `register sends cpf and optional google token`() {
        val withGoogle = json.encodeToString(
            RegisterRequest.serializer(),
            RegisterRequest(
                email = "ana@universidade.br",
                username = "Ana",
                password = "segredo123",
                cpf = "52998224725",
                role = "STUDY",
                tokenGmail = "google-id-token",
            ),
        )
        assertTrue(withGoogle.contains("\"cpf\":\"52998224725\""))
        assertTrue(withGoogle.contains("\"tokenGmail\":\"google-id-token\""))

        val withoutGoogle = json.encodeToString(
            RegisterRequest.serializer(),
            RegisterRequest(
                email = "ana@universidade.br",
                username = "Ana",
                password = "segredo123",
                cpf = "52998224725",
                role = "STUDY",
            ),
        )
        assertTrue(withoutGoogle.contains("\"cpf\":\"52998224725\""))
        assertFalse(withoutGoogle.contains("tokenGmail"))
    }

    @Test
    fun `login with google and password omits email`() {
        val googleOnly = json.encodeToString(
            LoginRequest.serializer(),
            LoginRequest(tokenGmail = "google-id-token", app = "STUDY"),
        )
        assertTrue(googleOnly.contains("\"tokenGmail\":\"google-id-token\""))
        assertFalse(googleOnly.contains("\"email\""))
        assertFalse(googleOnly.contains("\"password\""))

        val withPassword = json.encodeToString(
            LoginRequest.serializer(),
            LoginRequest(tokenGmail = "google-id-token", password = "segredo123", app = "STUDY"),
        )
        assertTrue(withPassword.contains("\"tokenGmail\":\"google-id-token\""))
        assertTrue(withPassword.contains("\"password\":\"segredo123\""))
        assertFalse(withPassword.contains("\"email\""))
    }

    @Test
    fun `login sends identifier in email field`() {
        val cpf = json.encodeToString(
            LoginRequest.serializer(),
            LoginRequest(email = "529.982.247-25", password = "segredo123", app = "STUDY"),
        )
        assertTrue(cpf.contains("\"email\":\"529.982.247-25\""))
        assertTrue(cpf.contains("\"app\":\"STUDY\""))
        assertFalse(cpf.contains("tokenGmail"))
    }

    @Test
    fun `link google sends tokenGmail`() {
        val body = json.encodeToString(
            LinkGoogleRequest.serializer(),
            LinkGoogleRequest(tokenGmail = "google-id-token"),
        )
        assertEquals("{\"tokenGmail\":\"google-id-token\"}", body)
    }

    @Test
    fun `login response maps cpf and google state`() {
        val dto = json.decodeFromString(
            LoginDto.serializer(),
            """{"id":"u1","username":"Ana","email":"ana@universidade.br","token":"t","cpf":"52998224725","googleLinked":true,"googleEmail":"ana@gmail.com"}""",
        )
        assertEquals("52998224725", dto.cpf)
        assertEquals(true, dto.googleLinked)
        assertEquals("ana@gmail.com", dto.googleEmail)
    }
}
