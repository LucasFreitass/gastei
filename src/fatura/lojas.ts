import cidades from './cidades.txt?raw'

/** A fatura corta o nome da cidade neste tamanho. */
const MAIOR_CIDADE = 13
const MENOR_CIDADE = 3

const simplificar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()

let conhecidas: Set<string> | undefined

/** Cada município, também sem a última letra, que some quando tem acento. */
function lerCidades(): Set<string> {
  conhecidas ??= new Set(
    cidades
      .trim()
      .split('\n')
      .flatMap((nome) => (nome.length === MAIOR_CIDADE ? [nome, nome.slice(0, -1)] : [nome])),
  )
  return conhecidas
}

/** "POSTO AZULSAO PAULOBR" vira "POSTO AZUL": a cidade vem colada no nome. */
function tirarCidade(nome: string): string {
  if (!nome.endsWith('BR')) return nome.replace(/[A-Z]*\.COM[A-Z]{2}$/, '')
  const semPais = nome.slice(0, -2)
  for (let tamanho = MAIOR_CIDADE; tamanho >= MENOR_CIDADE; tamanho--) {
    if (tamanho >= semPais.length) continue
    if (lerCidades().has(simplificar(semPais.slice(-tamanho)))) return semPais.slice(0, -tamanho)
  }
  return nome
}

/** No PDF, a linha de baixo diz a cidade, e o nome traz só o começo dela. */
function tirarComecoDe(cidade: string, nome: string): string {
  const inteira = `${simplificar(cidade)}BR`
  for (let tamanho = inteira.length; tamanho >= MENOR_CIDADE; tamanho--) {
    const fim = inteira.slice(0, tamanho)
    if (nome.length > tamanho && simplificar(nome).endsWith(fim)) return nome.slice(0, -tamanho)
  }
  return nome
}

const PEQUENAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

const emTitulo = (nome: string) =>
  nome
    .toLowerCase()
    .replace(/(^|[\s*=-])(\p{L}+)/gu, (_, antes: string, palavra: string) =>
      antes === ' ' && PEQUENAS.has(palavra)
        ? antes + palavra
        : antes + palavra.charAt(0).toUpperCase() + palavra.slice(1),
    )

/** O nome da loja como uma pessoa escreveria, sem a cidade e sem gritar. */
export function limparLoja(nome: string, cidade?: string): string {
  const junto = nome.replace(/\s+/g, ' ').trim()
  const peloPdf = cidade ? tirarComecoDe(cidade, junto) : junto
  const semCidade = (peloPdf === junto ? tirarCidade(junto) : peloPdf).trim()
  const limpo = semCidade === semCidade.toUpperCase() ? emTitulo(semCidade) : semCidade
  return limpo.slice(0, 80)
}
