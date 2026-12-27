package com.studyflow.app.core.network

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiErrorParserTest {

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
        explicitNulls = false
    }

    @Test
    fun `402 plan limit keeps raw fields outside the envelope`() {
        val error = ApiErrorParser.parse(
            402,
            """{"code":"PLAN_LIMIT_EXCEEDED","feature":"simulation","limit":1,"current":1,"message":"Você já usou seu simulado gratuito do mês."}""",
            json,
        )

        assertTrue(error is PlanLimitExceededException)
        val planLimit = error as PlanLimitExceededException
        assertEquals(402, planLimit.status)
        assertEquals("simulation", planLimit.feature)
        assertEquals(1, planLimit.limit)
        assertEquals(1, planLimit.current)
        assertEquals("Você já usou seu simulado gratuito do mês.", planLimit.message)
    }

    @Test
    fun `402 plan limit accepts null current and missing feature`() {
        val error = ApiErrorParser.parse(
            402,
            """{"code":"PLAN_LIMIT_EXCEEDED","limit":1,"current":null,"message":"Limite atingido"}""",
            json,
        ) as PlanLimitExceededException

        assertNull(error.feature)
        assertNull(error.current)
        assertEquals(1, error.limit)
    }

    @Test
    fun `402 plan limit without message uses generic fallback`() {
        val error = ApiErrorParser.parse(
            402,
            """{"code":"PLAN_LIMIT_EXCEEDED","feature":"abntReview","limit":1,"current":1}""",
            json,
        ) as PlanLimitExceededException

        assertEquals("abntReview", error.feature)
        assertEquals("Falha na API (402)", error.message)
    }

    @Test
    fun `regular error keeps envelope message and status`() {
        val error = ApiErrorParser.parse(
            409,
            """{"message":"CPF já cadastrado","data":null,"links":null}""",
            json,
        )

        assertEquals(409, error.status)
        assertEquals("CPF já cadastrado", error.message)
        assertNull(error.code)
        assertTrue(error !is PlanLimitExceededException)
    }

    @Test
    fun `envelope error keeps code from data code`() {
        val error = ApiErrorParser.parse(
            409,
            """{"message":"Já existe uma conta com este e-mail. Confirme sua senha para vincular o Google e entrar.","data":{"code":"GOOGLE_LINK_REQUIRED"},"links":null}""",
            json,
        )

        assertEquals(409, error.status)
        assertEquals("GOOGLE_LINK_REQUIRED", error.code)
        assertEquals(
            "Já existe uma conta com este e-mail. Confirme sua senha para vincular o Google e entrar.",
            error.message,
        )
    }

    @Test
    fun `envelope error keeps top-level code and ignores non-object data`() {
        val topLevel = ApiErrorParser.parse(400, """{"code":"SOME_CODE","message":"Erro"}""", json)
        assertEquals("SOME_CODE", topLevel.code)
        assertEquals("Erro", topLevel.message)

        val nonObjectData = ApiErrorParser.parse(
            400,
            """{"message":"Erro com data","data":["x"]}""",
            json,
        )
        assertNull(nonObjectData.code)
        assertEquals("Erro com data", nonObjectData.message)
    }

    @Test
    fun `malformed or 402 non-plan body falls back to generic status message`() {
        val malformed = ApiErrorParser.parse(502, "<html>bad gateway</html>", json)
        assertEquals(502, malformed.status)
        assertEquals("Falha na API (502)", malformed.message)

        val other402 = ApiErrorParser.parse(402, """{"code":"OTHER","message":"outro"}""", json)
        assertEquals(402, other402.status)
        assertEquals("outro", other402.message)
        assertTrue(other402 !is PlanLimitExceededException)

        val empty = ApiErrorParser.parse(500, null, json)
        assertEquals("Falha na API (500)", empty.message)
    }
}
