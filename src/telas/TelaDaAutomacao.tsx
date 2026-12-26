import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'wouter'
import { Erro, Escolha } from '../componentes/Campos.tsx'
import { Confirmar } from '../componentes/Folha.tsx'
import { banco } from '../dados/atual.ts'
import { UNICA } from '../dados/banco.ts'
import { enviarAgora } from '../dados/envio.ts'
import { criarChave, envioDoAtalho, FalhaNaNuvem } from '../dados/nuvem.ts'
import { LUGAR_DA_CHAVE, type Origem, textoDoAtalho } from '../dominio/atalho.ts'
import { diaEHora } from '../dominio/datas.ts'
import type { Chave } from '../dominio/tipos.ts'

const GUIA = 'https://github.com/LucasFreitass/gastei/blob/main/docs/automacao.md'

const ORIGENS: { valor: Origem; texto: string }[] = [
  { valor: 'carteira', texto: 'Carteira' },
  { valor: 'notificacao', texto: 'Aviso do banco' },
]

const ALCANCE: Record<Origem, string> = {
  carteira: 'Anota os pagamentos por aproximação feitos com o iPhone.',
  notificacao: 'Anota toda compra que o app do banco avisar. Precisa do iOS 27.',
}

export function TelaDaAutomacao() {
  const chave = useLiveQuery(async () => (await banco.chave.get(UNICA)) ?? null)
  const [origem, setOrigem] = useState<Origem>('carteira')
  if (chave === undefined) return null

  return (
    <main>
      <nav className="linha">
        <Link href="/ajustes">‹ Voltar</Link>
      </nav>
      <section>
        <h1>Automação do iPhone</h1>
        <p>A compra no cartão é anotada na hora, com o app fechado.</p>
        <p className="apoio">{situacao(chave)}</p>
      </section>

      <section className="passo">
        <h2>1. Crie o atalho</h2>
        <Escolha
          rotulo="O que avisa da compra"
          nome="origem"
          opcoes={ORIGENS}
          escolhida={origem}
          aoEscolher={setOrigem}
        />
        <p className="apoio">
          {ALCANCE[origem]} Use só uma das duas, para a compra não entrar repetida.
        </p>
        <p>
          Copie o texto, crie um atalho novo no app Atalhos e cole na descrição. Se o seu iPhone não
          tiver esse campo, siga o{' '}
          <a href={GUIA} target="_blank" rel="noreferrer">
            passo a passo
          </a>
          .
        </p>
        <Copiar rotulo="Copiar texto do atalho" texto={textoDoAtalho(origem, envioDoAtalho)} />
      </section>

      <NovaChave existe={chave !== null} />

      <section className="passo">
        <h2>3. Faça um teste</h2>
        <p>
          Toque em ▶ no atalho e permita a conexão. Um aviso sem valor nem loja deve aparecer na
          tela do mês: a ligação funciona. Toque em Conferir e depois em Não é um gasto, para
          apagar.
        </p>
      </section>
    </main>
  )
}

function situacao(chave: Chave | null): string {
  if (!chave) return 'Ainda não configurada.'
  if (!chave.usadaEm) return 'Chave criada. Esperando a primeira compra.'
  return `Última compra recebida em ${diaEHora(chave.usadaEm)}.`
}

function NovaChave({ existe }: { existe: boolean }) {
  const [nova, setNova] = useState('')
  const [trocando, setTrocando] = useState(false)
  const [erro, setErro] = useState('')

  async function criar() {
    setTrocando(false)
    setErro('')
    try {
      setNova(await criarChave())
      void enviarAgora()
    } catch (falha) {
      setErro(falha instanceof FalhaNaNuvem ? falha.message : 'Não foi possível criar a chave.')
    }
  }

  return (
    <section className="passo">
      <h2>2. Cole a chave</h2>
      <p>
        No atalho, troque {LUGAR_DA_CHAVE} pela sua chave. Ela só consegue adicionar gastos: não lê
        nem altera nada.
      </p>
      {nova ? (
        <>
          <output className="chave">{nova}</output>
          <Copiar rotulo="Copiar chave" texto={nova} />
          <p className="apoio">Copie agora. Por segurança, ela não aparece de novo.</p>
        </>
      ) : (
        <button
          type="button"
          className="botao"
          onClick={() => (existe ? setTrocando(true) : void criar())}
        >
          {existe ? 'Trocar a chave' : 'Criar chave'}
        </button>
      )}
      <Erro>{erro}</Erro>
      {trocando && (
        <Confirmar
          titulo="Trocar a chave?"
          texto="A chave atual para de funcionar, e o atalho só volta a anotar com a nova."
          acao="Trocar"
          aoConfirmar={() => void criar()}
          aoFechar={() => setTrocando(false)}
        />
      )}
    </section>
  )
}

function Copiar({ rotulo, texto }: { rotulo: string; texto: string }) {
  const [copiado, setCopiado] = useState('')
  return (
    <button
      type="button"
      className="botao"
      onClick={() => void navigator.clipboard.writeText(texto).then(() => setCopiado(texto))}
    >
      {copiado === texto ? 'Copiado' : rotulo}
    </button>
  )
}
