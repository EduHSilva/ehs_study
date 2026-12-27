import { expect, test } from '@playwright/test'
import { googleIdToken, mockApi, mockGoogleIdentity, signIn } from './support/mockApi'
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

  await page.locator('input[autocomplete="username"]').fill('ana@uni.br')
  await page.locator('input[autocomplete="current-password"]').fill('123456')
  await page.getByRole('button', { name: 'Entrar' }).click()

  await expect(page.getByRole('heading', { name: /Olá, Ana!/ })).toBeVisible()
})

test('aceita CPF mascarado no login e envia no campo email', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  const identifier = page.locator('input[autocomplete="username"]')
  await identifier.fill('52998224725')
  await expect(identifier).toHaveValue('529.982.247-25')
  await page.locator('input[autocomplete="current-password"]').fill('123456')
  await page.getByRole('button', { name: 'Entrar' }).click()

  await expect(page.getByRole('heading', { name: /Olá, Ana!/ })).toBeVisible()
  const request = state.requests?.find(item => item.path === '/users/auth/login')
  expect(request?.body).toEqual({ email: '529.982.247-25', password: '123456', app: 'STUDY' })
})

test('valida campos no blur, destaca o campo inválido e limpa ao digitar', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  const identifier = page.locator('input[autocomplete="username"]')
  const password = page.locator('input[autocomplete="current-password"]')

  await identifier.fill('aluno')
  await identifier.blur()
  await expect(page.getByText('Informe um e-mail ou CPF válido.')).toBeVisible()
  await expect(identifier.locator('xpath=..')).toHaveClass(/invalid/)

  await identifier.fill('ana@uni.br')
  await expect(page.getByText('Informe um e-mail ou CPF válido.')).toBeHidden()

  await password.fill('123')
  await password.blur()
  await expect(page.getByText('A senha deve ter pelo menos 6 caracteres.')).toBeVisible()
  await password.fill('123456')
  await expect(page.getByText('A senha deve ter pelo menos 6 caracteres.')).toBeHidden()

  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: /Olá, Ana!/ })).toBeVisible()
})

test('valida todos os campos de cadastro ao enviar', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: /Ainda não tem conta/ }).click()
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()

  await expect(page.getByText('O nome de usuário deve ter pelo menos 2 caracteres.')).toBeVisible()
  await expect(page.getByText('Informe um e-mail válido.')).toBeVisible()
  await expect(page.getByText('Informe um CPF válido com 11 dígitos.')).toBeVisible()
  await expect(page.getByText('A senha deve ter pelo menos 6 caracteres.')).toBeVisible()
  expect(state.requests?.some(item => item.path === '/users/auth/register')).toBe(false)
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

test('pede senha quando o Google exige vínculo e entra com tokenGmail + senha', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  const token = googleIdToken({ email: 'ana@uni.br', name: 'Ana Souza' })
  await mockGoogleIdentity(page, token)
  const state: MockState = { folders: [], googleLinkRequired: true }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: 'Continuar com Google' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Encontramos sua conta com o e-mail ana@uni.br. Confirme sua senha para vincular o Google e entrar.')).toBeVisible()

  await dialog.locator('input[autocomplete="current-password"]').fill('senhaerrada')
  await dialog.getByRole('button', { name: 'Entrar' }).click()
  await expect(dialog.getByText('Senha incorreta. Tente novamente.')).toBeVisible()
  await expect(dialog).toBeVisible()

  await dialog.locator('input[autocomplete="current-password"]').fill('123456')
  await dialog.getByRole('button', { name: 'Entrar' }).click()

  await expect(page.getByRole('heading', { name: /Olá, Ana!/ })).toBeVisible()
  const requests = (state.requests ?? []).filter(item => item.path === '/users/auth/login')
  expect(requests[0]?.body).toEqual({ tokenGmail: token, app: 'STUDY' })
  expect(requests[1]?.body).toEqual({ tokenGmail: token, password: 'senhaerrada', app: 'STUDY' })
  expect(requests[2]?.body).toEqual({ tokenGmail: token, password: '123456', app: 'STUDY' })
})

