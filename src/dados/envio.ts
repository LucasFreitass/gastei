import { banco } from './atual.ts'
import { FalhaNaNuvem, nuvem, temNuvem } from './nuvem.ts'
import { sincronizar } from './sincronizar.ts'

export interface Envio {
  enviando: boolean
  falha: FalhaNaNuvem | null
}

let envio: Envio = { enviando: false, falha: null }
let repetir = false
const ouvintes = new Set<() => void>()

function anunciar(novo: Envio) {
  envio = novo
  for (const avisar of ouvintes) avisar()
}

export const lerEnvio = () => envio

export function ouvirEnvio(avisar: () => void) {
  ouvintes.add(avisar)
  return () => ouvintes.delete(avisar)
}

/** Um envio por vez. Um pedido feito durante outro espera a vez dele. */
export async function enviarAgora(): Promise<void> {
  if (!temNuvem) return
  if (envio.enviando) {
    repetir = true
    return
  }
  anunciar({ enviando: true, falha: null })
  let falha: FalhaNaNuvem | null = null
  try {
    await sincronizar(nuvem, banco)
    // As compras da automação viram gastos na chegada e precisam voltar à nuvem.
    if ((await banco.pendencias.count()) > 0) repetir = true
  } catch (erro) {
    falha =
      erro instanceof FalhaNaNuvem
        ? erro
        : new FalhaNaNuvem('servidor', 'Não foi possível atualizar os dados.')
  }
  anunciar({ enviando: false, falha })
  if (repetir) {
    repetir = false
    if (!falha) await enviarAgora()
  }
}
