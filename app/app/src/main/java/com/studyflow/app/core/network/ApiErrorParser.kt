package com.studyflow.app.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

@Serializable
private data class ErrorEnvelope(
    val message: String? = null,
    val code: String? = null,
    val data: JsonElement? = null,
)

@Serializable
private data class PlanLimitPayload(
    val code: String? = null,
    val feature: String? = null,
    val limit: Int? = null,
    val current: Int? = null,
    val message: String? = null,
)

/**
 * Traduz respostas não-2xx em exceções. O 402 de limite do plano vem fora do
 * `DefaultResponse` (`{"code":"PLAN_LIMIT_EXCEEDED",...}`), então precisa de parsing próprio
 * para preservar `feature`/`limit`/`current` e manter o status 402. Erros do envelope
 * preservam `message` e o `code` opcional (inclusive em `data.code`, como
 * `GOOGLE_LINK_REQUIRED` no login).
 */
object ApiErrorParser {
    const val PLAN_LIMIT_CODE = "PLAN_LIMIT_EXCEEDED"

    private val defaultJson = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    fun parse(status: Int, rawBody: String?, json: Json = defaultJson): ApiException {
        if (status == 402 && !rawBody.isNullOrBlank()) {
            val payload = runCatching {
                json.decodeFromString(PlanLimitPayload.serializer(), rawBody)
            }.getOrNull()
            if (payload?.code == PLAN_LIMIT_CODE) {
                return PlanLimitExceededException(
                    message = payload.message?.takeIf { it.isNotBlank() } ?: defaultMessage(status),
                    feature = payload.feature?.takeIf { it.isNotBlank() },
                    limit = payload.limit ?: 0,
                    current = payload.current,
                )
            }
        }
        val envelope = rawBody?.let {
            runCatching { json.decodeFromString(ErrorEnvelope.serializer(), it) }.getOrNull()
        }
        return ApiException(
            message = envelope?.message?.takeIf { it.isNotBlank() } ?: defaultMessage(status),
            status = status,
            code = envelope?.errorCode(),
        )
    }

    private fun ErrorEnvelope.errorCode(): String? {
        val dataCode = (data as? JsonObject)?.get("code")?.jsonPrimitive?.contentOrNull
        return dataCode?.takeIf { it.isNotBlank() } ?: code?.takeIf { it.isNotBlank() }
    }

    fun defaultMessage(status: Int): String = "Falha na API ($status)"
}
