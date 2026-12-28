import { expect, test } from '@playwright/test'
import { duasColunas, emLista, emPdf, planilha } from '../tests/faturas.ts'
import { anotar, criarConta, emailDe, entrar, escolherArquivo, HOJE, total } from './ajuda.ts'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(HOJE)
})

test('senha errada explica o que houve', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('E-mail').fill(emailDe())
  await page.getByLabel('Senha').fill('outra')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.')
})

test('conta fixa, pagamento e valor de um mês só', async ({ page }) => {
  await entrar(page, emailDe())
  await criarConta(page, 'Aluguel', '1.350,00', '10')
  await expect(total(page)).toHaveText(/1\.350,00/)
  await expect(page.getByText('Vence em 10/02')).toBeVisible()

  await page.getByRole('button', { name: 'Paguei Aluguel' }).click()
  await expect(page.getByText('Paga em 14/01')).toBeVisible()
  await expect(page.getByText('Tudo pago')).toBeVisible()
  await page.getByRole('button', { name: 'Paguei Aluguel' }).click()
  await expect(page.getByText('Falta R$ 1.350,00')).toBeVisible()

  await page.getByRole('button', { name: /^Aluguel/ }).click()
  await page.getByLabel('Valor em janeiro').fill('1400,00')
  await page.getByRole('button', { name: 'Salvar valor' }).click()
  await expect(total(page)).toHaveText(/1\.400,00/)
  await page.getByRole('link', { name: 'Ir para fevereiro' }).click()
  await expect(total(page)).toHaveText(/1\.350,00/)
})