test('mostra o aviso de acesso por e-mail após confirmar o vínculo Google', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  const token = googleIdToken({ email: 'ana@uni.br', name: 'Ana Souza' })
  await mockGoogleIdentity(page, token)
  await mockApi(page, { folders: [], googleLinkRequired: true, loginAppAccessRequired: true })

  await page.goto('/')
  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[autocomplete="current-password"]').fill('123456')
  await dialog.getByRole('button', { name: 'Entrar' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByText('Enviamos as instruções de acesso para o seu e-mail.')).toBeVisible()
})

test('cadastro com Google preenche e-mail e nome e tranca o e-mail até remover o vínculo', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page, googleIdToken({ email: 'ana@uni.br', given_name: 'Ana', family_name: 'Souza' }))
  await mockApi(page, { folders: [] })

  await page.goto('/')
  await page.getByRole('button', { name: /Ainda não tem conta/ }).click()
  await page.getByRole('button', { name: 'Continuar com Google' }).click()

  const email = page.locator('input[type="email"]')
  const username = page.locator('input[autocomplete="username"]')
  await expect(email).toHaveValue('ana@uni.br')
  await expect(email).toHaveAttribute('readonly', '')
  await expect(username).toHaveValue('Ana Souza')

  await username.fill('Ana S.')
  await expect(username).toHaveValue('Ana S.')
  await expect(email).toHaveValue('ana@uni.br')

  await page.getByRole('button', { name: 'Remover vínculo' }).click()
  await expect(email).not.toHaveAttribute('readonly', '')
  await expect(email).toHaveValue('ana@uni.br')
})

test('cadastra com CPF formatado e vínculo opcional com Google', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  const token = googleIdToken({ email: 'ana@uni.br', name: 'Ana Souza' })
  await mockGoogleIdentity(page, token)
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: /Ainda não tem conta/ }).click()
  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  await expect(page.getByText('Conta Google selecionada para vínculo.')).toBeVisible()
  await expect(page.locator('input[type="email"]')).toHaveAttribute('readonly', '')
  await page.locator('input[autocomplete="username"]').fill('Ana Souza')
  await page.locator('input[inputmode="numeric"]').fill('52998224725')
  await expect(page.locator('input[inputmode="numeric"]')).toHaveValue('529.982.247-25')
  await page.locator('input[autocomplete="new-password"]').fill('123456')
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Conta criada!' })).toBeVisible()
  await expect(page.getByText(/Se você já tem uma conta EHS em qualquer aplicativo/)).toBeVisible()
  await expect(page.getByText(/faça login com o mesmo e-mail ou CPF e senha/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  const request = state.requests?.find(item => item.path === '/users/auth/register')
  expect(request?.body).toMatchObject({
    email: 'ana@uni.br',
    username: 'Ana Souza',
    password: '123456',
    cpf: '52998224725',
    role: 'STUDY',
    tokenGmail: token
  })
})

test('mostra a mensagem do backend quando o CPF já está cadastrado e orienta o login', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await mockGoogleIdentity(page)
  await mockApi(page, {
    folders: [],
    registerFailure: { status: 409, message: 'CPF já cadastrado' }
  })

  await page.goto('/')
  await page.getByRole('button', { name: /Ainda não tem conta/ }).click()
  await page.locator('input[autocomplete="username"]').fill('Ana Souza')
  await page.locator('input[type="email"]').fill('ana@uni.br')
  await page.locator('input[inputmode="numeric"]').fill('52998224725')
  await page.locator('input[autocomplete="new-password"]').fill('123456')
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()

  await expect(page.getByText('CPF já cadastrado')).toBeVisible()
  await expect(page.getByText('Se a conta é sua, faça login para solicitar o acesso a este aplicativo.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Criar conta' })).toBeVisible()
  await page.locator('.register-error').getByRole('button', { name: 'Fazer login' }).click()
  await expect(page.getByRole('heading', { name: 'Acessar conta' })).toBeVisible()
})

test('perfil vincula e desvincula a conta Google', async ({ page }) => {
  await signIn(page)
  const token = googleIdToken({ email: 'ana@uni.br', name: 'Ana Souza' })
  await mockGoogleIdentity(page, token)
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Meu Perfil' })).toBeVisible()
  await expect(page.getByText('Conta Google não vinculada.')).toBeVisible()

  await page.getByRole('button', { name: 'Continuar com Google' }).click()
  await expect(page.getByText('Vinculada a ana@uni.br')).toBeVisible()
  await expect(page.getByText('Conta Google vinculada com sucesso')).toBeVisible()
  const linkRequest = state.requests?.find(item => item.path === '/users/auth/google/link')
  expect(linkRequest?.body).toEqual({ tokenGmail: token })

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Desvincular' }).click()
  await expect(page.getByText('Conta Google não vinculada.')).toBeVisible()
  await expect(page.getByText('Conta Google desvinculada com sucesso')).toBeVisible()
  expect(state.requests?.some(item => item.method === 'DELETE' && item.path === '/users/auth/google/unlink')).toBe(true)
})

