import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import enderecoDoLeitor from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { ArquivoInvalido, naoReconhecido } from './arquivo.ts'
import type { Texto } from './paginas.ts'

GlobalWorkerOptions.workerSrc = enderecoDoLeitor

/** Os textos de cada página, com a posição. O PDF não sai do aparelho. */
export async function lerTextos(bytes: Uint8Array): Promise<Texto[][]> {
  const leitura = getDocument({ data: bytes, useWasm: false, verbosity: 0 })
  try {
    const pdf = await leitura.promise
    const numeros = Array.from({ length: pdf.numPages }, (_, i) => i + 1)
    return await Promise.all(
      numeros.map(async (numero) => {
        const { items } = await (await pdf.getPage(numero)).getTextContent()
        return items.flatMap((item): Texto[] =>
          'str' in item && item.str.trim()
            ? [
                {
                  texto: item.str,
                  x: item.transform[4],
                  y: item.transform[5],
                  largura: item.width,
                },
              ]
            : [],
        )
      }),
    )
  } catch (erro) {
    if (erro instanceof Error && erro.name === 'PasswordException') {
      throw new ArquivoInvalido('Este PDF tem senha. Baixe a fatura sem senha ou use o Excel.')
    }
    throw naoReconhecido()
  } finally {
    await leitura.destroy()
  }
}
