import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Redirect, Route, Router, Switch } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import { Folha } from './componentes/Folha.tsx'
import { Situacao } from './componentes/Situacao.tsx'
import { banco, emDemonstracao } from './dados/atual.ts'
import { UNICA } from './dados/banco.ts'
import { ehMes, mesDe } from './dominio/datas.ts'
import { useEnvio, useHoje, useSincronia } from './ganchos.ts'
import { FormularioDeLogin, TelaDeLogin } from './telas/Entrar.tsx'
import { TelaDaAutomacao } from './telas/TelaDaAutomacao.tsx'
import { TelaDaFatura } from './telas/TelaDaFatura.tsx'
import { TelaDeAjustes } from './telas/TelaDeAjustes.tsx'
import { TelaDeComparar } from './telas/TelaDeComparar.tsx'
import { TelaDeEntradas } from './telas/TelaDeEntradas.tsx'
import { TelaDeImportar } from './telas/TelaDeImportar.tsx'
import { TelaDoMes } from './telas/TelaDoMes.tsx'
import { TelaDosGastos } from './telas/TelaDosGastos.tsx'

export function App() {
  // undefined: o banco ainda não respondeu. null: ninguém entrou.
  const sessao = useLiveQuery(async () => (await banco.sessao.get(UNICA)) ?? null)
  const { falha } = useEnvio()
  const [entrando, setEntrando] = useState(false)
  useSincronia(Boolean(sessao))

  if (!emDemonstracao) {
    if (sessao === undefined) return null
    if (sessao === null) return <TelaDeLogin />
    if (sessao.ultimaSincronia === null && !falha) {
      return <p className="carregando">Buscando seus dados.</p>
    }
  }

  return (
    <Router hook={useHashLocation}>
      <Situacao aoEntrar={() => setEntrando(true)} />
      <Telas />
      {entrando && (
        <Folha titulo="Entrar de novo" aoFechar={() => setEntrando(false)}>
          <FormularioDeLogin aoEntrar={() => setEntrando(false)} />
        </Folha>
      )}
    </Router>
  )
}

function Telas() {
  const mesAtual = mesDe(useHoje())
  return (
    <Switch>
      <Route path="/ajustes" component={TelaDeAjustes} />
      <Route path="/automacao" component={TelaDaAutomacao} />
      <Route path="/importar" component={TelaDeImportar} />
      <Route path="/:mes/gastos">
        {({ mes }) => <TelaDosGastos mes={ehMes(mes) ? mes : mesAtual} />}
      </Route>
      <Route path="/:mes/entradas">
        {({ mes }) => <TelaDeEntradas mes={ehMes(mes) ? mes : mesAtual} />}
      </Route>
      <Route path="/:mes/comparar">
        {({ mes }) => <TelaDeComparar mes={ehMes(mes) ? mes : mesAtual} />}
      </Route>
      <Route path="/:mes/fatura/:conta">
        {({ mes, conta }) => <TelaDaFatura mes={ehMes(mes) ? mes : mesAtual} id={conta} />}
      </Route>
      <Route path="/:mes">
        {({ mes }) => (ehMes(mes) ? <TelaDoMes key={mes} mes={mes} /> : <Redirect to="/" />)}
      </Route>
      <Route>
        <TelaDoMes mes={mesAtual} />
      </Route>
    </Switch>
  )
}
