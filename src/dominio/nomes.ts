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
