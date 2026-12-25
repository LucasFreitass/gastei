import type { Conta, ContaDoMes, Gasto } from '../src/dominio/tipos.ts'

export function gasto(dados: Partial<Gasto> = {}): Gasto {
  return {
    id: crypto.randomUUID(),
    data: '2027-01-10',
    loja: 'Loja',
    valor: 1000,
    categoria: 'Outros',
    origem: 'automacao',
    meio: 'cartao',
    parcela: null,
    fatura: null,
    divisao: null,
    ...dados,
  }
}

export function conta(dados: Partial<Conta> = {}): Conta {
  return {
    id: crypto.randomUUID(),
    nome: 'Aluguel',
    tipo: 'fixa',
    valor: 100000,
    dia: 10,
    desde: '2027-01',
    ate: null,
    parcelas: null,
    cor: null,
    ...dados,
  }
}

export function contaDoMes(dados: Partial<ContaDoMes> = {}): ContaDoMes {
  return {
    id: crypto.randomUUID(),
    nome: 'Aluguel',
    tipo: 'fixa',
    valor: 100000,
    vencimento: '2027-01-10',
    pagaEm: null,
    parcela: null,
    cor: null,
    ...dados,
  }
}
