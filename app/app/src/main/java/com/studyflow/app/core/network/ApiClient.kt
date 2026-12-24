package com.studyflow.app.core.network

import com.studyflow.app.BuildConfig
import com.studyflow.app.core.session.SessionManager
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.TimeZone
import java.util.concurrent.TimeUnit

@Serializable
private data class ErrorEnvelope(val message: String? = null)

/**
 * Cliente HTTP único. Injeta o Bearer token, manda `X-User-ID` nas chamadas de `/tasks`
 * (o microserviço de tarefas exige o header) e derruba a sessão em 401.
 */
class ApiClient(
    private val sessionManager: SessionManager,
    baseUrl: String = BuildConfig.API_BASE_URL,
) {
    val json: Json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
        explicitNulls = false
        encodeDefaults = false
    }

    private val client = OkHttpClient.Builder()
        .addInterceptor(ErrorInterceptor(json))
        .addInterceptor(AuthInterceptor(sessionManager))
        .addInterceptor(
            HttpLoggingInterceptor().apply {
                level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC
                else HttpLoggingInterceptor.Level.NONE
            },
        )
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    val retrofit: Retrofit = Retrofit.Builder()
        .baseUrl(normalizeBaseUrl(baseUrl))
        .client(client)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()

    private class AuthInterceptor(private val sessionManager: SessionManager) : Interceptor {
        override fun intercept(chain: Interceptor.Chain): Response {
            val original = chain.request()
            val builder = original.newBuilder()
            sessionManager.token?.let { builder.header("Authorization", "Bearer $it") }
            // O back resolve os dias de calendário no fuso do cliente; sem isso a diária
            // criada à noite começa no dia seguinte (UTC) e a conclusão é recusada.
            // Vale também para /study/dashboard, que consulta o serviço de tarefas.
            builder.header("X-Time-Zone", TimeZone.getDefault().id)
            if (original.url.encodedPath.startsWith("/tasks")) {
                sessionManager.userId?.let { builder.header("X-User-ID", it) }
            }
            val response = chain.proceed(builder.build())
            // 401 em login/cadastro é credencial inválida ou Google sem vínculo — não é
            // sessão expirada e não deve derrubar o estado de sessão.
            val path = original.url.encodedPath
            val isAuthAttempt = path.endsWith("/users/auth/login") || path.endsWith("/users/auth/register")
            if (response.code == 401 && !isAuthAttempt) sessionManager.expire()
            return response
        }
    }

    /** Converte respostas não-2xx em [ApiException] com a `message` do DefaultResponse. */
    private class ErrorInterceptor(private val json: Json) : Interceptor {
        override fun intercept(chain: Interceptor.Chain): Response {
            val response = chain.proceed(chain.request())
            if (response.isSuccessful) return response
            val raw = response.body?.string()
            val message = raw?.let {
                runCatching { json.decodeFromString(ErrorEnvelope.serializer(), it).message }.getOrNull()
            }
            response.close()
            throw ApiException(
                message?.takeIf { it.isNotBlank() } ?: "Falha na API (${response.code})",
                response.code,
            )
        }
    }

    internal companion object {
        fun normalizeBaseUrl(value: String): String {
            val trimmed = value.trim().ifBlank { "http://10.0.2.2/" }
            return if (trimmed.endsWith("/")) trimmed else "$trimmed/"
        }
    }
}
