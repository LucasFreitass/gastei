import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useMemo, useState } from 'react'
import { useLocation } from 'wouter'
import { criarCategoria } from '../dados/ajustes.ts'
import { banco } from '../dados/atual.ts'
import { importar } from '../dados/importar.ts'
import { aprender, categorizar, TAMANHO_DO_NOME } from '../dominio/categorias.ts'
import { conciliar, datarParcelas } from '../dominio/conciliacao.ts'
import { contasDoMes, faturaDe, jaFechou, mesQueFecha } from '../dominio/contas.ts'
import { diaEMes, mesDe, nomeDoMes } from '../dominio/datas.ts'
import { formatar, somar } from '../dominio/dinheiro.ts'
import { herdarDivisao, valorInteiro } from '../dominio/divisao.ts'
import { agrupar } from '../dominio/grupos.ts'
import type { Categoria, ContaDoMes, Fatura, Gasto, LinhaDaFatura, Mes } from '../dominio/tipos.ts'
import { useCategorias, useHoje, useNomeDaCategoria, useTelaLarga } from '../ganchos.ts'
import { Campo, Escolha } from './Campos.tsx'
import { Folha } from './Folha.tsx'

const NENHUMA = 'nenhuma'
/** A opção de criar uma categoria. Nenhuma categoria tem o nome vazio. */
const NOVA = ''

interface Props {
  fatura: Fatura
  aoTrocar: () => void
}

/** Mostra o que é novo, o que já existia e o que precisa de conferência. */
export function RevisaoDaFatura({ fatura, aoTrocar }: Props) {
  const mes = fatura.vencimento && mesQueFecha(fatura.vencimento)
  const guardados = useLiveQuery(async () => {
    const [gastos, contas, registros] = await Promise.all([
      banco.gastos.toArray(),
      banco.contas.toArray(),
      banco.registros.toArray(),
    ])
    const doMes = mes ? contasDoMes(contas, registros, mes) : []
    return { gastos, faturas: doMes.filter(({ tipo }) => tipo === 'fatura') }
  }, [mes])

  return guardados ? (
    <Conferencia fatura={fatura} mes={mes} aoTrocar={aoTrocar} {...guardados} />
  ) : null
}

const comoGasto = (linha: LinhaDaFatura, categoria: Categoria, gastos: Gasto[]): Gasto => ({
  ...linha,
  id: crypto.randomUUID(),
  categoria,
  origem: 'importacao',
  meio: 'cartao',
  fatura: null,
  divisao: herdarDivisao(linha, gastos),
})

/** A conta que vence mais perto da fatura, com folga para fim de semana. */
function contaDaFatura(faturas: ContaDoMes[], vencimento: string | null) {
  const dias = ({ vencimento: dia }: ContaDoMes) =>
    Math.abs(Date.parse(dia) - Date.parse(vencimento ?? '')) / (24 * 60 * 60 * 1000)
  return faturas.filter((conta) => dias(conta) <= 3).sort((a, b) => dias(a) - dias(b))[0]
}

interface PropsConferencia extends Props {
  mes: Mes | null
  gastos: Gasto[]
  faturas: ContaDoMes[]
}

