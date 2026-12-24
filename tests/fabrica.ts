import type { Gasto } from '../src/dominio/tipos.ts'

let proximo = 0

export function gasto(dados: Partial<Gasto> = {}): Gasto {
  proximo += 1
  return {
    id: `gasto-${proximo}`,
    data: '2027-01-10',
    loja: 'Loja',
    valor: 1000,
    categoria: 'Outros',
    origem: 'automacao',
    meio: 'cartao',
    ...dados,
  }
}
