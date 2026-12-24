import { type ReactNode, useEffect, useRef } from 'react'

interface Props {
  titulo: string
  aoFechar: () => void
  children: ReactNode
}

/** Painel que sobe de baixo. Usa dialog para prender o foco e fechar com Esc. */
export function Folha({ titulo, aoFechar, children }: Props) {
  const referencia = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialogo = referencia.current
    if (dialogo && !dialogo.open) dialogo.showModal()
    return () => dialogo?.close()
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
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) aoFechar()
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
