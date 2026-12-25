import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { diaEMes } from '../dominio/datas.ts'
import { formatar, somar } from '../dominio/dinheiro.ts'
import { faltaDevolver, parteDosOutros } from '../dominio/divisao.ts'
import type { Gasto } from '../dominio/tipos.ts'

/** O que falta me devolverem dos gastos divididos, de qualquer mês. */
export function ParaDevolver() {
  // O que foi marcado agora continua à vista, para desfazer um toque errado.
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set())
  const gastos = useLiveQuery(
    () => banco.gastos.filter((g) => faltaDevolver(g) || marcados.has(g.id)).toArray(),
    [marcados],
  )
  if (!gastos || gastos.length === 0) return null
  const falta = somar(gastos.filter(faltaDevolver), parteDosOutros)

  async function alternar(gasto: Gasto) {
    if (!gasto.divisao) return
    setMarcados(new Set(marcados).add(gasto.id))
    const divisao = { ...gasto.divisao, devolvida: !gasto.divisao.devolvida }
    await mudar(banco, { tabela: 'gastos', acao: 'gravar', dados: { ...gasto, divisao } })
  }

  return (
    <section aria-labelledby="titulo-devolver">
      <header className="linha">
        <h2 id="titulo-devolver">Vão me devolver</h2>
        <strong>{falta > 0 ? formatar(falta) : 'Tudo devolvido'}</strong>
      </header>
      <ul className="lista">
        {gastos
          .toSorted((a, b) => a.data.localeCompare(b.data))
          .map((gasto) => {
            const devolvida = !faltaDevolver(gasto)
            return (
              <li key={gasto.id} data-paga={devolvida}>
                <span className="nome">
                  {gasto.loja}
                  <small>
                    {[gasto.divisao?.com, diaEMes(gasto.data)].filter(Boolean).join(' · ')}
                  </small>
                </span>
                <span className="valor">{formatar(parteDosOutros(gasto))}</span>
                <button
                  type="button"
                  className="pagar"
                  aria-pressed={devolvida}
                  aria-label={`Recebi ${gasto.loja}`}
                  onClick={() => void alternar(gasto)}
                >
                  {devolvida ? 'Recebido' : 'Recebi'}
                </button>
              </li>
            )
          })}
      </ul>
    </section>
  )
}
