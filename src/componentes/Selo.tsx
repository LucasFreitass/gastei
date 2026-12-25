import { inicial } from '../dominio/nomes.ts'
import { CORES, type Cor } from '../dominio/tipos.ts'

interface Props {
  nome: string
  cor: Cor | null
}

/** Círculo com a inicial, para achar a conta na lista sem ler. O nome vem ao lado. */
export function Selo({ nome, cor }: Props) {
  return (
    <span className="selo" data-cor={cor ?? undefined} aria-hidden="true">
      {inicial(nome)}
    </span>
  )
}

interface PropsEscolha extends Props {
  aoEscolher: (cor: Cor | null) => void
}

export function EscolhaDeCor({ nome, cor, aoEscolher }: PropsEscolha) {
  return (
    <fieldset className="escolha cores">
      <legend>Cor</legend>
      {[null, ...CORES].map((opcao) => (
        <label key={opcao}>
          <input
            type="radio"
            name="cor"
            aria-label={opcao ?? 'sem cor'}
            checked={opcao === cor}
            onChange={() => aoEscolher(opcao)}
          />
          <Selo nome={nome} cor={opcao} />
        </label>
      ))}
    </fieldset>
  )
}
