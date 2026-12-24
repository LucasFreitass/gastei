import { useState } from 'react'
import { Link } from 'wouter'
import { Escolha } from '../componentes/Campos.tsx'
import { FormularioDeGasto } from '../componentes/FormularioDeGasto.tsx'
import { diaDaSemana, diaEMes, nomeDoMes } from '../dominio/datas.ts'
import { formatar } from '../dominio/dinheiro.ts'
import { type Agrupamento, agrupar, buscar, type Grupo } from '../dominio/grupos.ts'
import type { Categoria, Gasto, Mes } from '../dominio/tipos.ts'
import { useHoje, useMes, useNomeDaCategoria } from '../ganchos.ts'

const VISOES: { valor: Agrupamento; texto: string }[] = [
  { valor: 'dia', texto: 'Por dia' },
  { valor: 'categoria', texto: 'Por categoria' },
  { valor: 'loja', texto: 'Por loja' },
]

export function TelaDosGastos({ mes }: { mes: Mes }) {
  const hoje = useHoje()
  const dados = useMes(mes)
  const nomeDaCategoria = useNomeDaCategoria()
  const [visao, setVisao] = useState<Agrupamento>('dia')
  const [procura, setProcura] = useState('')
  const [editando, setEditando] = useState<Gasto | null>(null)

  if (!dados) return null
  const achados = buscar(dados.gastos, procura, (gasto) => nomeDaCategoria(gasto.categoria))
  const grupos = agrupar(achados, visao)
  const soma = achados.reduce((total, gasto) => total + gasto.valor, 0)
  const maior = Math.max(...grupos.map(({ total }) => total), 1)
  const contasFixas = dados.contas
    .filter(({ tipo }) => tipo === 'fixa')
    .reduce((total, conta) => total + conta.valor, 0)

  const titulo = ({ chave, gastos }: Grupo) => {
    if (visao === 'dia') return diaDaSemana(chave)
    if (visao === 'categoria') return nomeDaCategoria(chave as Categoria)
    return gastos[0]?.loja ?? chave
  }

  const itens = (gastos: Gasto[]) => (
    <ul className="lista">
      {gastos.map((gasto) => (
        <li key={gasto.id}>
          <button type="button" className="nome" onClick={() => setEditando(gasto)}>
            {gasto.loja}
            <small>
              {visao === 'dia' ? nomeDaCategoria(gasto.categoria) : diaEMes(gasto.data)}
              {gasto.parcela && ` · parcela ${gasto.parcela.numero} de ${gasto.parcela.total}`}
            </small>
          </button>
          <span className="valor">{formatar(gasto.valor)}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <main>
      <nav className="linha">
        <Link href={`/${mes}`}>‹ Voltar</Link>
      </nav>
      <section>
        <h1>Onde gastei em {nomeDoMes(mes, hoje)}</h1>
        <p className="total menor">{formatar(soma)}</p>
        {contasFixas > 0 && !procura && (
          <p className="apoio">
            Compras e parcelas. As contas fixas, {formatar(contasFixas)}, ficam na tela do mês.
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

      {grupos.length === 0 && (
        <p>{procura ? `Nada encontrado para "${procura}".` : 'Nenhum gasto anotado neste mês.'}</p>
      )}

      {grupos.map((grupo) =>
        visao === 'dia' ? (
          <section key={grupo.chave}>
            <header className="linha">
              <h2>{titulo(grupo)}</h2>
              <strong>{formatar(grupo.total)}</strong>
            </header>
            {itens(grupo.gastos)}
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
            {itens(grupo.gastos)}
          </details>
        ),
      )}

      {editando && <FormularioDeGasto gasto={editando} aoFechar={() => setEditando(null)} />}
    </main>
  )
}