test('entradas: salário, extra e a parte separada, que vira conta', async ({ page }) => {
  await entrar(page, emailDe())
  await criarConta(page, 'Aluguel', '1.000,00', '20')
  await page.getByRole('link', { name: 'Entradas' }).click()
  await expect(page.getByRole('heading', { name: 'Já recebi em janeiro' })).toBeVisible()
  await expect(page.getByText('Gastei a mais')).toBeVisible()

  await page.getByRole('button', { name: 'Escolher quanto' }).click()
  await page.getByLabel('Para quê').fill('Reserva')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('10% de cada entrada vai para Reserva.')).toBeVisible()

  await page.getByRole('button', { name: 'Adicionar entrada' }).click()
  await page.getByLabel('Nome').fill('Salário')
  await page.getByLabel('Valor por mês').fill('3.000,00')
  await page.getByLabel('Cai no dia').fill('14')
  await page.getByRole('button', { name: 'Salvar entrada' }).click()
  await expect(page.getByText('Cai hoje')).toBeVisible()
  await expect(page.getByText(/Falta receber R\$\s3\.000,00/)).toBeVisible()

  await page.getByRole('button', { name: 'Adicionar entrada' }).click()
  await page.getByLabel('Só em janeiro').check()
  await page.getByLabel('Nome').fill('Venda da bicicleta')
  await page.getByLabel('Valor', { exact: true }).fill('200,00')
  await expect(page.getByLabel('Cai no dia')).toHaveValue('14')
  await expect(page.getByLabel('Já recebi')).toBeChecked()
  await page.getByRole('button', { name: 'Salvar entrada' }).click()
  await expect(total(page)).toHaveText(/^R\$\s200,00$/)

  // Na tela do mês, o que já era para ter caído espera um toque.
  await page.getByRole('link', { name: 'Voltar' }).click()
  await expect(total(page)).toHaveText(/1\.020,00/)
  await page.getByRole('button', { name: 'Recebi Salário' }).click()
  await expect(page.getByRole('heading', { name: 'Já recebeu?' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Paguei Reserva: Salário' })).toBeVisible()
  await expect(total(page)).toHaveText(/1\.320,00/)

  // Caiu menos que o previsto: a parte separada acompanha.
  await page.getByRole('link', { name: 'Entradas' }).click()
  await page.getByRole('button', { name: /^Salário/ }).click()
  await page.getByLabel('Valor em janeiro').fill('2.000,00')
  await page.getByRole('button', { name: 'Salvar valor' }).click()
  await expect(total(page)).toHaveText(/2\.200,00/)
  await expect(page.locator('dd')).toHaveText([/1\.220,00/, /980,00/])
  await page.getByRole('button', { name: 'Recebi Salário' }).click()
  await expect(page.locator('dd')).toHaveText([/1\.020,00/, /820,00/])

  await page.goto('/#/2027-02/entradas')
  await expect(page.getByRole('button', { name: 'Recebi Salário' })).toBeVisible()
  await expect(page.getByText('Venda da bicicleta')).toBeHidden()
})

test('a cor da conta aparece na lista e pode ser tirada', async ({ page }) => {
  await entrar(page, emailDe())
  await criarConta(page, 'Fatura do Sol', '10,00', '20')
  const selo = page.locator('.lista .selo')
  await expect(selo).toHaveText('S')
  const escolher = async (cor: string) => {
    await page.getByRole('button', { name: /^Fatura do Sol/ }).click()
    await page.getByRole('button', { name: 'Editar a conta em todos os meses' }).click()
    await page.getByRole('radio', { name: cor }).check()
    await page.getByRole('button', { name: 'Salvar conta' }).click()
  }
  await escolher('laranja')
  await expect(selo).toHaveCSS('background-color', 'rgb(245, 124, 31)')
  await page.reload()
  await expect(selo).toHaveAttribute('data-cor', 'laranja')
  await escolher('sem cor')
  await expect(selo).not.toHaveAttribute('data-cor')
})

test('no começo do mês, avisa o que falta pagar do mês que passou', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('link', { name: 'Ir para dezembro' }).click()
  await page.getByRole('button', { name: 'Adicionar conta' }).click()
  await page.getByLabel('Nome').fill('Aluguel')
  await page.getByLabel('Valor por mês').pressSequentially('135000')
  await expect(page.getByLabel('Valor por mês')).toHaveValue(/^R\$\s1\.350,00$/)
  await page.getByLabel('Vence no dia').fill('10')
  await expect(page.getByText('vence em 10/01.')).toBeVisible()
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  await expect(page.getByText('Venceu em 10/01')).toBeVisible()

  await page.getByRole('link', { name: 'Ir para janeiro' }).click()
  await page.getByRole('link', { name: /^Falta pagar R\$\s1\.350,00 de dezembro/ }).click()
  await page.getByRole('button', { name: 'Paguei Aluguel' }).click()
  await expect(page.getByText('Tudo pago')).toBeVisible()
  await page.getByRole('link', { name: 'Ir para janeiro' }).click()
  await expect(total(page)).toHaveText(/1\.350,00/)
  await expect(page.getByRole('link', { name: /^Falta pagar/ })).toBeHidden()
})

test('"Todos" junta compras e contas fixas, com o mesmo total da tela do mês', async ({ page }) => {
  await entrar(page, emailDe())
  await criarConta(page, 'Aluguel', '1.350,00', '10')
  await anotar(page, '50,00', 'Padaria Aurora')
  await expect(total(page)).toHaveText(/1\.400,00/)

  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await expect(page.getByRole('radio', { name: 'Todos' })).toBeChecked()
  await expect(total(page)).toHaveText(/1\.400,00/)
  await expect(page.locator('.lista li')).toHaveText([/^Padaria Aurora/, /^Aluguel/])

  await page.getByRole('button', { name: /^Aluguel/ }).click()
  await page.getByLabel('Valor em janeiro').fill('1.450,00')
  await page.getByRole('button', { name: 'Salvar valor' }).click()
  await expect(total(page)).toHaveText(/1\.500,00/)

  await page.getByRole('searchbox').fill('aluguel')
  await expect(total(page)).toHaveText(/1\.450,00/)
  await page.getByRole('searchbox').fill('')
  await page.getByRole('radio', { name: 'Por loja' }).check()
  await expect(total(page)).toHaveText(/50,00/)
})

test('parcelamento mostra a parcela e termina no mês certo', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('button', { name: 'Adicionar conta' }).click()
  await page.getByLabel('Nome').fill('Curso')
  await page.getByLabel('Valor por mês').fill('200,00')
  await page.getByLabel('Vence no dia').fill('20')
  await page.getByLabel('É um parcelamento').check()
  await page.getByLabel('Parcela de janeiro').fill('5')
  await page.getByLabel('Total de parcelas').fill('6')
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  await expect(page.getByText('5 de 6')).toBeVisible()
  await page.getByRole('link', { name: 'Ir para fevereiro' }).click()
  await expect(page.getByText('6 de 6')).toBeVisible()
  await page.getByRole('link', { name: 'Ir para março' }).click()
  await expect(page.getByRole('button', { name: /^Curso/ })).toBeHidden()
})

