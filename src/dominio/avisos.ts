import { contasDoMes, mesQueFecha } from './contas.ts'
import { diaSeguinte, mesDe } from './datas.ts'
import { formatar } from './dinheiro.ts'
import { resumirMes } from './mes.ts'
import type { Ajustes, Conta, ContaDoMes, Data, Gasto, Registro } from './tipos.ts'

/** O que aparece na tela do aparelho. */
export interface Mensagem {
  titulo: string
  texto: string
  /** A tela que abre com um toque. */
  abrir: string
}

export interface AvisoPronto extends Mensagem {
  /** O que fica marcado como enviado. Um aviso só sai se alguma chave for nova. */
  chaves: string[]
}

interface Dados {
  contas: Conta[]
  registros: Registro[]
  gastos: Gasto[]
  ajustes: Ajustes
}

/** Um aviso por dia, com tudo o que vence hoje e amanhã e ainda não foi pago. */
export function avisoDeVencimento(dados: Dados, hoje: Data): AvisoPronto | null {
  const amanha = diaSeguinte(hoje)
  const meses = new Set([mesQueFecha(hoje), mesQueFecha(amanha)])
  const contas = [...meses]
    .flatMap((mes) => contasDoMes(dados.contas, dados.registros, mes, dados.gastos))
    .filter(({ vencimento, pagaEm }) => !pagaEm && (vencimento === hoje || vencimento === amanha))

  const [primeira] = contas
  if (!dados.ajustes.avisos.vencimento || !primeira) return null

  const quando = (conta: ContaDoMes) => (conta.vencimento === hoje ? 'hoje' : 'amanhã')
  const noMesmoDia = contas.every(({ vencimento }) => vencimento === primeira.vencimento)
  const aviso = { chaves: [`vencimento ${hoje}`], abrir: `/#/${mesQueFecha(primeira.vencimento)}` }

  if (contas.length === 1) {
    return {
      ...aviso,
      titulo: `${primeira.nome} vence ${quando(primeira)}`,
      texto: primeira.valor ? formatar(primeira.valor) : 'Toque para ver a conta.',
    }
  }
  return {
    ...aviso,
    titulo: `${contas.length} contas vencem ${noMesmoDia ? quando(primeira) : 'até amanhã'}`,
    texto: contas
      .map((conta) => {
        const linha = conta.valor ? `${conta.nome}, ${formatar(conta.valor)}` : conta.nome
        return noMesmoDia ? linha : `${quando(conta) === 'hoje' ? 'Hoje' : 'Amanhã'}: ${linha}`
      })
      .join('\n'),
  }
}

/** Avisa uma vez em 80% e uma em 100%. Mudar o limite recomeça a contagem. */
export function avisoDeLimite(dados: Dados, hoje: Data): AvisoPronto | null {
  const { limiteDiaADia: limite, avisos } = dados.ajustes
  if (!avisos.limite || limite === null) return null

  const mes = mesDe(hoje)
  const { diaADia, aviso } = resumirMes({
    mes,
    contas: [],
    gastos: dados.gastos,
    limiteDiaADia: limite,
  })
  if (aviso === 'tranquilo' || aviso === null) return null

  const chave = `limite ${mes} ${limite}`
  const gasto = `${formatar(diaADia)} de ${formatar(limite)} no dia a dia.`
  if (aviso === 'atencao') {
    return {
      chaves: [`${chave} 80`],
      titulo: `Você já usou ${Math.floor((diaADia / limite) * 100)}% do limite`,
      texto: `${gasto} Restam ${formatar(limite - diaADia)} até o fim do mês.`,
      abrir: '/#/',
    }
  }
  return {
    // Quem passou direto pelos 80% não precisa mais daquele aviso.
    chaves: [`${chave} 100`, `${chave} 80`],
    titulo: diaADia === limite ? 'O limite do mês acabou' : 'Você passou do limite do mês',
    texto: gasto,
    abrir: '/#/',
  }
}
