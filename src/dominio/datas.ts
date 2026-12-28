import type { Data, Mes } from './tipos.ts'

const doisDigitos = (numero: number) => String(numero).padStart(2, '0')

/** O dia de hoje no fuso do aparelho. */
export function diaDeHoje(agora = new Date()): Data {
  const mes = doisDigitos(agora.getMonth() + 1)
  return `${agora.getFullYear()}-${mes}-${doisDigitos(agora.getDate())}`
}

export const mesDe = (data: Data): Mes => data.slice(0, 7)

export const ehMes = (texto: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(texto)

function partes(mes: Mes): [ano: number, mes: number] {
  return [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))]
}

export function somarMeses(mes: Mes, quantos: number): Mes {
  const [ano, numero] = partes(mes)
  const total = ano * 12 + (numero - 1) + quantos
  return `${Math.floor(total / 12)}-${doisDigitos((total % 12) + 1)}`
}

const UM_DIA = 24 * 60 * 60 * 1000

/** Quantos dias vão de uma data até a outra. */
export const diasEntre = (de: Data, ate: Data): number =>
  (Date.parse(ate) - Date.parse(de)) / UM_DIA

/** Quantos meses vão de um mês até o outro. */
export function mesesEntre(de: Mes, ate: Mes): number {
  const [anoDe, mesInicial] = partes(de)
  const [anoAte, mesFinal] = partes(ate)
  return (anoAte - anoDe) * 12 + (mesFinal - mesInicial)
}

export function diasNoMes(mes: Mes): number {
  const [ano, numero] = partes(mes)
  return new Date(Date.UTC(ano, numero, 0)).getUTCDate()
}

export function diaSeguinte(data: Data): Data {
  const dia = new Date(`${data}T00:00:00Z`)
  dia.setUTCDate(dia.getUTCDate() + 1)
  return dia.toISOString().slice(0, 10)
}

/** O dia no mês. Dia 31 em um mês mais curto vira o último dia. */
export function dataNoMes(mes: Mes, dia: number): Data {
  return `${mes}-${doisDigitos(Math.min(dia, diasNoMes(mes)))}`
}

/** Quanto do mês já passou, de 0 a 1, contando o dia de hoje. */
export function parteDoMes(hoje: Data): number {
  return Number(hoje.slice(8, 10)) / diasNoMes(mesDe(hoje))
}

const escrever = (opcoes: Intl.DateTimeFormatOptions) => {
  const formato = new Intl.DateTimeFormat('pt-BR', { ...opcoes, timeZone: 'UTC' })
  return (data: Data) => formato.format(new Date(`${data}T00:00:00Z`))
}

const soMes = escrever({ month: 'long' })
const mesEAno = escrever({ month: 'long', year: 'numeric' })
const mesAbreviado = escrever({ month: 'short' })

/** "janeiro", ou "janeiro de 2028" quando não é o ano atual. */
export function nomeDoMes(mes: Mes, hoje: Data): string {
  return (mes.slice(0, 4) === hoje.slice(0, 4) ? soMes : mesEAno)(`${mes}-01`)
}

/** "jan". */
export const mesCurto = (mes: Mes): string => mesAbreviado(`${mes}-01`).replace('.', '')

/** "quinta-feira, 14". */
export const diaDaSemana = escrever({ weekday: 'long', day: 'numeric' })

/** "10/01, às 12:30", no fuso do aparelho. */
export function diaEHora(momento: string): string {
  const quando = new Date(momento)
  const hora = `${doisDigitos(quando.getHours())}:${doisDigitos(quando.getMinutes())}`
  return `${diaEMes(diaDeHoje(quando))}, às ${hora}`
}

export const diaEMes = (data: Data): string => `${data.slice(8, 10)}/${data.slice(5, 7)}`