test('gasto manual entra no total, no limite e no detalhe', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('link', { name: 'Escolher o limite' }).click()
  await page.getByLabel('Limite do dia a dia, por mês').fill('100,00')
  await page.getByText('Categorias', { exact: true }).click()
  await page.getByLabel('Comida fora').fill('Lanches')
  await page.getByRole('button', { name: 'Salvar ajustes' }).click()
  await expect(page.getByText('Dentro do limite no dia a dia')).toBeVisible()

  await anotar(page, '85,50', 'Padaria Aurora')
  await expect(total(page)).toHaveText(/85,50/)
  await expect(page.getByText('Perto do limite no dia a dia')).toBeVisible()

  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await page.getByRole('radio', { name: 'Por dia' }).check()
  await expect(page.getByRole('heading', { name: 'quinta-feira, 14' })).toBeVisible()
  await page.getByRole('radio', { name: 'Por categoria' }).check()
  await page.locator('summary', { hasText: 'Lanches' }).click()
  await page.getByRole('button', { name: /Padaria Aurora/ }).click()
  await page.getByRole('button', { name: 'Apagar gasto' }).click()
  await expect(page.getByText('Nenhum gasto anotado neste mês.')).toBeVisible()
})

test('com a janela aberta, arrastar não move a página de trás', async ({ page, browserName }) => {
  await page.goto('/?demo')
  const janela = page.getByRole('dialog')
  const conteudo = janela.locator('.folha-conteudo')
  const descida = () => page.evaluate(() => Math.round(scrollY))
  // Onde a página de trás está na tela, com ou sem a trava.
  const lugar = async () => Math.round((await page.locator('main').boundingBox())?.y ?? 0)

  await expect(page.getByRole('button', { name: 'Anotar gasto' })).toBeVisible()
  await page.evaluate(() => scrollTo(0, 240))
  await expect.poll(descida).toBe(240)
  const antes = await lugar()

  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await janela.getByLabel('Dividir com alguém').check()
  await janela.getByRole('radio', { name: 'Lazer' }).check()
  await conteudo.evaluate((e) => e.scrollTo(0, e.scrollHeight))
  const fim = await conteudo.evaluate((e) => Math.round(e.scrollTop))
  expect(fim).toBeGreaterThan(0)
  expect(await lugar()).toBe(antes)
  // No app instalado, o iPhone rola a página mesmo com overflow: hidden. Só não rola o que cabe.
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
  ).toBeLessThanOrEqual(0)

  // Só o Chrome deixa o teste arrastar o dedo.
  if (browserName === 'chromium') {
    const dedo = await page.context().newCDPSession(page)
    const arrastar = (yDistance: number) =>
      dedo.send('Input.synthesizeScrollGesture', {
        x: 200,
        y: 500,
        yDistance,
        gestureSourceType: 'touch',
      })
    await arrastar(-300)
    await arrastar(150)
    // A posição chega à página depois do gesto. Só então dá para saber quem rolou.
    await expect.poll(() => conteudo.evaluate((e) => Math.round(e.scrollTop))).toBeLessThan(fim)
    expect(await lugar()).toBe(antes)
  }

  await janela.getByRole('button', { name: 'Fechar' }).click()
  await expect(janela).toBeHidden()
  expect(await descida()).toBe(240)
  expect(await lugar()).toBe(antes)
})

