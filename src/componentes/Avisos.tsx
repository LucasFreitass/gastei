import { useState } from 'react'
import { banco } from '../dados/atual.ts'
import {
  desligarAvisos,
  ligarAvisos,
  type SituacaoDosAvisos,
  situacaoDosAvisos,
  testarAvisos,
} from '../dados/avisos.ts'
import { mudar } from '../dados/banco.ts'
import type { Ajustes } from '../dominio/tipos.ts'
import { Erro } from './Campos.tsx'

const EXPLICACAO: Record<SituacaoDosAvisos, string> = {
  'sem suporte':
    'Este navegador não recebe avisos. No iPhone, adicione o Gastei à Tela de Início e abra por lá.',
  bloqueados:
    'Os avisos do Gastei estão bloqueados. Para liberar, abra os ajustes do aparelho e procure o Gastei em Notificações.',
  desligados: 'Lembra das contas e do limite, mesmo com o app fechado.',
  ligados: 'Ligados neste aparelho.',
}

interface Props {
  ajustes: Ajustes
  /** Endereço de entrega deste aparelho, quando os avisos estão ligados nele. */
  aparelho: string | undefined
}

export function Avisos({ ajustes, aparelho }: Props) {
  const [ocupado, setOcupado] = useState(false)
  const [testado, setTestado] = useState(false)
  const [erro, setErro] = useState('')
  const situacao = situacaoDosAvisos(aparelho)

  async function fazer(acao: () => Promise<void>) {
    setOcupado(true)
    setTestado(false)
    setErro('')
    try {
      await acao()
      setTestado(acao === testarAvisos)
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não deu certo. Tente de novo.')
    }
    setOcupado(false)
  }

  const escolher = (tipo: keyof Ajustes['avisos'], querer: boolean) =>
    mudar(banco, {
      tabela: 'ajustes',
      acao: 'gravar',
      dados: { ...ajustes, avisos: { ...ajustes.avisos, [tipo]: querer } },
    })

  return (
    <section className="avisos">
      <div>
        <h2>Avisos</h2>
        <p className="apoio">{EXPLICACAO[situacao]}</p>
      </div>
      {situacao === 'desligados' && (
        <button
          type="button"
          className="atalho"
          disabled={ocupado}
          onClick={() => void fazer(ligarAvisos)}
        >
          {ocupado ? 'Ligando' : 'Ligar avisos'}
        </button>
      )}
      {situacao === 'ligados' && (
        <>
          <label className="marcar">
            <input
              type="checkbox"
              checked={ajustes.avisos.vencimento}
              onChange={(evento) => void escolher('vencimento', evento.target.checked)}
            />
            <span>
              Contas a pagar
              <small>Às 9h, na véspera e no dia do vencimento.</small>
            </span>
          </label>
          <label className="marcar">
            <input
              type="checkbox"
              checked={ajustes.avisos.limite}
              onChange={(evento) => void escolher('limite', evento.target.checked)}
            />
            <span>
              Limite do dia a dia
              <small>
                {ajustes.limiteDiaADia === null
                  ? 'Funciona depois que você escolher um limite.'
                  : 'Uma vez em 80% e outra em 100%.'}
              </small>
            </span>
          </label>
          <button
            type="button"
            className="atalho"
            disabled={ocupado}
            onClick={() => void fazer(testarAvisos)}
          >
            {testado ? 'Teste enviado' : 'Enviar um teste'}
          </button>
          <button
            type="button"
            className="discreto"
            disabled={ocupado}
            onClick={() => void fazer(desligarAvisos)}
          >
            Desligar neste aparelho
          </button>
        </>
      )}
      <Erro>{erro}</Erro>
    </section>
  )
}
