import { expect, type Page } from '@playwright/test'

export const HOJE = new Date('2027-01-14T10:00:00-03:00')

export async function entrar(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill('senha-de-teste')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Já gastei em janeiro' })).toBeVisible()
}

export async function criarConta(page: Page, nome: string, valor: string, dia: string) {
  await page.getByRole('button', { name: 'Adicionar conta' }).click()
  await page.getByLabel('Nome').fill(nome)
  await page.getByLabel('Valor por mês').fill(valor)
  await page.getByLabel('Vence no dia').fill(dia)
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  await expect(page.getByRole('button', { name: `Paguei ${nome}` })).toBeVisible()
}

export async function anotar(page: Page, valor: string, loja: string) {
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await page.getByLabel('Valor').fill(valor)
  await page.getByLabel('Onde foi').fill(loja)
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

export const total = (page: Page) => page.locator('.total')

/** Uma conta por teste, porque eles rodam ao mesmo tempo no mesmo servidor. */
export const emailDe = () => `${crypto.randomUUID()}@exemplo.com`

export const escolherArquivo = (page: Page, name: string, conteudo: Uint8Array) =>
  page.getByLabel(/^Escolher.*arquivo$/).setInputFiles({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(conteudo),
  })

/**
 * Arrasta o dedo na vertical, ponto a ponto. O gesto pronto do Chrome
 * (Input.synthesizeScrollGesture) não move o dedo no Linux.
 */
export async function arrastar(page: Page, de: number, ate: number) {
  const dedo = await page.context().newCDPSession(page)
  const tocar = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
    dedo.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: y === undefined ? [] : [{ x: 200, y }],
    })
  const PASSOS = 12
  await tocar('touchStart', de)
  for (let passo = 1; passo <= PASSOS; passo++) {
    await page.waitForTimeout(16)
    await tocar('touchMove', de + ((ate - de) * passo) / PASSOS)
  }
  await tocar('touchEnd')
  await dedo.detach()
}