test('sem internet abre, anota e envia depois', async ({ page, context, browser }) => {
  const email = emailDe()
  await entrar(page, email)
  await anotar(page, '10,00', 'Antes')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(total(page)).toHaveText(/10,00/)

  await context.setOffline(true)
  await page.reload()
  await expect(total(page)).toHaveText(/10,00/)
  await anotar(page, '7,25', 'Sem sinal')
  await expect(total(page)).toHaveText(/17,25/)
  await expect(page.getByText('Sem internet. 1 mudança será enviada depois.')).toBeVisible()

  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByRole('status')).toBeHidden()

  const outro = await browser.newPage()
  await outro.clock.setFixedTime(HOJE)
  await entrar(outro, email)
  await expect(total(outro)).toHaveText(/17,25/)
  await outro.close()
})

test('a demonstração abre sem conta', async ({ page }) => {
  const erros: string[] = []
  page.on('console', (mensagem) => mensagem.type() === 'error' && erros.push(mensagem.text()))
  await page.goto('/?demo')
  await expect(page.getByText('Demonstração com dados inventados.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Paguei Energia' })).toBeVisible()
  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await expect(page.getByText('Posto Horizonte')).toBeVisible()
  expect(erros).toEqual([])
})

test('importa o Excel sem repetir o que já foi anotado', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('button', { name: 'Adicionar conta' }).click()
  await page.getByRole('radio', { name: 'Fatura do cartão' }).check()
  await page.getByLabel('Nome').fill('Cartão')
  await page.getByLabel('Vence no dia').fill('7')
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  for (const [valor, loja, data] of [
    ['18,50', 'Padoca', '2027-01-13'],
    ['99,00', 'Engano', '2027-01-08'],
  ] as const) {
    await page.getByRole('button', { name: 'Anotar gasto' }).click()
    await page.getByLabel('Valor').fill(valor)
    await page.getByLabel('Onde foi').fill(loja)
    await page.getByRole('radio', { name: 'Cartão' }).check()
    await page.getByLabel('Data').fill(data)
    await page.getByRole('button', { name: 'Salvar gasto' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }

  await page.getByRole('link', { name: 'Importar fatura' }).click()
  await escolherArquivo(page, 'fatura.xlsx', planilha)
  await expect(page.getByRole('heading', { name: 'Fatura de janeiro' })).toBeVisible()
  await expect(page.getByText('1 de 7')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Cartão' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Engano' }).check()
  await page.getByLabel('Categoria de Praca 2').selectOption('Nova categoria…')
  await page.getByLabel('Nome', { exact: true }).fill('Viagem')
  await page.getByRole('button', { name: 'Criar categoria' }).click()
  await expect(page.getByLabel('Categoria de Praca 2')).toHaveValue('Viagem')
  await page.getByRole('button', { name: 'Importar 6 compras' }).click()

  await expect(page.getByRole('heading', { name: 'Cartão em janeiro' })).toBeVisible()
  await expect(page.getByText('7 compras')).toBeVisible()
  // 505,80 da fatura. O pagamento de 400,00 quitou a anterior e não é gasto.
  await expect(total(page)).toHaveText(/505,80/)
  await expect(page.getByText('16/10')).toBeHidden()
  await expect(page.getByText('01/01 · Outros · parcela 4 de 10')).toBeVisible()
  await expect(page.getByText('09/01 · Viagem')).toHaveCount(2)
  await expect(page.getByText('Engano')).toBeHidden()
  await page.getByRole('link', { name: 'Voltar' }).click()
  await expect(page.getByText('Falta R$ 505,80')).toBeVisible()

  await page.getByRole('link', { name: /^Cartão.*Ver compras/ }).click()
  await page.getByRole('link', { name: 'Importar de novo' }).click()
  await escolherArquivo(page, 'fatura.xlsx', planilha)
  await expect(page.getByText('7 de 7')).toBeVisible()
  await expect(page.getByText('Todas as compras desta fatura já estão anotadas.')).toBeVisible()
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(total(page)).toHaveText(/505,80/)

  // Uma compra depois do arquivo soma na fatura, e importar de novo não a perde.
  await page.getByRole('link', { name: 'Voltar' }).click()
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await page.getByLabel('Valor').fill('10,00')
  await page.getByRole('radio', { name: 'Cartão' }).check()
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByText('Falta R$ 515,80')).toBeVisible()
  await page.getByRole('link', { name: 'Importar fatura' }).click()
  await escolherArquivo(page, 'fatura.xlsx', planilha)
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(total(page)).toHaveText(/515,80/)
  await expect(page.getByText('8 compras')).toBeVisible()
})

