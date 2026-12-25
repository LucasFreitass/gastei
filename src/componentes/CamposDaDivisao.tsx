import { formatar } from '../dominio/dinheiro.ts'
import { metade } from '../dominio/divisao.ts'
import type { Centavos, Divisao } from '../dominio/tipos.ts'
import { Campo, CampoDeValor } from './Campos.tsx'

/** A divisão enquanto é escrita. */
export interface Rascunho {
  dividido: boolean
  /** Indefinida até a pessoa mudar: enquanto isso, é a metade do valor. */
  parte: Centavos | null | undefined
  com: string
  devolvida: boolean
}

export function comecarRascunho(valor: Centavos, divisao: Divisao | null | undefined): Rascunho {
  const parte = divisao?.minhaParte
  return {
    dividido: Boolean(divisao),
    parte: parte === metade(valor) ? undefined : parte,
    com: divisao?.com ?? '',
    devolvida: divisao?.devolvida ?? false,
  }
}

const parteEscrita = (valor: Centavos | null, { parte }: Rascunho): Centavos | null =>
  parte === undefined ? valor && metade(valor) : parte

/** A divisão pronta para guardar, ou o que falta corrigir. */
export function lerRascunho(valor: Centavos, rascunho: Rascunho): Divisao | null | string {
  if (!rascunho.dividido) return null
  const minhaParte = parteEscrita(valor, rascunho)
  if (minhaParte === null) return 'Digite a sua parte. Pode ser zero.'
  if (minhaParte > valor) return 'A sua parte não pode ser maior que o valor.'
  // Se tudo é meu, não há o que devolver.
  if (minhaParte === valor) return null
  return { minhaParte, com: rascunho.com.trim() || null, devolvida: rascunho.devolvida }
}

interface Props {
  valor: Centavos | null
  rascunho: Rascunho
  aoMudar: (rascunho: Rascunho) => void
}

export function CamposDaDivisao({ valor, rascunho, aoMudar }: Props) {
  const { dividido, com, devolvida } = rascunho
  const minha = parteEscrita(valor, rascunho)
  const resto = Math.max((valor ?? 0) - (minha ?? 0), 0)

  return (
    <>
      <label className="marcar">
        <input
          type="checkbox"
          checked={dividido}
          onChange={(evento) => aoMudar({ ...rascunho, dividido: evento.target.checked })}
        />
        Dividir com alguém
      </label>
      {dividido && (
        <div className="divisao">
          <CampoDeValor
            rotulo="Minha parte"
            required={false}
            valor={minha}
            aoMudar={(parte) => aoMudar({ ...rascunho, parte })}
          />
          <p className="apoio">
            {devolvida ? 'Já devolveram' : 'Vão me devolver'} {formatar(resto)}. No total do mês,
            entra só a minha parte.
          </p>
          <Campo
            rotulo="Com quem"
            placeholder="Opcional"
            maxLength={60}
            value={com}
            onChange={(evento) => aoMudar({ ...rascunho, com: evento.target.value })}
          />
          <label className="marcar">
            <input
              type="checkbox"
              checked={devolvida}
              onChange={(evento) => aoMudar({ ...rascunho, devolvida: evento.target.checked })}
            />
            Já me devolveram
          </label>
        </div>
      )}
    </>
  )
}
