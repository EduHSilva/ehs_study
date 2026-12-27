export interface GoogleTokenProfile {
  email: string | null
  name: string | null
}

function textValue(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

/**
 * Lê o payload de um ID token (JWT) do Google Identity Services sem validar a assinatura
 * (quem valida é o backend). Usado só para pré-preencher o cadastro e mostrar o e-mail no
 * fluxo de vínculo; token inválido devolve campos nulos em vez de lançar.
 */
export function decodeGoogleIdToken(idToken: string | null | undefined): GoogleTokenProfile {
  const empty: GoogleTokenProfile = { email: null, name: null }
  if (!idToken) return empty
  const parts = idToken.split('.')
  if (parts.length < 2) return empty
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    const email = textValue(payload.email)
    const fullName = textValue(payload.name)
    const givenFamily = [textValue(payload.given_name), textValue(payload.family_name)].filter(Boolean).join(' ')
    const emailPrefix = email ? email.split('@')[0] : null
    const name = fullName ?? (givenFamily || null) ?? emailPrefix
    return {
      email: email?.toLowerCase() ?? null,
      name: name ?? null
    }
  } catch {
    return empty
  }
}