test('a compra no cartão aparece na fatura antes de importar', async ({ page }) => {
  await entrar(page, emailDe())
  for (const nome of ['Fatura do Água', 'Fatura do Sol']) {
    await page.getByRole('button', { name: 'Adicionar conta' }).click()
    await page.getByRole('radio', { name: 'Fatura do cartão' }).check()
    await page.getByLabel('Nome').fill(nome)
    await page.getByLabel('Vence no dia').fill('7')
    await page.getByRole('button', { name: 'Salvar conta' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await expect(page.getByRole('radio', { name: 'Água' })).toBeHidden()
  await page.getByLabel('Valor').fill('12,40')
  await page.getByLabel('Onde foi').fill('Farmácia Vida')
  await page.getByRole('radio', { name: 'Cartão' }).check()
  // Com dois cartões, o app não adivinha.
  await expect(page.getByRole('radio', { name: 'Não sei' })).toBeChecked()
  await page.getByRole('radio', { name: 'Água' }).check()
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByText('Falta R$ 12,40')).toBeVisible()

  await page.getByRole('link', { name: /^Fatura do Água/ }).click()
  await expect(total(page)).toHaveText(/12,40/)
  await expect(page.getByText('1 compra que ainda não veio no arquivo')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Importar fatura' })).toBeVisible()

  // O valor digitado é o total, e não mais uma parcela dele.
  await page.getByRole('button', { name: 'Mudar o valor' }).click()
  await page.getByLabel('Valor em janeiro').fill('30,00')
  await page.getByRole('button', { name: 'Salvar valor' }).click()
  await expect(total(page)).toHaveText(/30,00/)

  await page.getByRole('button', { name: 'Farmácia Vida' }).click()
  await page.getByRole('radio', { name: 'Sol' }).check()
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByText('Nenhuma compra ainda')).toBeVisible()
  await expect(total(page)).toHaveText(/17,60/)
  await page.getByRole('link', { name: 'Voltar' }).click()
  await page.getByRole('link', { name: /^Fatura do Sol/ }).click()
  await expect(page.getByRole('button', { name: 'Farmácia Vida' })).toBeVisible()
})

test('gasto dividido: a fatura mostra tudo, o mês só a minha parte', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await page.getByLabel('Valor').fill('200,01')
  await page.getByLabel('Onde foi').fill('Presente')
  await page.getByRole('checkbox', { name: 'Dividir com alguém' }).check()
  await expect(page.getByLabel('Minha parte')).toHaveValue(/100,01/)
  await page.getByLabel('Com quem').fill('Bia')
  await page.getByRole('button', { name: 'Salvar gasto' }).click()

  await expect(total(page)).toHaveText(/100,01/)
  const devolver = page.getByRole('region', { name: 'Vão me devolver' })
  await expect(devolver).toContainText('Bia · 14/01')
  await expect(devolver.locator('header')).toContainText('100,00')
  await devolver.getByRole('button', { name: 'Recebi Presente' }).click()
  await expect(devolver.locator('header')).toContainText('Tudo devolvido')
  // Um toque errado se desfaz ali mesmo.
  await devolver.getByRole('button', { name: 'Recebi Presente' }).click()
  await expect(devolver.locator('header')).toContainText('100,00')

  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await expect(page.getByText(/minha parte de R\$\s200,01/)).toBeVisible()
  await page.getByRole('button', { name: /^Presente/ }).click()
  await page.getByLabel('Minha parte').fill('300,00')
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByRole('alert')).toContainText('não pode ser maior')
  await page.getByRole('checkbox', { name: 'Dividir com alguém' }).uncheck()
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(total(page)).toHaveText(/200,01/)
})

