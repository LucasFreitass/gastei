import { type ReactNode, useState } from 'react'
import { diaDaSemana, diaEMes } from '../dominio/datas.ts'
import { formatar, somar } from '../dominio/dinheiro.ts'
import { type Medida, minhaParte } from '../dominio/divisao.ts'
import { type Agrupamento, agrupar, buscar, type Grupo } from '../dominio/grupos.ts'
import type { Centavos, ContaDoMes, Gasto, Mes } from '../dominio/tipos.ts'
import { useNomeDaCategoria } from '../ganchos.ts'
import { Escolha } from './Campos.tsx'
import { FolhaDaConta } from './FolhaDaConta.tsx'
import { FormularioDeGasto } from './FormularioDeGasto.tsx'

type Visao = 'todos' | Agrupamento

const VISOES: { valor: Visao; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'dia', texto: 'Por dia' },
  { valor: 'categoria', texto: 'Por categoria' },
  { valor: 'loja', texto: 'Por loja' },
]

interface Props {
  mes: Mes
  gastos: Gasto[]
  /** Contas fixas, que só aparecem em "Todos". */
  contas?: ContaDoMes[]
  /** Quanto cada gasto vale nesta lista: a minha parte ou o valor inteiro. */
  quanto: Medida
  vazia: string
  /** O que fica acima da lista, com a soma do que ela mostra. */
  cabecalho: (soma: Centavos, visao: Visao, procura: string) => ReactNode
}

/** Gastos com busca e agrupamento. Tocar em um deles abre a edição. */
export function ListaDeGastos({ mes, gastos, contas = [], quanto, vazia, cabecalho }: Props) {
  const nomeDaCategoria = useNomeDaCategoria()
  const [visao, setVisao] = useState<Visao>('todos')
  const [procura, setProcura] = useState('')
  const [editando, setEditando] = useState<Gasto | null>(null)
  const [aberta, setAberta] = useState<ContaDoMes | null>(null)

  const achados = buscar(
    gastos,
    procura,
    ({ loja, categoria, divisao }) =>
      `${loja} ${nomeDaCategoria(categoria)} ${divisao ? `dividido ${divisao.com ?? ''}` : ''}`,
  )
  const contasAchadas =
    visao === 'todos' ? buscar(contas, procura, ({ nome }) => `${nome} conta fixa`) : []
  const grupos = visao === 'todos' ? [] : agrupar(achados, visao, quanto)
  const maior = Math.max(...grupos.map(({ total }) => total), 1)

  const titulo = (grupo: Grupo) => {
    if (visao === 'dia') return diaDaSemana(grupo.chave)
    if (visao === 'categoria') return nomeDaCategoria(grupo.chave)
    return grupo.gastos[0]?.loja ?? grupo.chave
  }

  /** Mostra a outra conta de um gasto dividido, a que não está no valor da linha. */
  const divisaoDe = (gasto: Gasto) => {
    if (!gasto.divisao) return null
    return quanto(gasto) === gasto.valor
      ? `minha parte: ${formatar(minhaParte(gasto))}`
      : `minha parte de ${formatar(gasto.valor)}`
  }

  const detalhe = (gasto: Gasto) =>
    [
      visao !== 'dia' && diaEMes(gasto.data),
      (visao === 'dia' || visao === 'todos') && nomeDaCategoria(gasto.categoria),
      gasto.parcela && `parcela ${gasto.parcela.numero} de ${gasto.parcela.total}`,
      divisaoDe(gasto),
    ]
      .filter(Boolean)
      .join(' · ')

  const linhas = (lista: Gasto[]) =>
    lista.map((gasto) => (
      <li key={gasto.id}>
        <button type="button" className="nome" onClick={() => setEditando(gasto)}>
          {gasto.loja}
          <small>{detalhe(gasto)}</small>
        </button>
        <span className="valor">{formatar(quanto(gasto))}</span>
      </li>
    ))

  return (
    <>
      {cabecalho(somar(achados, quanto) + somar(contasAchadas), visao, procura)}

      <div className="painel principal">
        <div className="filtros">
          <input
            type="search"
            aria-label="Buscar loja ou categoria"
            placeholder="Buscar loja ou categoria"
            value={procura}
            onChange={(evento) => setProcura(evento.target.value)}
          />
          <Escolha
            rotulo="Agrupar"
            nome="visao"
            opcoes={VISOES}
            escolhida={visao}
            aoEscolher={setVisao}
          />
        </div>

        {/* A chave nova faz a lista voltar ao topo quando o agrupamento muda. */}
        <div key={visao} className="rolavel">
          {achados.length + contasAchadas.length === 0 && (
            <p>{procura ? `Nada encontrado para "${procura}".` : vazia}</p>
          )}

          {visao === 'todos' && (
            <ul className="lista">
              {linhas(achados.toSorted((a, b) => b.data.localeCompare(a.data)))}
              {contasAchadas.map((conta) => (
                <li key={conta.id}>
                  <button type="button" className="nome" onClick={() => setAberta(conta)}>
                    {conta.nome}
                    <small>
                      Conta fixa
                      {conta.parcela &&
                        ` · parcela ${conta.parcela.numero} de ${conta.parcela.total}`}
                    </small>
                  </button>
                  <span className="valor">{formatar(conta.valor)}</span>
                </li>
              ))}
            </ul>
          )}

          {grupos.map((grupo) =>
            visao === 'dia' ? (
              <section key={grupo.chave}>
                <header className="linha">
                  <h2>{titulo(grupo)}</h2>
                  <strong>{formatar(grupo.total)}</strong>
                </header>
                <ul className="lista">{linhas(grupo.gastos)}</ul>
              </section>
            ) : (
              <details key={`${visao}-${grupo.chave}`} className="grupo">
                <summary>
                  <span className="linha">
                    <span className="abre">{titulo(grupo)}</span>
                    <strong>{formatar(grupo.total)}</strong>
                  </span>
                  <span className="regua fina" aria-hidden="true">
                    <span
                      className="usado"
                      style={{ width: `${(Math.max(grupo.total, 0) / maior) * 100}%` }}
                    />
                  </span>
                </summary>
                <ul className="lista">{linhas(grupo.gastos)}</ul>
              </details>
            ),
          )}
        </div>
      </div>

      {editando && <FormularioDeGasto gasto={editando} aoFechar={() => setEditando(null)} />}
      {aberta && <FolhaDaConta conta={aberta} mes={mes} aoFechar={() => setAberta(null)} />}
    </>
  )
}
