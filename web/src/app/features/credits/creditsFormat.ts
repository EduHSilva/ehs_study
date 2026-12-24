/** Formata centavos em BRL no padrão "R$ 5,00" (usado em botões e textos de preço). */
export function formatCreditPrice(cents: number): string {
  const safe = Number.isFinite(cents) && cents > 0 ? Math.round(cents) : 0
  const reais = Math.floor(safe / 100).toLocaleString('pt-BR')
  const centavos = String(safe % 100).padStart(2, '0')
  return `R$ ${reais},${centavos}`
}
