import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { criarCategoria } from '../dados/ajustes.ts'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { trocarPorGasto } from '../dados/recebidos.ts'
import { acharFatura, faturasEm } from '../dominio/cartoes.ts'
import { aprender, categorizar, TAMANHO_DO_NOME } from '../dominio/categorias.ts'
import { acharValor, diaDe, resumirTexto } from '../dominio/compra.ts'
import { nomeDoCartao } from '../dominio/nomes.ts'
import type { Categoria, FaturaDoGasto, Gasto, Meio, Recebido } from '../dominio/tipos.ts'
import { useCategorias, useHoje, useNomeDaCategoria } from '../ganchos.ts'
import { Campo, CampoDeValor, Erro, Escolha, SEM_VALOR } from './Campos.tsx'
import { CamposDaDivisao, comecarRascunho, lerRascunho } from './CamposDaDivisao.tsx'
import { Folha } from './Folha.tsx'

const MEIOS: { valor: Meio; texto: string }[] = [
  { valor: 'pix', texto: 'Pix' },
  { valor: 'cartao', texto: 'Cartão' },
  { valor: 'dinheiro', texto: 'Dinheiro' },
]

/** A opção de criar uma categoria. Nenhuma categoria tem o nome vazio. */
const NOVA = ''
/** Nenhuma conta tem o identificador vazio. */
const SEM_FATURA = ''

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
  const categorias = useCategorias()
  const aprendidas = useLiveQuery(async () => aprender(await banco.gastos.toArray()))

  // Um estorno é editado sem o sinal e continua sendo estorno.
  const sinal = gasto && gasto.valor < 0 ? -1 : 1
  const [valor, setValor] = useState(
    gasto ? gasto.valor * sinal : recebido ? acharValor(recebido.texto) : null,
  )
  const [rascunho, setRascunho] = useState(() => comecarRascunho(valor ?? 0, gasto?.divisao))
  const [loja, setLoja] = useState(gasto?.loja ?? '')
  const [escolhida, setEscolhida] = useState<Categoria | undefined>(gasto?.categoria)
  const [nova, setNova] = useState('')
  const [meio, setMeio] = useState<Meio>(gasto?.meio ?? (recebido ? 'cartao' : 'pix'))
  const [data, setData] = useState(gasto?.data ?? (recebido ? diaDe(recebido.recebidoEm) : hoje))
  const [conta, setConta] = useState(gasto ? (gasto.fatura?.conta ?? SEM_FATURA) : undefined)
  const contas = useLiveQuery(() => banco.contas.toArray()) ?? []
  const [erro, setErro] = useState('')

  // Enquanto a pessoa não escolhe, a loja sugere a categoria.
  const marcada = escolhida ?? categorizar(loja, aprendidas)
  const faturas = faturasEm(contas, data)
  // Com um cartão só, é a dele. Com mais de um, a pessoa escolhe.
  const daFatura = conta ?? acharFatura(null, faturas)?.id ?? SEM_FATURA

  function lerFatura(): FaturaDoGasto | null {
    if (meio !== 'cartao' || daFatura === SEM_FATURA) return null
    return gasto?.fatura?.conta === daFatura ? gasto.fatura : { conta: daFatura, mes: null }
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (!valor) return setErro(SEM_VALOR)
    const divisao = sinal < 0 ? null : lerRascunho(valor, rascunho)
    if (typeof divisao === 'string') return setErro(divisao)
    if (marcada === NOVA && !nova.trim()) return setErro('Digite o nome da nova categoria.')
    const categoria = marcada === NOVA ? await criarCategoria(banco, nova) : marcada
    const dados: Gasto = {
      id: gasto?.id ?? recebido?.id ?? crypto.randomUUID(),
      data,
      loja: loja.trim() || (marcada === NOVA ? nova.trim() : nomeDaCategoria(categoria)),
      valor: valor * sinal,
      categoria,
      origem: gasto?.origem ?? (recebido ? 'automacao' : 'manual'),
      meio,
      parcela: gasto?.parcela ?? null,
      fatura: lerFatura(),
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
      {recebido && (
        <OQueChegou
          texto={resumirTexto(recebido.texto)}
          aoApagar={() => void apagar('recebidos', recebido.id)}
        />
      )}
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
          opcoes={[
            ...categorias.map((c) => ({ valor: c, texto: nomeDaCategoria(c) })),
            { valor: NOVA, texto: 'Nova categoria' },
          ]}
          escolhida={marcada}
          aoEscolher={setEscolhida}
        />
        {marcada === NOVA && (
          <Campo
            rotulo="Nome da nova categoria"
            maxLength={TAMANHO_DO_NOME}
            required
            autoFocus
            value={nova}
            onChange={(evento) => setNova(evento.target.value)}
          />
        )}
        <Escolha
          rotulo="Como pagou"
          nome="meio"
          opcoes={MEIOS}
          escolhida={meio}
          aoEscolher={setMeio}
        />
        {meio === 'cartao' && faturas.length > 0 && (
          <Escolha
            rotulo="Qual cartão"
            nome="conta"
            opcoes={[
              ...faturas.map(({ id, nome }) => ({ valor: id, texto: nomeDoCartao(nome) })),
              { valor: SEM_FATURA, texto: 'Não sei' },
            ]}
            escolhida={daFatura}
            aoEscolher={setConta}
          />
        )}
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
      </form>
    </Folha>
  )
}

/** Vem antes do formulário: quem só quer apagar não precisa passar por ele. */
function OQueChegou({ texto, aoApagar }: { texto: string; aoApagar: () => void }) {
  return (
    <div>
      {texto && <blockquote>{texto}</blockquote>}
      <p>
        {texto
          ? 'Se foi uma compra, complete e salve.'
          : 'O aviso chegou sem valor nem loja. Se foi o teste do atalho, deu certo: toque em Não é um gasto. Se foi uma compra, complete e salve.'}
      </p>
      <button type="button" className="discreto apagar" onClick={aoApagar}>
        Não é um gasto
      </button>
    </div>
  )
}
