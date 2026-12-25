import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Avisos } from '../componentes/Avisos.tsx'
import { Campo, CampoDeValor } from '../componentes/Campos.tsx'
import { Confirmar } from '../componentes/Folha.tsx'
import { apagarCategoria, lerAjustes } from '../dados/ajustes.ts'
import { banco, emDemonstracao } from '../dados/atual.ts'
import { desligarAvisos } from '../dados/avisos.ts'
import { esvaziar, mudar, UNICA } from '../dados/banco.ts'
import { sair } from '../dados/nuvem.ts'
import {
  incluirCategoria,
  listarCategorias,
  TAMANHO_DO_NOME,
  veioNoApp,
} from '../dominio/categorias.ts'
import type { Ajustes, Categoria } from '../dominio/tipos.ts'
import { usePendencias } from '../ganchos.ts'

export function TelaDeAjustes() {
  // Espera o banco para os campos já nascerem com o que está salvo.
  const lido = useLiveQuery(async () => ({
    ajustes: await lerAjustes(banco),
    sessao: await banco.sessao.get(UNICA),
  }))
  if (!lido) return null

  return (
    <main className="lado-a-lado">
      <nav className="linha">
        <Link href="/">‹ Voltar</Link>
      </nav>
      <h1>Ajustes</h1>
      <Formulario ajustes={lido.ajustes} />
      {!emDemonstracao && lido.sessao && (
        <div className="painel principal">
          <Avisos ajustes={lido.ajustes} aparelho={lido.sessao.aparelho} />
          <section>
            <h2>Automação do iPhone</h2>
            <p className="apoio">Anota a compra no cartão na hora, com o app fechado.</p>
            <Link href="/automacao" className="atalho">
              Configurar
            </Link>
          </section>
          <Conta email={lido.sessao.email} />
        </div>
      )}
    </main>
  )
}

function Formulario({ ajustes }: { ajustes: Ajustes }) {
  const [, irPara] = useLocation()
  const [limite, setLimite] = useState(ajustes.limiteDiaADia)
  const [nomes, setNomes] = useState(ajustes.nomes)
  const [nova, setNova] = useState('')
  const [apagando, setApagando] = useState<Categoria | null>(null)

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    // Um campo vazio volta ao nome original. As categorias criadas ficam sempre.
    const escritos: Ajustes['nomes'] = Object.fromEntries(
      Object.entries(nomes)
        .map(([categoria, nome]) => [categoria, nome.trim() || categoria] as const)
        .filter(([categoria, nome]) => nome !== categoria || !veioNoApp(categoria)),
    )
    await mudar(banco, {
      tabela: 'ajustes',
      acao: 'gravar',
      dados: {
        ...ajustes,
        limiteDiaADia: limite || null,
        nomes: nova.trim() ? incluirCategoria(escritos, nova).nomes : escritos,
      },
    })
    irPara('/')
  }

  async function apagar(categoria: Categoria) {
    await apagarCategoria(banco, categoria)
    const { [categoria]: _, ...resto } = nomes
    setNomes(resto)
    setApagando(null)
  }

  return (
    <form onSubmit={(evento) => void salvar(evento)}>
      <CampoDeValor
        rotulo="Limite do dia a dia, por mês"
        className="grande"
        required={false}
        valor={limite}
        aoMudar={setLimite}
      />
      <p className="apoio">
        Mercado, comida fora, combustível e outras compras. Contas fixas, parcelas e assinaturas
        ficam de fora, porque já estavam decididas antes de o mês começar.
      </p>
      <details className="grupo">
        <summary>
          <span className="abre">Categorias</span>
        </summary>
        <div className="categorias">
          <Campo
            rotulo="Nova categoria"
            placeholder="Roupas, por exemplo"
            maxLength={TAMANHO_DO_NOME}
            value={nova}
            onChange={(evento) => setNova(evento.target.value)}
          />
          {listarCategorias(ajustes.nomes).map((categoria) => (
            <div key={categoria}>
              <Campo
                rotulo={categoria}
                maxLength={TAMANHO_DO_NOME}
                placeholder={categoria}
                value={nomes[categoria] ?? ''}
                onChange={(evento) => setNomes({ ...nomes, [categoria]: evento.target.value })}
              />
              {!veioNoApp(categoria) && (
                <button
                  type="button"
                  className="discreto apagar"
                  onClick={() => setApagando(categoria)}
                >
                  Apagar {ajustes.nomes[categoria]}
                </button>
              )}
            </div>
          ))}
        </div>
      </details>
      {apagando !== null && (
        <Confirmar
          titulo={`Apagar ${ajustes.nomes[apagando]}?`}
          texto="Os gastos dela não são apagados: passam para Outros."
          acao="Apagar categoria"
          aoConfirmar={() => void apagar(apagando)}
          aoFechar={() => setApagando(null)}
        />
      )}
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
    await desligarAvisos()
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