test('categoria nova: criada no gasto, usada na loja e apagada nos ajustes', async ({ page }) => {
  await entrar(page, emailDe())
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await page.getByLabel('Valor').fill('120,00')
  await page.getByLabel('Onde foi').fill('Loja Sol')
  await page.getByRole('radio', { name: 'Nova categoria' }).check()
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByLabel('Nome da nova categoria')).toBeFocused()
  await page.getByLabel('Nome da nova categoria').fill('Roupas')
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  // Na próxima compra na mesma loja, ela já vem marcada.
  await page.getByRole('button', { name: 'Anotar gasto' }).click()
  await page.getByLabel('Onde foi').fill('Loja Sol')
  await expect(page.getByRole('radio', { name: 'Roupas' })).toBeChecked()
  await page.getByRole('button', { name: 'Fechar' }).click()

  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByText('Categorias', { exact: true }).click()
  await page.getByLabel('Roupas').fill('Vestuário')
  await page.getByLabel('Nova categoria').fill('Escola')
  await page.getByRole('button', { name: 'Salvar ajustes' }).click()
  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await expect(page.getByText('14/01 · Vestuário')).toBeVisible()

  await page.goto('/#/ajustes')
  await page.getByText('Categorias', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Apagar Escola' })).toBeVisible()
  await page.getByRole('button', { name: 'Apagar Vestuário' }).click()
  await page.getByRole('button', { name: 'Apagar categoria' }).click()
  await expect(page.getByLabel('Roupas')).toBeHidden()
  await page.goto('/#/2027-01/gastos')
  await expect(page.getByText('14/01 · Outros')).toBeVisible()
})

test('a fatura e a comparação de meses na demonstração', async ({ page }) => {
  await page.goto('/?demo')
  await page.getByRole('link', { name: /^Fatura do cartão/ }).click()
  await expect(page.getByText('Minha parte', { exact: true })).toBeVisible()
  await expect(page.getByText(/minha parte: R\$\s90,00/)).toBeVisible()
  await expect(page.getByText(/É normal|Faltam/)).toBeHidden()
  await page.getByRole('link', { name: 'Voltar' }).click()

  await page.getByRole('link', { name: 'Comparar meses' }).click()
  await expect(page.getByRole('heading', { name: 'Até agora, em janeiro' })).toBeVisible()
  await expect(page.locator('.area button')).toHaveCount(12)
  await page.getByRole('button', { name: /^setembro de 2026/ }).click()
  await expect(page.getByRole('heading', { name: 'Gastei em setembro de 2026' })).toBeVisible()
  await expect(total(page)).toHaveText(/4\.105,60/)
  await expect(page.getByText(/acima da média\.$/)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Ver onde gastei/ })).toBeHidden()
  await page.getByRole('button', { name: /^dezembro de 2026/ }).click()
  await page.getByRole('link', { name: 'Ver onde gastei em dezembro de 2026' }).click()
  await expect(page.getByRole('heading', { name: /^Onde gastei em dezembro/ })).toBeVisible()

  // Um mês anterior ao app mostra o total guardado, e não zero.
  await page.goto('/?demo#/2026-09')
  await expect(total(page)).toHaveText(/4\.105,60/)
  await expect(page.getByRole('heading', { name: 'Contas do mês' })).toBeHidden()
})

test('importa os dois formatos de PDF e explica um arquivo errado', async ({ page }) => {
  await page.goto('/?demo#/importar')
  await escolherArquivo(page, 'foto.pdf', Buffer.from('%PDF-1.4 quebrado'))
  await expect(page.getByRole('alert')).toContainText('Não reconheci esta fatura')

  await escolherArquivo(page, 'fatura.pdf', emPdf(duasColunas))
  await expect(page.getByRole('heading', { name: /^Fatura de dezembro/ })).toBeVisible()
  await expect(page.getByText('0 de 4')).toBeVisible()
  await expect(page.getByText('Moveis Lua')).toBeVisible()
  await expect(page.getByRole('alert')).toBeHidden()

  await page.getByRole('button', { name: 'Escolher outro arquivo' }).click()
  await escolherArquivo(page, 'fatura.pdf', emPdf(emLista))
  await page.getByRole('button', { name: 'Importar 3 compras' }).click()
  await expect(page.getByText('Curso Rio')).toBeVisible()
})

