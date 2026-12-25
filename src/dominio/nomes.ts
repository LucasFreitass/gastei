/** Para comparar textos sem ligar para acentos nem maiúsculas. */
export const simplificar = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Palavras que se repetem nos nomes das contas e não ajudam a separar uma da outra. */
const GENERICAS = new Set(['fatura', 'cartao', 'conta', 'de', 'da', 'do'])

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
