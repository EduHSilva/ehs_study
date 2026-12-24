import { expect, test } from '@playwright/test'
import { mockApi, mockGoogleIdentity, signIn } from './support/mockApi'
import type { MockState } from './support/mockApi'

test('faz login e abre o dashboard', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  await mockApi(page, {
    folders: [],
    dashboard: { weeklyProgress: { completed: 0, total: 0 }, tasks: [], notes: [] }
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Acessar conta' })).toBeVisible()

  await page.locator('input[type="email"]').fill('ana@uni.br')
  await page.locator('input[autocomplete="current-password"]').fill('123456')
  await page.getByRole('button', { name: 'Entrar' }).click()

  await expect(page.getByRole('heading', { name: /Olá, Ana!/ })).toBeVisible()
})

test('orienta quando a conta Google usada no login não está vinculada', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  await mockApi(page, { folders: [] })

  await page.goto('/')
  await page.getByRole('button', { name: 'Continuar com Google' }).click()

  await expect(page.getByText(/Conta Google não vinculada/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Acessar conta' })).toBeVisible()
})

test('cadastra com CPF formatado e vínculo opcional com Google', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page, 'register-google-token')
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: /Criar conta/ }).click()
  await page.locator('input[autocomplete="username"]').fill('Ana Souza')
  await page.locator('input[type="email"]').fill('ana@uni.br')
  await page.locator('input[inputmode="numeric"]').fill('52998224725')
  await expect(page.locator('input[inputmode="numeric"]')).toHaveValue('529.982.247-25')
  await page.locator('input[autocomplete="new-password"]').fill('123456')
  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  await expect(page.getByText('Conta Google selecionada para vínculo.')).toBeVisible()
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Conta criada!' })).toBeVisible()
  const request = state.requests?.find(item => item.path === '/users/auth/register')
  expect(request?.body).toMatchObject({
    email: 'ana@uni.br',
    username: 'Ana Souza',
    password: '123456',
    cpf: '52998224725',
    role: 'STUDY',
    tokenGmail: 'register-google-token'
  })
})

test('mostra a mensagem do backend quando o CPF já está cadastrado', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  await mockApi(page, {
    folders: [],
    registerFailure: { status: 409, message: 'CPF já cadastrado' }
  })

  await page.goto('/')
  await page.getByRole('button', { name: /Criar conta/ }).click()
  await page.locator('input[autocomplete="username"]').fill('Ana Souza')
  await page.locator('input[type="email"]').fill('ana@uni.br')
  await page.locator('input[inputmode="numeric"]').fill('52998224725')
  await page.locator('input[autocomplete="new-password"]').fill('123456')
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()

  await expect(page.getByText('CPF já cadastrado')).toBeVisible()
})

test('perfil vincula e desvincula a conta Google', async ({ page }) => {
  await signIn(page)
  await mockGoogleIdentity(page, 'profile-google-token')
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Meu Perfil' })).toBeVisible()
  await expect(page.getByText('Conta Google não vinculada.')).toBeVisible()

  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  await expect(page.getByText('Vinculada a ana@gmail.com')).toBeVisible()
  await expect(page.getByText('Conta Google vinculada com sucesso')).toBeVisible()
  const linkRequest = state.requests?.find(item => item.path === '/users/auth/google/link')
  expect(linkRequest?.body).toEqual({ tokenGmail: 'profile-google-token' })

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Desvincular' }).click()
  await expect(page.getByText('Conta Google não vinculada.')).toBeVisible()
  await expect(page.getByText('Conta Google desvinculada com sucesso')).toBeVisible()
  expect(state.requests?.some(item => item.method === 'DELETE' && item.path === '/users/auth/google/unlink')).toBe(true)
})

test('perfil mostra o 409 do backend ao desvincular conta sem senha local', async ({ page }) => {
  await signIn(page)
  await mockGoogleIdentity(page)
  await mockApi(page, {
    folders: [],
    googleLinked: true,
    googleEmail: 'ana@gmail.com',
    googleUnlinkFailure: {
      status: 409,
      message: 'Defina uma senha antes de desvincular o Google: a conta ficaria sem método de acesso'
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil' }).click()
  await expect(page.getByText('Vinculada a ana@gmail.com')).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Desvincular' }).click()

  await expect(page.getByText('Defina uma senha antes de desvincular o Google: a conta ficaria sem método de acesso')).toBeVisible()
  await expect(page.getByText('Vinculada a ana@gmail.com')).toBeVisible()
})
