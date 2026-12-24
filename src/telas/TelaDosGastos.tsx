import { useState } from 'react'
import { Link } from 'wouter'
import { Escolha } from '../componentes/Campos.tsx'
import { FolhaDaConta } from '../componentes/FolhaDaConta.tsx'
import { FormularioDeGasto } from '../componentes/FormularioDeGasto.tsx'
import { diaDaSemana, diaEMes, nomeDoMes } from '../dominio/datas.ts'
import { formatar } from '../dominio/dinheiro.ts'
import { type Agrupamento, agrupar, buscar, type Grupo } from '../dominio/grupos.ts'
import type { Categoria, Centavos, ContaDoMes, Gasto, Mes } from '../dominio/tipos.ts'
import { useHoje, useMes, useNomeDaCategoria } from '../ganchos.ts'

type Visao = 'todos' | Agrupamento

const VISOES: { valor: Visao; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'dia', texto: 'Por dia' },
  { valor: 'categoria', texto: 'Por categoria' },
  { valor: 'loja', texto: 'Por loja' },
]

const somar = (itens: { valor: Centavos }[]) => itens.reduce((soma, { valor }) => soma + valor, 0)

export function TelaDosGastos({ mes }: { mes: Mes }) {
  const hoje = useHoje()
  const dados = useMes(mes)
  const nomeDaCategoria = useNomeDaCategoria()
  const [visao, setVisao] = useState<Visao>('todos')
  const [procura, setProcura] = useState('')
  const [editando, setEditando] = useState<Gasto | null>(null)
  const [aberta, setAberta] = useState<ContaDoMes | null>(null)

  if (!dados) return null
  const gastos = buscar(
    dados.gastos,
    procura,
    (gasto) => `${gasto.loja} ${nomeDaCategoria(gasto.categoria)}`,
  )
  // A fatura fica de fora, porque as compras dela já estão na lista.
  const fixas = dados.contas.filter(({ tipo }) => tipo === 'fixa')
  const contas = visao === 'todos' ? buscar(fixas, procura, ({ nome }) => `${nome} conta fixa`) : []
  const grupos = visao === 'todos' ? [] : agrupar(gastos, visao)
  const maior = Math.max(...grupos.map(({ total }) => total), 1)

  const titulo = (grupo: Grupo) => {
    if (visao === 'dia') return diaDaSemana(grupo.chave)
    if (visao === 'categoria') return nomeDaCategoria(grupo.chave as Categoria)
    return grupo.gastos[0]?.loja ?? grupo.chave
  }

  const detalhe = ({ data, categoria, parcela }: Gasto) =>
    [
      visao !== 'dia' && diaEMes(data),
      (visao === 'dia' || visao === 'todos') && nomeDaCategoria(categoria),
      parcela && `parcela ${parcela.numero} de ${parcela.total}`,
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
        <span className="valor">{formatar(gasto.valor)}</span>
      </li>
    ))

  return (
    <main>
      <nav className="linha">
        <Link href={`/${mes}`}>‹ Voltar</Link>
      </nav>
      <section>
        <h1>Onde gastei em {nomeDoMes(mes, hoje)}</h1>
        <p className="total menor">{formatar(somar([...gastos, ...contas]))}</p>
        {fixas.length > 0 && !procura && (
          <p className="apoio">
            {visao === 'todos'
              ? 'Compras, parcelas e contas fixas. A fatura do cartão fica na tela do mês.'
              : `Compras e parcelas. As contas fixas, ${formatar(somar(fixas))}, estão em Todos.`}
          </p>
        )}
      </section>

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

      {gastos.length + contas.length === 0 && (
        <p>{procura ? `Nada encontrado para "${procura}".` : 'Nenhum gasto anotado neste mês.'}</p>
      )}

      {visao === 'todos' && (
        <ul className="lista">
          {linhas(gastos.toSorted((a, b) => b.data.localeCompare(a.data)))}
          {contas.map((conta) => (
            <li key={conta.id}>
              <button type="button" className="nome" onClick={() => setAberta(conta)}>
                {conta.nome}
                <small>
                  Conta fixa
                  {conta.parcela && ` · parcela ${conta.parcela.numero} de ${conta.parcela.total}`}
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

      {editando && <FormularioDeGasto gasto={editando} aoFechar={() => setEditando(null)} />}
      {aberta && <FolhaDaConta conta={aberta} mes={mes} aoFechar={() => setAberta(null)} />}
    </main>
  )
}
