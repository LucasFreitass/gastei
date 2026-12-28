import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { useTelaLarga } from '../ganchos.ts'
import { prenderFundo } from './fundo.ts'

interface Props {
  titulo: string
  aoFechar: () => void
  children: ReactNode
}

/** Painel que sobe de baixo ou, na tela larga, abre no centro. O dialog prende o foco. */
export function Folha({ titulo, aoFechar, children }: Props) {
  const referencia = useRef<HTMLDialogElement>(null)
  // Selecionar um texto com o mouse e soltar fora também conta como clique no fundo.
  const apertouFora = useRef(false)

  const larga = useRef(useTelaLarga())

  // Fecha antes de sair da página. Só assim o foco volta para o botão que abriu.
  useLayoutEffect(() => {
    const dialogo = referencia.current
    if (!dialogo) return
    if (!dialogo.open) dialogo.showModal()
    // Com teclado, dá para digitar direto. No celular, o teclado cobriria a folha.
    if (larga.current) dialogo.querySelector<HTMLInputElement>('input:not([type=radio])')?.focus()
    // Na tela larga, as colunas ficam presas ao rolar e sairiam do lugar.
    const soltar = larga.current ? undefined : prenderFundo()
    return () => {
      dialogo.close()
      soltar?.()
    }
  }, [])

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: o dialog já fecha com Esc
    <dialog
      ref={referencia}
      className="folha"
      aria-label={titulo}
      onCancel={(evento) => {
        evento.preventDefault()
        aoFechar()
      }}
      onClose={() => {
        // Alguns navegadores fecham no segundo Esc sem avisar antes.
        if (referencia.current && !referencia.current.open) aoFechar()
      }}
      onPointerDown={(evento) => {
        apertouFora.current = evento.target === evento.currentTarget
      }}
      onClick={(evento) => {
        if (apertouFora.current && evento.target === evento.currentTarget) aoFechar()
      }}
    >
      <div className="folha-conteudo">
        <header className="linha">
          <h2>{titulo}</h2>
          <button type="button" className="discreto" onClick={aoFechar}>
            Fechar
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

interface PropsConfirmar {
  titulo: string
  texto: string
  acao: string
  aoConfirmar: () => void
  aoFechar: () => void
}

export function Confirmar({ titulo, texto, acao, aoConfirmar, aoFechar }: PropsConfirmar) {
  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <p>{texto}</p>
      <button type="button" className="botao perigo" onClick={aoConfirmar}>
        {acao}
      </button>
    </Folha>
  )
}