test('a compra que o iPhone envia entra sozinha, e a duvidosa espera', async ({
  page,
  request,
}) => {
  await entrar(page, emailDe())
  await page.getByRole('button', { name: 'Adicionar conta' }).click()
  await page.getByRole('radio', { name: 'Fatura do cartão' }).check()
  await page.getByLabel('Nome').fill('Fatura do Água')
  await page.getByLabel('Vence no dia').fill('7')
  await page.getByRole('button', { name: 'Salvar conta' }).click()
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('link', { name: 'Configurar' }).click()
  await expect(page.getByText('Ainda não configurada.')).toBeVisible()
  await page.getByRole('button', { name: 'Criar chave' }).click()
  const chave = await page.locator('.chave').innerText()
  await expect(page.getByText('Esperando a primeira compra.')).toBeVisible()

  // O mesmo pedido que o atalho faz: sem login, só com a chave.
  const enviar = (p_chave: string, p_texto: string) =>
    request.post('http://localhost:4191/rest/v1/rpc/anotar', { data: { p_chave, p_texto } })
  expect((await enviar('outra', 'R$ 23,45 em Padaria Aurora')).status()).toBe(403)
  const compra = 'R$ 23,45 em Padaria Aurora no cartão Agua Visa'
  expect((await enviar(chave, compra)).ok()).toBe(true)
  expect((await enviar(chave, 'Compra de R$ 60,00 em análise na LOJA SOL')).ok()).toBe(true)

  // A hora da compra é a do servidor, que não segue o relógio do teste.
  await page.clock.setFixedTime(new Date())
  await page.goto('/')
  await expect(total(page)).toHaveText(/23,45/)
  await page.getByRole('link', { name: 'Ver onde gastei' }).click()
  await page.getByRole('button', { name: /^Padaria Aurora/ }).click()
  await expect(page.getByRole('radio', { name: 'Água' })).toBeChecked()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await page.getByRole('link', { name: 'Voltar' }).click()
  await page.getByRole('button', { name: /em análise na LOJA SOL/ }).click()
  await expect(page.getByLabel('Valor')).toHaveValue(/60,00/)
  await expect(page.getByRole('radio', { name: 'Cartão' })).toBeChecked()
  await page.getByLabel('Onde foi').fill('Loja Sol')
  await page.getByRole('button', { name: 'Salvar gasto' }).click()
  await expect(page.getByRole('heading', { name: 'Para conferir' })).toBeHidden()
  await expect(total(page)).toHaveText(/83,45/)

  // O teste do atalho chega sem valor nem loja, e dá para apagar.
  expect((await enviar(chave, ' em ')).ok()).toBe(true)
  await page.reload()
  await page.getByRole('button', { name: /Aviso sem valor nem loja.*Conferir/ }).click()
  await page.getByRole('button', { name: 'Não é um gasto' }).click()
  await expect(page.getByRole('heading', { name: 'Para conferir' })).toBeHidden()

  // Depois de sincronizar de novo, nada volta nem se repete.
  await page.reload()
  await expect(total(page)).toHaveText(/83,45/)
  await expect(page.getByRole('heading', { name: 'Para conferir' })).toBeHidden()

  await page.goto('/#/automacao')
  await expect(page.getByText('Última compra recebida em')).toBeVisible()
  await expect(page.locator('.chave')).toBeHidden()
  await page.getByRole('button', { name: 'Trocar a chave' }).click()
  await page.getByRole('button', { name: 'Trocar', exact: true }).click()
  await expect(page.locator('.chave')).toBeVisible()
  expect((await enviar(chave, 'R$ 1,00 em X')).status()).toBe(403)
})