function Conferencia({ fatura, mes, gastos, faturas, aoTrocar }: PropsConferencia) {
  const [, irPara] = useLocation()
  const hoje = useHoje()
  const larga = useTelaLarga()
  const nomeDaCategoria = useNomeDaCategoria()
  const opcoes = useCategorias()
  const [categorias, setCategorias] = useState<ReadonlyMap<string, Categoria>>(new Map())
  /** A loja que espera uma categoria nova. */
  const [criandoPara, setCriandoPara] = useState<string | null>(null)
  const [apagar, setApagar] = useState<ReadonlySet<string>>(new Set())
  const [conta, setConta] = useState(() => contaDaFatura(faturas, fatura.vencimento)?.id ?? NENHUMA)

  const escolhida = useMemo(() => faturas.find(({ id }) => id === conta) ?? null, [faturas, conta])

  const { novos, casados, semPar } = useMemo(() => {
    const linhas = mes ? datarParcelas(fatura.linhas, mes) : fatura.linhas
    const { novas, ...resto } = conciliar(linhas, gastos, escolhida && faturaDe(escolhida))
    const aprendidas = aprender(gastos)
    const novos = novas.map((linha) =>
      comoGasto(linha, categorizar(linha.loja, aprendidas), gastos),
    )
    return { novos, ...resto }
  }, [fatura, mes, gastos, escolhida])
  const lojas = agrupar(novos, 'loja', valorInteiro)

  async function gravar() {
    await importar(banco, {
      novos: lojas.flatMap(({ chave, gastos: daLoja }) =>
        daLoja.map((gasto) => ({ ...gasto, categoria: categorias.get(chave) ?? gasto.categoria })),
      ),
      casados: casados.map(({ gasto }) => gasto),
      apagar: semPar.filter(({ id }) => apagar.has(id)),
      conta: escolhida,
      total: fatura.total,
      fechada: fatura.fechada || (fatura.vencimento !== null && jaFechou(fatura.vencimento, hoje)),
    })
    if (escolhida) return irPara(`/${mes}/fatura/${escolhida.id}`)
    const ultima = fatura.linhas
      .map(({ data }) => mesDe(data))
      .sort()
      .at(-1)
    irPara(`/${mes ?? ultima}/gastos`)
  }

  function escolher(loja: string, categoria: Categoria) {
    if (categoria === NOVA) setCriandoPara(loja)
    else setCategorias(new Map(categorias).set(loja, categoria))
  }

  const marcar = (id: string) =>
    setApagar((antes) => {
      const depois = new Set(antes)
      if (!depois.delete(id)) depois.add(id)
      return depois
    })

  const concluir = (
    <button type="button" className="botao" onClick={() => void gravar()}>
      {novos.length === 0
        ? 'Concluir'
        : `Importar ${novos.length} ${novos.length === 1 ? 'compra' : 'compras'}`}
    </button>
  )

  return (
    <>
      <div className="painel fixo">
        <section>
          <h1>Fatura{mes && ` de ${nomeDoMes(mes, hoje)}`}</h1>
          <p className="total menor">{formatar(fatura.total)}</p>
          {fatura.vencimento && <p className="apoio">Vence em {diaEMes(fatura.vencimento)}</p>}
          <dl className="dupla">
            <div>
              <dt>Compras na fatura</dt>
              <dd>{formatar(somar(fatura.linhas))}</dd>
            </div>
            <div>
              <dt>Já anotadas</dt>
              <dd>
                {casados.length} de {fatura.linhas.length}
              </dd>
            </div>
          </dl>
          <button type="button" className="discreto" onClick={aoTrocar}>
            Escolher outro arquivo
          </button>
        </section>

        {fatura.diferenca !== null && fatura.diferenca !== 0 && (
          <p className="cartao erro" role="alert">
            A soma das compras lidas não bateu com o total da fatura: diferença de{' '}
            {formatar(Math.abs(fatura.diferenca))}. Alguma linha pode ter ficado de fora. Confira
            antes de importar.
          </p>
        )}

        {faturas.length > 0 && (
          <Escolha
            rotulo="De qual conta é esta fatura?"
            nome="conta"
            opcoes={[
              ...faturas.map(({ id, nome }) => ({ valor: id, texto: nome })),
              { valor: NENHUMA, texto: 'Nenhuma' },
            ]}
            escolhida={conta}
            aoEscolher={setConta}
          />
        )}

        {larga && concluir}
      </div>

      <div className="painel principal">
        {semPar.length > 0 && (
          <section>
            <h2>Para conferir</h2>
            <p className="apoio">
              Está anotado no cartão, mas não veio neste arquivo. Se foi engano, marque para apagar.
            </p>
            <ul className="lista">
              {semPar.map(({ id, loja, data, valor }) => (
                <li key={id}>
                  <label className="nome marcar">
                    <input type="checkbox" checked={apagar.has(id)} onChange={() => marcar(id)} />
                    <span>
                      {loja}
                      <small>{diaEMes(data)}</small>
                    </span>
                  </label>
                  <span className="valor">{formatar(valor)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {lojas.length > 0 && (
          <section>
            <header className="linha">
              <h2>Compras novas</h2>
              <strong>{formatar(somar(novos))}</strong>
            </header>
            <p className="apoio">A categoria que você escolher vale para as próximas compras.</p>
            <ul className="lista novas">
              {lojas.map(({ chave, total, gastos: daLoja }) => (
                <li key={chave}>
                  <div className="nome">
                    {daLoja[0]?.loja}
                    <small>{descrever(daLoja)}</small>
                    <select
                      aria-label={`Categoria de ${daLoja[0]?.loja}`}
                      value={categorias.get(chave) ?? daLoja[0]?.categoria}
                      onChange={(evento) => escolher(chave, evento.target.value)}
                    >
                      {opcoes.map((categoria) => (
                        <option key={categoria} value={categoria}>
                          {nomeDaCategoria(categoria)}
                        </option>
                      ))}
                      <option value={NOVA}>Nova categoria…</option>
                    </select>
                  </div>
                  <span className="valor">{formatar(total)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {lojas.length === 0 && <p>Todas as compras desta fatura já estão anotadas.</p>}
      </div>

      {criandoPara !== null && (
        <FolhaDaNovaCategoria
          aoCriar={(categoria) => escolher(criandoPara, categoria)}
          aoFechar={() => setCriandoPara(null)}
        />
      )}

      {!larga && <div className="barra">{concluir}</div>}
    </>
  )
}

interface PropsDaNovaCategoria {
  aoCriar: (categoria: Categoria) => void
  aoFechar: () => void
}

function FolhaDaNovaCategoria({ aoCriar, aoFechar }: PropsDaNovaCategoria) {
  const [nome, setNome] = useState('')

  async function criar(evento: FormEvent) {
    evento.preventDefault()
    if (!nome.trim()) return
    aoCriar(await criarCategoria(banco, nome))
    aoFechar()
  }

  return (
    <Folha titulo="Nova categoria" aoFechar={aoFechar}>
      <form onSubmit={(evento) => void criar(evento)}>
        <Campo
          rotulo="Nome"
          maxLength={TAMANHO_DO_NOME}
          required
          autoFocus
          value={nome}
          onChange={(evento) => setNome(evento.target.value)}
        />
        <button type="submit" className="botao">
          Criar categoria
        </button>
      </form>
    </Folha>
  )
}

function descrever(gastos: Gasto[]): string {
  const [primeiro] = gastos
  if (!primeiro) return ''
  if (gastos.length > 1) {
    return `${gastos.length} ${gastos.every(({ parcela }) => parcela) ? 'parcelas' : 'compras'}`
  }
  const { data, parcela } = primeiro
  return diaEMes(data) + (parcela ? ` · parcela ${parcela.numero} de ${parcela.total}` : '')
}
