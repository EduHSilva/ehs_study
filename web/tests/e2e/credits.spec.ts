import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { mockApi, signIn } from './support/mockApi'
import type { MockCredits, MockState } from './support/mockApi'

const FOLDER = {
  id: 'folder-1',
  name: 'Biologia',
  notes: [{ id: 'note-1', folderId: 'folder-1', title: 'Mitose', content: 'Divisão celular' }]
}

const BASE_CREDITS: MockCredits = {
  month: '2026-12',
  timeZone: 'America/Sao_Paulo',
  admin: false,
  features: {
    abntReview: { used: 0, limit: 1 },
    simulation: { used: 0, limit: 1 }
  },
  creditsBalance: 0,
  creditPriceCents: 500
}

function credits(overrides: {
  admin?: boolean
  abntReview?: { used: number; limit: number }
  simulation?: { used: number; limit: number }
  creditsBalance?: number
  creditPriceCents?: number
} = {}): MockCredits {
  return {
    ...BASE_CREDITS,
    admin: overrides.admin ?? BASE_CREDITS.admin,
    creditsBalance: overrides.creditsBalance ?? BASE_CREDITS.creditsBalance,
    creditPriceCents: overrides.creditPriceCents ?? BASE_CREDITS.creditPriceCents,
    features: {
      abntReview: { ...BASE_CREDITS.features.abntReview, ...(overrides.abntReview ?? {}) },
      simulation: { ...BASE_CREDITS.features.simulation, ...(overrides.simulation ?? {}) }
    }
  }
}

async function openSimulation(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Simulado IA' }).click()
  await expect(page.getByRole('heading', { name: 'Simulado por IA', level: 1 })).toBeVisible()
}

async function openProfile(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Meu Perfil', level: 1 })).toBeVisible()
}

