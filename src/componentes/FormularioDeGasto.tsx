import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { aprender, categorizar } from '../dominio/categorias.ts'
import { CATEGORIAS, type Categoria, type Gasto, type Meio } from '../dominio/tipos.ts'
import { useHoje, useNomeDaCategoria } from '../ganchos.ts'
import {
  Campo,
  CampoDeValor,
  Erro,
  Escolha,
  lerPositivo,
  paraEditar,
  VALOR_INVALIDO,
} from './Campos.tsx'
import { Folha } from './Folha.tsx'

const MEIOS: { valor: Meio; texto: string }[] = [
  { valor: 'pix', texto: 'Pix' },
  { valor: 'cartao', texto: 'Cartão' },
  { valor: 'dinheiro', texto: 'Dinheiro' },
]

/** Anota um gasto novo ou edita um que já existe. */
export function FormularioDeGasto({ gasto, aoFechar }: { gasto?: Gasto; aoFechar: () => void }) {
  const hoje = useHoje()
  const nomeDaCategoria = useNomeDaCategoria()
  const aprendidas = useLiveQuery(async () => aprender(await banco.gastos.toArray()))

  // Um estorno é editado sem o sinal e continua sendo estorno.
  const sinal = gasto && gasto.valor < 0 ? -1 : 1
  const [valor, setValor] = useState(gasto ? paraEditar(gasto.valor * sinal) : '')
  const [loja, setLoja] = useState(gasto?.loja ?? '')
  const [escolhida, setEscolhida] = useState<Categoria | undefined>(gasto?.categoria)
  const [meio, setMeio] = useState<Meio>(gasto?.meio ?? 'pix')
  const [data, setData] = useState(gasto?.data ?? hoje)
  const [erro, setErro] = useState('')

  // Enquanto a pessoa não escolhe, a loja sugere a categoria.
  const categoria = escolhida ?? categorizar(loja, aprendidas)

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    const centavos = lerPositivo(valor)
    if (centavos === null) return setErro(VALOR_INVALIDO)
    await mudar(banco, {
      tabela: 'gastos',
      acao: 'gravar',
      dados: {
        id: gasto?.id ?? crypto.randomUUID(),
        data,
        loja: loja.trim() || nomeDaCategoria(categoria),
        valor: centavos * sinal,
        categoria,
        origem: gasto?.origem ?? 'manual',
        meio,
        parcela: gasto?.parcela ?? null,
      },
    })
    aoFechar()
  }

  async function apagar(id: string) {
    await mudar(banco, { tabela: 'gastos', acao: 'apagar', dados: { id } })
    aoFechar()
  }

  return (
    <Folha titulo={gasto ? 'Editar gasto' : 'Anotar gasto'} aoFechar={aoFechar}>
      <form onSubmit={(evento) => void salvar(evento)}>
        <CampoDeValor
          rotulo={sinal < 0 ? 'Valor do estorno' : 'Valor'}
          className="grande"
          autoFocus={!gasto}
          value={valor}
          onChange={(evento) => setValor(evento.target.value)}
        />
        <Erro>{erro}</Erro>
        <Campo
          rotulo="Onde foi"
          placeholder="Opcional"
          maxLength={80}
          value={loja}
          onChange={(evento) => setLoja(evento.target.value)}
        />
        <Escolha
          rotulo="Categoria"
          nome="categoria"
          opcoes={CATEGORIAS.map((c) => ({ valor: c, texto: nomeDaCategoria(c) }))}
          escolhida={categoria}
          aoEscolher={setEscolhida}
        />
        <Escolha
          rotulo="Como pagou"
          nome="meio"
          opcoes={MEIOS}
          escolhida={meio}
          aoEscolher={setMeio}
        />
        <Campo
          rotulo="Data"
          type="date"
          required
          value={data}
          onChange={(evento) => setData(evento.target.value)}
        />
        <button type="submit" className="botao">
          Salvar gasto
        </button>
        {gasto && (
          <button type="button" className="discreto apagar" onClick={() => void apagar(gasto.id)}>
            Apagar gasto
          </button>
        )}
      </form>
    </Folha>
  )
}
