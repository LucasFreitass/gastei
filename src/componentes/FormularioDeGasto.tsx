import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { trocarPorGasto } from '../dados/recebidos.ts'
import { aprender, categorizar } from '../dominio/categorias.ts'
import { acharValor, diaDe } from '../dominio/compra.ts'
import {
  CATEGORIAS,
  type Categoria,
  type Gasto,
  type Meio,
  type Recebido,
} from '../dominio/tipos.ts'
import { useHoje, useNomeDaCategoria } from '../ganchos.ts'
import { Campo, CampoDeValor, Erro, Escolha, SEM_VALOR } from './Campos.tsx'
import { CamposDaDivisao, comecarRascunho, lerRascunho } from './CamposDaDivisao.tsx'
import { Folha } from './Folha.tsx'

const MEIOS: { valor: Meio; texto: string }[] = [
  { valor: 'pix', texto: 'Pix' },
  { valor: 'cartao', texto: 'Cartão' },
  { valor: 'dinheiro', texto: 'Dinheiro' },
]

interface Props {
  /** Para editar um gasto que já existe. */
  gasto?: Gasto
  /** Para anotar o que a automação entregou e o app não soube ler. */
  recebido?: Recebido
  aoFechar: () => void
}

export function FormularioDeGasto({ gasto, recebido, aoFechar }: Props) {
  const hoje = useHoje()
  const nomeDaCategoria = useNomeDaCategoria()
  const aprendidas = useLiveQuery(async () => aprender(await banco.gastos.toArray()))

  // Um estorno é editado sem o sinal e continua sendo estorno.
  const sinal = gasto && gasto.valor < 0 ? -1 : 1
  const [valor, setValor] = useState(
    gasto ? gasto.valor * sinal : recebido ? acharValor(recebido.texto) : null,
  )
  const [rascunho, setRascunho] = useState(() => comecarRascunho(valor ?? 0, gasto?.divisao))
  const [loja, setLoja] = useState(gasto?.loja ?? '')
  const [escolhida, setEscolhida] = useState<Categoria | undefined>(gasto?.categoria)
  const [meio, setMeio] = useState<Meio>(gasto?.meio ?? (recebido ? 'cartao' : 'pix'))
  const [data, setData] = useState(gasto?.data ?? (recebido ? diaDe(recebido.recebidoEm) : hoje))
  const [erro, setErro] = useState('')

  // Enquanto a pessoa não escolhe, a loja sugere a categoria.
  const categoria = escolhida ?? categorizar(loja, aprendidas)

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (!valor) return setErro(SEM_VALOR)
    const divisao = sinal < 0 ? null : lerRascunho(valor, rascunho)
    if (typeof divisao === 'string') return setErro(divisao)
    const dados: Gasto = {
      id: gasto?.id ?? recebido?.id ?? crypto.randomUUID(),
      data,
      loja: loja.trim() || nomeDaCategoria(categoria),
      valor: valor * sinal,
      categoria,
      origem: gasto?.origem ?? (recebido ? 'automacao' : 'manual'),
      meio,
      parcela: gasto?.parcela ?? null,
      fatura: (meio === 'cartao' && gasto?.fatura) || null,
      divisao,
    }
    if (recebido) await mudar(banco, ...trocarPorGasto(recebido, dados))
    else await mudar(banco, { tabela: 'gastos', acao: 'gravar', dados })
    aoFechar()
  }

  async function apagar(tabela: 'gastos' | 'recebidos', id: string) {
    await mudar(banco, { tabela, acao: 'apagar', dados: { id } })
    aoFechar()
  }

  const titulo = gasto ? 'Editar gasto' : recebido ? 'Conferir gasto' : 'Anotar gasto'
  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      {recebido && <blockquote>{recebido.texto}</blockquote>}
      <form onSubmit={(evento) => void salvar(evento)}>
        <CampoDeValor
          rotulo={sinal < 0 ? 'Valor do estorno' : 'Valor'}
          className="grande"
          autoFocus={!gasto && !recebido}
          valor={valor}
          aoMudar={setValor}
        />
        {sinal > 0 && <CamposDaDivisao valor={valor} rascunho={rascunho} aoMudar={setRascunho} />}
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
          <button
            type="button"
            className="discreto apagar"
            onClick={() => void apagar('gastos', gasto.id)}
          >
            Apagar gasto
          </button>
        )}
        {recebido && (
          <button
            type="button"
            className="discreto apagar"
            onClick={() => void apagar('recebidos', recebido.id)}
          >
            Não é um gasto
          </button>
        )}
      </form>
    </Folha>
  )
}
