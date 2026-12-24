import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { Link, useLocation } from 'wouter'
import {
  Campo,
  CampoDeValor,
  Erro,
  lerPositivo,
  paraEditar,
  VALOR_INVALIDO,
} from '../componentes/Campos.tsx'
import { Confirmar } from '../componentes/Folha.tsx'
import { banco, emDemonstracao } from '../dados/atual.ts'
import { esvaziar, mudar, UNICA } from '../dados/banco.ts'
import { sair } from '../dados/nuvem.ts'
import { type Ajustes, CATEGORIAS } from '../dominio/tipos.ts'
import { usePendencias } from '../ganchos.ts'

export function TelaDeAjustes() {
  // Espera o banco para os campos já nascerem com o que está salvo.
  const lido = useLiveQuery(async () => ({
    ajustes: (await banco.ajustes.get(UNICA)) ?? { limiteDiaADia: null, nomes: {} },
    sessao: await banco.sessao.get(UNICA),
  }))
  if (!lido) return null

  return (
    <main>
      <nav className="linha">
        <Link href="/">‹ Voltar</Link>
      </nav>
      <h1>Ajustes</h1>
      <Formulario ajustes={lido.ajustes} />
      {!emDemonstracao && lido.sessao && <Conta email={lido.sessao.email} />}
    </main>
  )
}

function Formulario({ ajustes }: { ajustes: Ajustes }) {
  const [, irPara] = useLocation()
  const [limite, setLimite] = useState(
    ajustes.limiteDiaADia ? paraEditar(ajustes.limiteDiaADia) : '',
  )
  const [nomes, setNomes] = useState(ajustes.nomes)
  const [erro, setErro] = useState('')

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    const limiteDiaADia = limite.trim() ? lerPositivo(limite) : null
    if (limite.trim() && limiteDiaADia === null) return setErro(VALOR_INVALIDO)
    const mudados = Object.entries(nomes)
      .map(([categoria, nome]) => [categoria, nome.trim()])
      .filter(([categoria, nome]) => nome && nome !== categoria)
    await mudar(banco, {
      tabela: 'ajustes',
      acao: 'gravar',
      dados: { limiteDiaADia, nomes: Object.fromEntries(mudados) },
    })
    irPara('/')
  }

  return (
    <form onSubmit={(evento) => void salvar(evento)}>
      <CampoDeValor
        rotulo="Limite do dia a dia, por mês"
        className="grande"
        required={false}
        value={limite}
        onChange={(evento) => setLimite(evento.target.value)}
      />
      <p className="apoio">
        Mercado, comida fora, combustível e outras compras. Contas fixas, parcelas e assinaturas
        ficam de fora, porque já estavam decididas antes de o mês começar.
      </p>
      <Erro>{erro}</Erro>
      <details className="grupo">
        <summary>
          <span className="abre">Nomes das categorias</span>
        </summary>
        {CATEGORIAS.map((categoria) => (
          <Campo
            key={categoria}
            rotulo={categoria}
            maxLength={30}
            placeholder={categoria}
            value={nomes[categoria] ?? ''}
            onChange={(evento) => setNomes({ ...nomes, [categoria]: evento.target.value })}
          />
        ))}
      </details>
      <button type="submit" className="botao">
        Salvar ajustes
      </button>
    </form>
  )
}

function Conta({ email }: { email: string }) {
  const pendencias = usePendencias()
  const [saindo, setSaindo] = useState(false)

  async function confirmar() {
    await sair()
    await esvaziar(banco)
  }

  return (
    <section>
      <h2>Conta</h2>
      <p className="apoio">{email}</p>
      <button type="button" className="discreto" onClick={() => setSaindo(true)}>
        Sair deste aparelho
      </button>
      {saindo && (
        <Confirmar
          titulo="Sair deste aparelho?"
          texto={
            pendencias > 0
              ? 'Há mudanças que ainda não foram enviadas, e elas serão perdidas. O resto continua na sua conta.'
              : 'Seus dados continuam guardados na sua conta.'
          }
          acao="Sair"
          aoConfirmar={() => void confirmar()}
          aoFechar={() => setSaindo(false)}
        />
      )}
    </section>
  )
}
