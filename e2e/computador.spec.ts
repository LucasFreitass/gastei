import { expect, type Locator, test } from '@playwright/test'
import { planilha } from '../tests/faturas.ts'
import { anotar, criarConta, emailDe, entrar, escolherArquivo, HOJE, total } from './ajuda.ts'

test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(HOJE)
})

async function caixa(elemento: Locator) {
  const medida = await elemento.boundingBox()
  if (!medida) throw new Error('O elemento não está na tela.')
  return medida
}

test('o mês mostra total, contas e gastos lado a lado, e se ajusta à janela', async ({ page }) => {
  await entrar(page, emailDe())
  await criarConta(page, 'Aluguel', '1.000,00', '20')
  await anotar(page, '50,00', 'Padaria Aurora')

  const titulos = ['Já gastei em janeiro', 'Contas do mês', 'Onde gastei'].map((name) =>
    page.getByRole('heading', { name }),
  ) as [Locator, Locator, Locator]
  const [resumo, contas, gastos] = titulos
  const naJanela = async (width: number) => {
    await page.setViewportSize({ width, height: 800 })
    const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(await sobra()).toBeLessThanOrEqual(0)
  }

  for (const largura of [1920, 1440, 1216]) {
    await naJanela(largura)
    const [a, b, c] = [await caixa(resumo), await caixa(contas), await caixa(gastos)]
    expect(Math.abs(a.y - b.y)).toBeLessThan(5)
    expect(Math.abs(a.y - c.y)).toBeLessThan(5)
    expect(b.x).toBeGreaterThan(a.x + 300)
    expect(c.x).toBeGreaterThan(b.x + 300)
  }

  // Em uma janela média, as contas descem para baixo do total.
  for (const largura of [1215, 960]) {
    await naJanela(largura)
    const [a, b, c] = [await caixa(resumo), await caixa(contas), await caixa(gastos)]
    expect(b.x).toBe(a.x)
    expect(b.y).toBeGreaterThan(a.y)
    expect(Math.abs(a.y - c.y)).toBeLessThan(5)
  }

  // A lista ao lado soma o mesmo que o total.
  await expect(total(page)).toHaveText(/1\.050,00/)
  await expect(page.locator('.principal header')).toContainText('1.050,00')
  await expect(page.getByRole('link', { name: 'Ver onde gastei' })).toBeHidden()

  // Estreita como um celular, volta a ser uma coluna, com os gastos em outra tela.
  await naJanela(959)
  await expect(gastos).toBeHidden()
  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await expect(page.getByRole('heading', { name: 'Onde gastei em janeiro' })).toBeVisible()
  await naJanela(1440)
  await expect(resumo).toBeVisible()
  await expect(gastos).toBeVisible()
})

test('só a lista de gastos rola, com a busca e o total sempre à vista', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 760 })
  await page.goto('/?demo')
  const lista = page.locator('.rolavel')
  const ultimo = page.locator('.rolavel li').last()
  await expect(ultimo).not.toBeInViewport()
  const alturas = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight])
  expect(alturas[0]).toBe(alturas[1])

  await lista.hover()
  await page.mouse.wheel(0, 5000)
  await expect(ultimo).toBeInViewport({ ratio: 0.95 })
  await expect(total(page)).toBeInViewport()
  await expect(page.getByLabel('Buscar loja ou categoria')).toBeInViewport()

  // Trocar o agrupamento volta ao começo da lista.
  await page.getByRole('radio', { name: 'Por dia' }).check()
  expect(await lista.evaluate((e) => e.scrollTop)).toBe(0)
})

test('anota um gasto só com o teclado', async ({ page }) => {
  await entrar(page, emailDe())
  const abrir = page.getByRole('button', { name: 'Anotar gasto' })
  await abrir.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.type('2590')
  await expect(page.getByLabel('Valor')).toHaveValue(/25,90/)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(total(page)).toHaveText(/25,90/)
  await expect(abrir).toBeFocused()

  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(abrir).toBeFocused()
})

test('selecionar um texto com o mouse e soltar fora não fecha a janela', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  const janela = page.getByRole('dialog')
  const campo = page.getByLabel('Onde foi')
  await campo.fill('Padaria Aurora')
  const { x, y } = await caixa(campo)
  await page.mouse.move(x + 60, y + 20)
  await page.mouse.down()
  await page.mouse.move(40, y + 20, { steps: 4 })
  await page.mouse.up()
  await expect(janela).toBeVisible()
  await expect(campo).toHaveValue('Padaria Aurora')

  await page.mouse.click(40, y + 20)
  await expect(janela).toBeHidden()
})

test('importa a fatura com o botão ao lado das compras', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('link', { name: 'Importar fatura' }).click()
  await escolherArquivo(page, 'fatura.xlsx', planilha)
  const botao = page.getByRole('button', { name: /^Importar \d+ compras$/ })
  const [acao, lista] = [
    await caixa(botao),
    await caixa(page.getByRole('heading', { name: 'Compras novas' })),
  ]
  expect(lista.x).toBeGreaterThan(acao.x + acao.width)
  // Em uma janela baixa, o botão continua à vista até o fim da lista.
  await page.setViewportSize({ width: 1440, height: 480 })
  await page.getByText('Cancelamento de Compra').scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, 2000)
  await expect(botao).toBeInViewport()
  await botao.click()

  // A lista de gastos não tem tela própria aqui: ela está ao lado do total.
  await expect(page.getByRole('heading', { name: 'Onde gastei', exact: true })).toBeVisible()
  expect(page.url()).not.toContain('gastos')
})
