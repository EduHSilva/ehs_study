package com.studyflow.app.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
private data class ErrorEnvelope(val message: String? = null)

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
 * para preservar `feature`/`limit`/`current` e manter o status 402.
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
        val message = rawBody?.let {
            runCatching { json.decodeFromString(ErrorEnvelope.serializer(), it).message }.getOrNull()
        }
        return ApiException(
            message = message?.takeIf { it.isNotBlank() } ?: defaultMessage(status),
            status = status,
        )
    }

    fun defaultMessage(status: Int): String = "Falha na API ($status)"
}
