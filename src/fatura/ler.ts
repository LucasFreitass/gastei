import type { Fatura } from '../dominio/tipos.ts'
import { ArquivoInvalido, naoReconhecido } from './arquivo.ts'
import { lerCsv } from './csv.ts'
import { lerPaginas } from './paginas.ts'
import { lerPlanilha } from './planilha.ts'

const EXCEL_ANTIGO = '\xD0\xCF\x11\xE0'

/** Lê a fatura no próprio aparelho. O tipo vem do conteúdo, não do nome. */
export async function lerFatura(arquivo: File): Promise<Fatura> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  const comeco = String.fromCharCode(...bytes.slice(0, 4))
  const fatura = await escolherLeitor(comeco, bytes, arquivo.name)
  if (fatura.linhas.length === 0) {
    throw new ArquivoInvalido('Esta fatura não tem nenhuma compra.')
  }
  return fatura
}

async function escolherLeitor(comeco: string, bytes: Uint8Array, nome: string): Promise<Fatura> {
  if (comeco === '%PDF') {
    const { lerTextos } = await import('./pdf.ts')
    return lerPaginas(await lerTextos(bytes))
  }
  if (comeco === EXCEL_ANTIGO) {
    throw new ArquivoInvalido('Este é um Excel antigo. Salve como .xlsx e tente de novo.')
  }
  if (comeco.startsWith('PK')) {
    try {
      return lerPlanilha(bytes)
    } catch (erro) {
      throw erro instanceof ArquivoInvalido ? erro : naoReconhecido()
    }
  }
  return lerCsv(new TextDecoder().decode(bytes), nome)
}
