import { formatCpf, isValidCpf } from './cpf'

/** Mesmo padrão de e-mail aceito pelo backend e pelo formulário. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type AuthValidationKey =
  | 'invalidEmail'
  | 'invalidLoginIdentifier'
  | 'passwordTooShort'
  | 'usernameTooShort'
  | 'invalidCpf'

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

/** Login aceita e-mail ou CPF (mascarado ou com 11 dígitos). */
export function isValidLoginIdentifier(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  return isValidEmail(trimmed) || isValidCpf(trimmed)
}

export function validateLoginIdentifier(value: string): AuthValidationKey | null {
  return isValidLoginIdentifier(value) ? null : 'invalidLoginIdentifier'
}

export function validateEmail(value: string): AuthValidationKey | null {
  return isValidEmail(value) ? null : 'invalidEmail'
}

export function validatePassword(value: string): AuthValidationKey | null {
  return value.length >= 6 ? null : 'passwordTooShort'
}

export function validateUsername(value: string): AuthValidationKey | null {
  return value.trim().length >= 2 ? null : 'usernameTooShort'
}

export function validateCpf(value: string): AuthValidationKey | null {
  return isValidCpf(value) ? null : 'invalidCpf'
}

/**
 * Formata o identificador de login como CPF apenas enquanto o valor ainda não tem
 * letras nem `@`; a partir daí o texto é tratado como e-mail e não é alterado.
 */
export function formatLoginIdentifier(value: string): string {
  if (/[a-zA-Z@]/.test(value)) return value
  return formatCpf(value)
}

export function emailsMatch(first: string | null | undefined, second: string | null | undefined): boolean {
  if (!first || !second) return false
  return first.trim().toLowerCase() === second.trim().toLowerCase()
}
