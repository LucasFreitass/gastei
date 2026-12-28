/** Para comparar textos sem ligar para acentos nem maiúsculas. */
export const simplificar = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Palavras que se repetem nos nomes das contas e não ajudam a separar uma da outra. */
const GENERICAS = new Set(['fatura', 'cartao', 'conta', 'de', 'da', 'do'])

/** As palavras que separam um nome dos outros: "Fatura do Azul" dá só "azul". */
export const palavrasProprias = (nome: string): string[] =>
  simplificar(nome)
    .split(/[^a-z0-9]+/)
    .filter((palavra) => palavra && !GENERICAS.has(palavra))

/** O cartão de uma fatura: "Fatura do Azul" é o "Azul". Um nome genérico fica inteiro. */
export const nomeDoCartao = (fatura: string): string =>
  palavrasProprias(fatura).length > 0
    ? fatura.trim().replace(/^(fatura|cart[aã]o)\s+((d[aoe]\s+)?cart[aã]o\s+)?(d[aoe]\s+)?/i, '')
    : fatura

/** A letra que identifica a conta: "Fatura do Azul" é "A". */
export function inicial(nome: string): string {
  const palavras = nome.split(/\s+/).filter(Boolean)
  const propria = palavras.find((palavra) => !GENERICAS.has(simplificar(palavra)))
  return (propria ?? palavras[0] ?? '').charAt(0).toUpperCase()
}

const PEQUENAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/** "PADARIA DO BAIRRO" vira "Padaria do Bairro". */
export const emTitulo = (nome: string): string =>
  nome
    .toLowerCase()
    .replace(/(^|[\s*=-])(\p{L}+)/gu, (_, antes: string, palavra: string) =>
      antes === ' ' && PEQUENAS.has(palavra)
        ? antes + palavra
        : antes + palavra.charAt(0).toUpperCase() + palavra.slice(1),
    )
