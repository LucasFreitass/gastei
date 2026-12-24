import type { Parcela } from '../dominio/tipos.ts'

/** Separa a parcela do fim do nome: "Loja - Parcela 3/4" ou "LOJA 03/04". */
export function separarParcela(titulo: string): { loja: string; parcela: Parcela | null } {
  const achado = /^(.+?)(?: - Parcela)? (\d{1,2})\/(\d{1,2})$/.exec(titulo.trim())
  if (!achado) return { loja: titulo.trim(), parcela: null }
  const [, loja = '', numero, total] = achado
  return { loja, parcela: { numero: Number(numero), total: Number(total) } }
}