test('exibe cotas mensais e saldo no simulado, na revisão e no perfil', async ({ page }) => {
  const state: MockState = {
    folders: [FOLDER],
    simulations: [],
    credits: credits({
      abntReview: { used: 0, limit: 1 },
      simulation: { used: 1, limit: 1 },
      creditsBalance: 2
    })
  }
  await signIn(page)
  await mockApi(page, state)
  await openSimulation(page)

  const bar = page.locator('.credits-bar')
  await expect(bar).toContainText('Plano gratuito')
  await expect(bar).toContainText('Revisão ABNT')
  await expect(bar).toContainText('0/1 neste mês')
  await expect(bar).toContainText('Simulado IA')
  await expect(bar).toContainText('1/1 neste mês')
  await expect(bar).toContainText('Créditos avulsos')
  await expect(bar).toContainText('2 crédito(s)')
  await expect(bar).toContainText('Cada crédito custa R$ 5,00 e não expira.')
  await expect(bar.getByRole('button', { name: 'Comprar crédito (R$ 5,00)' })).toBeVisible()

  await page.getByRole('button', { name: 'Revisão TCC' }).click()
  await expect(page.getByRole('heading', { name: 'Revisão e Formatação ABNT', level: 1 })).toBeVisible()
  await expect(page.locator('.credits-bar')).toContainText('0/1 neste mês')
  await expect(page.locator('.credits-bar')).toContainText('1/1 neste mês')

  await page.getByRole('button', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Meu Perfil', level: 1 })).toBeVisible()
  const card = page.locator('.credits-card')
  await expect(card).toContainText('Créditos e limites')
  await expect(card).toContainText('O plano gratuito inclui 1 revisão ABNT e 1 simulado por mês.')
  await expect(card).toContainText('0/1 neste mês')
  await expect(card).toContainText('1/1 neste mês')
  await expect(card).toContainText('2 crédito(s)')
  await expect(card).toContainText('Os créditos são compartilhados entre revisão ABNT e simulado.')
  await expect(card).toContainText('Cada crédito custa R$ 5,00 e não expira.')
  await expect(card.getByRole('button', { name: 'Comprar crédito (R$ 5,00)' })).toBeVisible()
})

test('administrador vê uso ilimitado e não recebe oferta de compra', async ({ page }) => {
  const state: MockState = {
    folders: [],
    simulations: [],
    credits: credits({
      admin: true,
      abntReview: { used: 4, limit: 0 },
      simulation: { used: 7, limit: 0 },
      creditsBalance: 0
    })
  }
  await signIn(page)
  await mockApi(page, state)
  await openSimulation(page)

  const bar = page.locator('.credits-bar')
  await expect(bar).toContainText('Administrador · uso ilimitado')
  await expect(bar).not.toContainText('Plano gratuito')
  await expect(bar.getByRole('button', { name: /Comprar crédito/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Perfil' }).click()
  const card = page.locator('.credits-card')
  await expect(card).toContainText('Administrador · uso ilimitado')
  await expect(card).not.toContainText('Créditos avulsos')
  await expect(card.getByRole('button', { name: /Comprar crédito/ })).toHaveCount(0)
})

test('402 no simulado abre o modal com compra e redireciona ao checkout', async ({ page }) => {
  const state: MockState = {
    folders: [FOLDER],
    simulations: [],
    credits: credits({
      simulation: { used: 1, limit: 1 },
      creditsBalance: 0
    }),
    creditsPurchaseUrl: 'https://checkout.stripe.test/session/abc'
  }
  await signIn(page)
  await mockApi(page, state)
  await page.route('https://checkout.stripe.test/**', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<html><body><h1>Checkout Stripe</h1></body></html>'
  }))
  await openSimulation(page)

  await expect(page.locator('.credits-bar')).toContainText('1/1 neste mês')
  await page.getByRole('checkbox', { name: 'Biologia 1' }).check()
  await page.getByRole('button', { name: 'Gerar simulado' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Limite do plano gratuito atingido')
  await expect(dialog).toContainText('Simulado IA')
  await expect(dialog).toContainText('Você já usou seu simulado gratuito do mês. Compre um crédito avulso para gerar outro simulado.')
  await expect(dialog).toContainText('Compre um crédito avulso de R$ 5,00 para continuar agora.')
  await expect(dialog.getByRole('button', { name: 'Comprar crédito (R$ 5,00)' })).toBeVisible()
  await expect(page.getByText('Não foi possível gerar o simulado.')).toHaveCount(0)
  await expect(page.locator('.questions .question')).toHaveCount(0)
  expect(state.credits?.features.simulation.used).toBe(1)
  expect(state.simulations).toHaveLength(0)

  await dialog.getByRole('button', { name: 'Comprar crédito (R$ 5,00)' }).click()
  await page.waitForURL('https://checkout.stripe.test/session/abc')
  await expect(page.getByRole('heading', { name: 'Checkout Stripe' })).toBeVisible()

  const purchase = state.requests?.find(entry => entry.method === 'POST' && entry.path === '/study/credits/purchase')
  const returnUrl = (purchase?.body as { returnUrl?: string } | undefined)?.returnUrl ?? ''
  expect(returnUrl).toContain('credits=return')
  expect(returnUrl).toContain('#/simulation')
})

test('402 na revisão ABNT abre o modal com a mensagem do backend', async ({ page }) => {
  const state: MockState = {
    folders: [],
    credits: credits({
      abntReview: { used: 1, limit: 1 },
      creditsBalance: 0
    }),
    abntLimitExceeded: true
  }
  await signIn(page)
  await mockApi(page, state)
  await page.goto('/')
  await page.getByRole('button', { name: 'Revisão TCC' }).click()
  await expect(page.getByRole('heading', { name: 'Revisão e Formatação ABNT', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Colar link' }).click()
  await page.getByPlaceholder('https://docs.google.com/document/d/...').fill('https://exemplo.com/documento')
  await page.getByRole('button', { name: 'Analisar documento' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Limite do plano gratuito atingido')
  await expect(dialog).toContainText('Revisão ABNT')
  await expect(dialog).toContainText('Você já usou sua revisão ABNT gratuita do mês. Compre um crédito avulso para analisar outro documento.')
  await expect(dialog.getByRole('button', { name: 'Comprar crédito (R$ 5,00)' })).toBeVisible()
  await expect(page.getByText('Não foi possível analisar o documento.')).toHaveCount(0)
  await expect(page.locator('.document-preview')).toHaveCount(0)
  expect(state.credits?.features.abntReview.used).toBe(1)

  const request = state.requests?.find(entry => entry.method === 'POST' && entry.path === '/study/review/analyze-url')
  expect(request?.body).toEqual({ url: 'https://exemplo.com/documento' })
})

test('modal de limite com crédito disponível orienta tentar novamente e consome o crédito', async ({ page }) => {
  const state: MockState = {
    folders: [FOLDER],
    simulations: [],
    credits: credits({
      simulation: { used: 1, limit: 1 },
      creditsBalance: 1
    }),
    simulationLimitExceeded: true
  }
  await signIn(page)
  await mockApi(page, state)
  await openSimulation(page)

  await expect(page.locator('.credits-bar')).toContainText('1 crédito(s)')
  await page.getByRole('checkbox', { name: 'Biologia 1' }).check()
  await page.getByLabel('Quantidade de questões').fill('2')
  await page.getByRole('button', { name: 'Gerar simulado' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Você tem 1 crédito(s) disponível(is). Feche este aviso e tente a ação novamente.')
  await expect(dialog.getByRole('button', { name: 'Tentar novamente' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Comprar crédito/ })).toHaveCount(0)

  state.simulationLimitExceeded = false
  await dialog.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Gerar simulado' }).click()

  await expect(page.locator('.questions .question')).toHaveCount(2)
  await expect(page.locator('.credits-bar')).toContainText('0 crédito(s)')
  const attempts = state.requests?.filter(entry => entry.method === 'POST' && entry.path === '/study/simulations/generate') ?? []
  expect(attempts).toHaveLength(2)
})

test('retorno do pagamento com saldo confirmado mostra sucesso e libera nova ação', async ({ page }) => {
  const state: MockState = {
    folders: [FOLDER],
    simulations: [],
    credits: credits({
      simulation: { used: 1, limit: 1 },
      creditsBalance: 1
    })
  }
  await signIn(page)
  await mockApi(page, state)
  await page.goto('/?credits=return#/simulation')
  await expect(page.getByRole('heading', { name: 'Simulado por IA', level: 1 })).toBeVisible()

  const notice = page.locator('.credits-notice.success')
  await expect(notice).toContainText('Pagamento confirmado: seus créditos foram atualizados.')
  expect(page.url()).not.toContain('credits=return')
  expect(page.url()).toContain('#/simulation')
  await expect(page.locator('.credits-bar')).toContainText('1 crédito(s)')

  await page.getByRole('checkbox', { name: 'Biologia 1' }).check()
  await page.getByLabel('Quantidade de questões').fill('2')
  await page.getByRole('button', { name: 'Gerar simulado' }).click()

  await expect(page.locator('.questions .question')).toHaveCount(2)
  await expect(page.locator('.credits-bar')).toContainText('0 crédito(s)')
  expect(state.credits?.creditsBalance).toBe(0)
})

test('retorno do pagamento pendente permite atualizar até confirmar', async ({ page }) => {
  const initial = credits({
    simulation: { used: 1, limit: 1 },
    creditsBalance: 0
  })
  const state: MockState = {
    folders: [],
    simulations: [],
    credits: initial
  }
  await signIn(page)
  await mockApi(page, state)
  await page.goto('/?credits=return#/profile')
  await expect(page.getByRole('heading', { name: 'Meu Perfil', level: 1 })).toBeVisible()

  const notice = page.locator('.credits-notice.pending')
  await expect(notice).toContainText('Pagamento recebido. A confirmação dos créditos pode levar alguns instantes; clique em Atualizar para verificar.')
  await expect(page.locator('.credits-card')).toContainText('0 crédito(s)')

  initial.creditsBalance = 1
  await notice.getByRole('button', { name: 'Atualizar' }).click()

  await expect(page.locator('.credits-notice.success')).toContainText('Pagamento confirmado: seus créditos foram atualizados.')
  await expect(page.locator('.credits-card')).toContainText('1 crédito(s)')
})

test('compra antecipada no perfil, fallback de 503 e mensagem de 502', async ({ page }) => {
  const state: MockState = {
    folders: [],
    simulations: [],
    credits: credits({ creditsBalance: 0 })
  }
  await signIn(page)
  await mockApi(page, state)
  await page.route('https://checkout.stripe.test/**', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<html><body><h1>Checkout Stripe</h1></body></html>'
  }))
  await openProfile(page)
  const card = page.locator('.credits-card')
  const buy = card.getByRole('button', { name: 'Comprar crédito (R$ 5,00)' })
  await expect(buy).toBeVisible()

  state.creditsPurchaseFailure = { status: 503, message: 'Falha na API (503)' }
  await buy.click()
  await expect(card.locator('.form-error')).toHaveText('Pagamentos indisponíveis no momento. Tente novamente em instantes.')

  state.creditsPurchaseFailure = { status: 502, message: 'Falha ao iniciar o pagamento no Stripe.' }
  await buy.click()
  await expect(card.locator('.form-error')).toHaveText('Falha ao iniciar o pagamento no Stripe.')

  state.creditsPurchaseFailure = undefined
  await buy.click()
  await page.waitForURL('https://checkout.stripe.test/session/credits')
  await expect(page.getByRole('heading', { name: 'Checkout Stripe' })).toBeVisible()

  const purchases = state.requests?.filter(entry => entry.method === 'POST' && entry.path === '/study/credits/purchase') ?? []
  expect(purchases).toHaveLength(3)
  const returnUrl = (purchases[2].body as { returnUrl?: string } | undefined)?.returnUrl ?? ''
  expect(returnUrl).toContain('credits=return')
  expect(returnUrl).toContain('#/profile')
})