/** Os navegadores de teste não têm serviço de entrega. O resto é de verdade. */
const comEntrega = (permissao: 'granted' | 'denied') => {
  let atual = 'default'
  let inscricao: object | null = null
  Object.assign(window, { PushManager: class {} })
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: {
      get permission() {
        return atual
      },
      requestPermission: async () => {
        atual = permissao
        return permissao
      },
    },
  })
  Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
    configurable: true,
    value: {
      getSubscription: async () => inscricao,
      subscribe: async ({ applicationServerKey }: PushSubscriptionOptionsInit) => {
        if (String(applicationServerKey).length !== 87) throw new Error('Chave inválida')
        const endpoint = `https://web.push.apple.com/${crypto.randomUUID()}`
        const p256dh =
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
        inscricao = {
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh, auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }),
          unsubscribe: async () => {
            inscricao = null
            return true
          },
        }
        return inscricao
      },
    },
  })
}

test('avisos: liga, testa, escolhe os tipos e desliga', async ({ page }) => {
  await page.addInitScript(comEntrega, 'granted' as const)
  await entrar(page, emailDe())
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Ligar avisos' }).click()
  await expect(page.getByText('Ligados neste aparelho.')).toBeVisible()
  await expect(page.getByRole('alert')).toBeHidden()
  await page.getByRole('button', { name: 'Enviar um teste' }).click()
  await expect(page.getByRole('button', { name: 'Teste enviado' })).toBeVisible()

  const contas = page.getByRole('checkbox', { name: /^Contas a pagar/ })
  const limite = page.getByRole('checkbox', { name: /^Limite do dia a dia/ })
  await expect(contas).toBeChecked()
  await limite.click()
  await expect(limite).not.toBeChecked()
  // Salvar os outros ajustes não mexe nos avisos.
  await page.getByLabel('Limite do dia a dia, por mês').fill('100,00')
  await page.getByRole('button', { name: 'Salvar ajustes' }).click()
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await expect(page.getByText('Uma vez em 80% e outra em 100%.')).toBeVisible()
  await expect(contas).toBeChecked()
  await expect(limite).not.toBeChecked()

  await page.getByRole('button', { name: 'Desligar neste aparelho' }).click()
  await expect(page.getByRole('button', { name: 'Ligar avisos' })).toBeVisible()
})

test('avisos: explica quando estão bloqueados e some na demonstração', async ({ page }) => {
  await page.addInitScript(comEntrega, 'denied' as const)
  await entrar(page, emailDe())
  await page.getByRole('link', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Ligar avisos' }).click()
  await expect(page.getByText('Os avisos do Gastei estão bloqueados.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ligar avisos' })).toBeHidden()

  await page.goto('/?demo#/ajustes')
  await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Avisos' })).toBeHidden()
})

/** Roda no service worker. Fora de um toque de verdade, ele não pode focar a janela. */
const TOCAR_NO_AVISO = `(async () => {
  WindowClient.prototype.focus = async function () { return this }
  const [notification] = await registration.getNotifications()
  dispatchEvent(new NotificationEvent('notificationclick', { notification }))
})()`

test('o aviso aparece com o app fechado, e o toque abre o mês da conta', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Só o Chrome deixa simular a chegada de um aviso')
  await context.grantPermissions(['notifications'])
  const chrome = await context.newCDPSession(page)
  const registro = new Promise<string>((achar) => {
    chrome.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      if (registrations[0]) achar(registrations[0].registrationId)
    })
  })
  await chrome.send('ServiceWorker.enable')
  await entrar(page, emailDe())
  await page.evaluate(() => navigator.serviceWorker.ready)
  await chrome.send('ServiceWorker.deliverPushMessage', {
    origin: new URL(page.url()).origin,
    registrationId: await registro,
    data: JSON.stringify({
      titulo: 'Aluguel vence hoje',
      texto: 'R$ 1.350,00',
      abrir: '/#/2026-12',
    }),
  })
  const naTela = () =>
    page.evaluate(async () => {
      const avisos = await (await navigator.serviceWorker.ready).getNotifications()
      return avisos.map(({ title, body }) => `${title}: ${body}`)
    })
  await expect.poll(naTela).toEqual(['Aluguel vence hoje: R$ 1.350,00'])

  await context.serviceWorkers()[0]?.evaluate(TOCAR_NO_AVISO)
  await expect(page.getByRole('heading', { name: 'Já gastei em dezembro' })).toBeVisible()
  await expect.poll(naTela).toEqual([])
})