test('perfil bloqueia vínculo Google com e-mail diferente da conta', async ({ page }) => {
  await signIn(page)
  await mockGoogleIdentity(page, googleIdToken({ email: 'outra@gmail.com', name: 'Outra Pessoa' }))
  const state: MockState = { folders: [] }
  await mockApi(page, state)

  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil' }).click()
  await page.getByRole('button', { name: 'Continuar com Google' }).click()

  await expect(page.getByText(/Use uma conta Google com o mesmo e-mail da sua conta EHS/)).toBeVisible()
  await expect(page.getByText(/outra@gmail.com/)).toBeVisible()
  expect(state.requests?.some(item => item.path === '/users/auth/google/link')).toBe(false)
  await expect(page.getByText('Conta Google não vinculada.')).toBeVisible()
})

test('perfil mostra o erro 400 do backend ao vincular Google', async ({ page }) => {
  await signIn(page)
  await mockGoogleIdentity(page, googleIdToken({ email: 'ana@uni.br', name: 'Ana Souza' }))
  await mockApi(page, {
    folders: [],
    googleLinkFailure: {
      status: 400,
      message: 'Use uma conta Google com o mesmo e-mail da sua conta EHS.'
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil' }).click()
  await page.getByRole('button', { name: 'Continuar com Google' }).click()

  await expect(page.getByText('Use uma conta Google com o mesmo e-mail da sua conta EHS.')).toBeVisible()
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

test.describe('mobile', () => {
  test.use({ viewport: { width: 360, height: 800 } })

  test('botões do Google cabem no card de login e de cadastro', async ({ page }) => {
    await page.addInitScript(() => localStorage.clear())
    await mockGoogleIdentity(page)
    await mockApi(page, { folders: [] })

    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Continuar com Google' })).toBeVisible()
    const loginLayout = await page.evaluate(() => {
      const card = document.querySelector('.login-card')?.getBoundingClientRect()
      const slot = document.querySelector('.google-slot')?.getBoundingClientRect()
      const wrapper = document.querySelector('.google-slot > div')?.getBoundingClientRect()
      return { card, slot, wrapper, width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }
    })
    expect(loginLayout.scrollWidth).toBeLessThanOrEqual(loginLayout.width)
    expect(loginLayout.slot!.left).toBeGreaterThanOrEqual(loginLayout.card!.left - 1)
    expect(loginLayout.slot!.right).toBeLessThanOrEqual(loginLayout.card!.right + 1)
    expect(loginLayout.wrapper!.left).toBeGreaterThanOrEqual(loginLayout.slot!.left - 1)
    expect(loginLayout.wrapper!.right).toBeLessThanOrEqual(loginLayout.slot!.right + 1)

    await page.getByRole('button', { name: /Ainda não tem conta/ }).click()
    await expect(page.getByRole('button', { name: 'Continuar com Google' })).toBeVisible()
    const registerLayout = await page.evaluate(() => {
      const card = document.querySelector('.login-card')?.getBoundingClientRect()
      const slot = document.querySelector('.google-slot')?.getBoundingClientRect()
      const wrapper = document.querySelector('.google-slot > div')?.getBoundingClientRect()
      return { card, slot, wrapper, width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }
    })
    expect(registerLayout.scrollWidth).toBeLessThanOrEqual(registerLayout.width)
    expect(registerLayout.slot!.left).toBeGreaterThanOrEqual(registerLayout.card!.left - 1)
    expect(registerLayout.slot!.right).toBeLessThanOrEqual(registerLayout.card!.right + 1)
    expect(registerLayout.wrapper!.left).toBeGreaterThanOrEqual(registerLayout.slot!.left - 1)
    expect(registerLayout.wrapper!.right).toBeLessThanOrEqual(registerLayout.slot!.right + 1)
  })
})
