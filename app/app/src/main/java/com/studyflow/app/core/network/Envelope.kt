package com.studyflow.app.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import java.io.IOException

/** Resposta padrão da API: tudo chega embrulhado em `DefaultResponse`. */
@Serializable
data class Envelope<T>(
    val message: String? = null,
    val data: T? = null,
    val links: Map<String, String>? = null,
)

/** `DELETE` também devolve o envelope, mas com `data` vazio. */
typealias EmptyEnvelope = Envelope<JsonElement?>

// IOException evita que o OkHttp relance erros de interceptor em chamadas async e derrube o app.
open class ApiException(
    override val message: String,
    val status: Int? = null,
    /** Código de erro opcional do backend (`data.code` ou `code` no corpo). */
    val code: String? = null,
) : IOException(message)

/**
 * 402 `PLAN_LIMIT_EXCEEDED`: a cota gratuita acabou e não há créditos. A ação não foi executada.
 * `feature` é `abntReview` ou `simulation`; `current` pode vir nulo no contrato.
 */
class PlanLimitExceededException(
    message: String,
    val feature: String?,
    val limit: Int,
    val current: Int?,
) : ApiException(message, 402)

/**
 * `login` responde 202 (envelope sem `data`) quando a conta existe mas ainda
 * não tem acesso ao app: o e-mail de confirmação foi enviado, não é erro.
 */
class EmailConfirmationRequiredException(message: String) : Exception(message)

fun <T> Envelope<T>.unwrap(): T = data ?: throw ApiException(message ?: "Resposta inesperada da API")
