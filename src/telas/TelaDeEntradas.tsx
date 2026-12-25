import { type FormEvent, useState } from 'react'
import { Link } from 'wouter'
import { Campo } from '../componentes/Campos.tsx'
import { Folha } from '../componentes/Folha.tsx'
import { FolhaDaConta } from '../componentes/FolhaDaConta.tsx'
import { FormularioDeConta } from '../componentes/FormularioDeConta.tsx'
import { LinhaDaConta } from '../componentes/LinhaDaConta.tsx'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { nomeDoMes } from '../dominio/datas.ts'
import { formatar, somar } from '../dominio/dinheiro.ts'
import type { ContaDoMes, Mes, Parte } from '../dominio/tipos.ts'
import { useAjustes, useHoje, useMes } from '../ganchos.ts'

/** O que entrou no mês e quanto sobra depois dos gastos. */
export function TelaDeEntradas({ mes }: { mes: Mes }) {
  const hoje = useHoje()
  const dados = useMes(mes)
  const [aberta, setAberta] = useState<ContaDoMes | 'nova' | null>(null)
  const fechar = () => setAberta(null)
  if (!dados) return null

  const { entradas, recebido, resumo, totalAntigo } = dados
  const gasto = totalAntigo ?? resumo.total
  const falta = somar(entradas) - recebido

  return (
    <main className="lado-a-lado">
      <nav className="linha">
        <Link href={`/${mes}`}>‹ Voltar</Link>
      </nav>
      <section>
        <h1>Já recebi em {nomeDoMes(mes, hoje)}</h1>
        <p className="total menor">{formatar(recebido)}</p>
        {falta > 0 && <p className="apoio">Falta receber {formatar(falta)}</p>}
        <dl className="dupla">
          <div>
            <dt>Já gastei</dt>
            <dd>{formatar(gasto)}</dd>
          </div>
          <div>
            <dt>{recebido >= gasto ? 'Sobra' : 'Gastei a mais'}</dt>
            <dd>{formatar(Math.abs(recebido - gasto))}</dd>
          </div>
        </dl>
      </section>

      <section className="principal" aria-labelledby="titulo-entradas">
        <h2 id="titulo-entradas">Entradas do mês</h2>
        {entradas.length === 0 && (
          <p className="apoio">Anote o salário uma vez e ele aparece todo mês.</p>
        )}
        <ul className="lista">
          {entradas.map((entrada) => (
            <LinhaDaConta
              key={entrada.id}
              conta={entrada}
              mes={mes}
              hoje={hoje}
              aoAbrir={() => setAberta(entrada)}
            />
          ))}
        </ul>
        <button type="button" className="discreto" onClick={() => setAberta('nova')}>
          Adicionar entrada
        </button>
      </section>

      <Separar />

      {aberta === 'nova' && <FormularioDeConta entrada mes={mes} aoFechar={fechar} />}
      {aberta !== null && aberta !== 'nova' && (
        <FolhaDaConta conta={aberta} mes={mes} aoFechar={fechar} />
      )}
    </main>
  )
}

function Separar() {
  const ajustes = useAjustes()
  const [aberta, setAberta] = useState(false)
  const { separar } = ajustes

  async function gravar(parte: Parte | null) {
    await mudar(banco, {
      tabela: 'ajustes',
      acao: 'gravar',
      dados: { ...ajustes, separar: parte },
    })
    setAberta(false)
  }

  return (
    <section>
      <h2>Separar uma parte</h2>
      <p className="apoio">
        {separar
          ? `${separar.porcento}% de cada entrada vai para ${separar.nome}. A conta aparece quando você toca em Recebi.`
          : 'Para quem guarda ou doa uma parte do que recebe. O app calcula e cria a conta a pagar.'}
      </p>
      <button type="button" className="discreto" onClick={() => setAberta(true)}>
        {separar ? 'Mudar' : 'Escolher quanto'}
      </button>
      {aberta && (
        <Folha titulo="Separar uma parte" aoFechar={() => setAberta(false)}>
          <FormularioDaParte parte={separar} aoGravar={gravar} />
        </Folha>
      )}
    </section>
  )
}

interface PropsDaParte {
  parte: Parte | null
  aoGravar: (parte: Parte | null) => Promise<void>
}

function FormularioDaParte({ parte, aoGravar }: PropsDaParte) {
  const [nome, setNome] = useState(parte?.nome ?? '')
  const [porcento, setPorcento] = useState(String(parte?.porcento ?? 10))

  function salvar(evento: FormEvent) {
    evento.preventDefault()
    void aoGravar({ nome: nome.trim(), porcento: Number(porcento) })
  }

  return (
    <form onSubmit={salvar}>
      <div className="dupla">
        <Campo
          rotulo="Para quê"
          placeholder="Reserva"
          required
          pattern=".*\S.*"
          maxLength={30}
          value={nome}
          onChange={(evento) => setNome(evento.target.value)}
        />
        <Campo
          rotulo="Quantos %"
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          required
          value={porcento}
          onChange={(evento) => setPorcento(evento.target.value)}
        />
      </div>
      <p className="apoio">Vale daqui para a frente. O que já foi recebido não muda.</p>
      <button type="submit" className="botao">
        Salvar
      </button>
      {parte && (
        <button type="button" className="discreto apagar" onClick={() => void aoGravar(null)}>
          Parar de separar
        </button>
      )}
    </form>
  )
}
