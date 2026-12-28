const CPF_LENGTH = 11

export function cpfDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, CPF_LENGTH)
}

/** Normaliza para os 11 dígitos enviados à API. */
export function normalizeCpf(value: string): string {
  return cpfDigits(value)
}

/** Máscara pt-BR progressiva: 000.000.000-00. */
export function formatCpf(value: string): string {
  const digits = cpfDigits(value)
  const parts = [
    digits.slice(0, 3),
    digits.slice(3, 6),
    digits.slice(6, 9),
    digits.slice(9, 11)
  ]
  let formatted = parts[0]
  if (parts[1]) formatted += `.${parts[1]}`
  if (parts[2]) formatted += `.${parts[2]}`
  if (parts[3]) formatted += `-${parts[3]}`
  return formatted
}

/** Mascara para exibição fora do admin: xxx.xxx.000-00. */
export function maskCpf(value: string): string {
  const digits = cpfDigits(value)
  if (digits.length !== CPF_LENGTH) return '—'
  return `xxx.xxx.${digits.slice(6, 9)}-${digits.slice(9, 11)}`
}

/**
 * Confere os dígitos verificadores do CPF. O backend continua sendo a fonte da verdade
 * (validação e unicidade); aqui evitamos só o envio de um número claramente inválido.
 */
export function isValidCpf(value: string): boolean {
  const digits = normalizeCpf(value)
  if (digits.length !== CPF_LENGTH) return false
  if (/^(\d)\1{10}$/.test(digits)) return false

  const checkDigit = (length: number): number => {
    let sum = 0
    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * (length + 1 - index)
    }
    const remainder = (sum * 10) % 11
    return remainder === 10 ? 0 : remainder
  }

  return checkDigit(9) === Number(digits[9]) && checkDigit(10) === Number(digits[10])
}
