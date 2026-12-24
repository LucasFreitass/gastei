import type { InputHTMLAttributes, ReactNode } from 'react'
import { formatar, lerValor } from '../dominio/dinheiro.ts'
import type { Centavos } from '../dominio/tipos.ts'

type PropsCampo = InputHTMLAttributes<HTMLInputElement> & { rotulo: string }

export function Campo({ rotulo, ...resto }: PropsCampo) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      <input {...resto} />
    </label>
  )
}

/** Campo de dinheiro. O texto fica como a pessoa digitou até salvar. */
export function CampoDeValor(props: PropsCampo) {
  return <Campo inputMode="decimal" autoComplete="off" placeholder="0,00" required {...props} />
}

/** O valor como texto para editar: "1.234,56", sem o "R$". */
export const paraEditar = (valor: Centavos): string => formatar(valor).replace(/[^\d.,-]/g, '')

/** Lê um valor maior que zero. */
export function lerPositivo(texto: string): Centavos | null {
  const valor = lerValor(texto)
  return valor !== null && valor > 0 ? valor : null
}

export const VALOR_INVALIDO = 'Digite um valor, como 12,50.'

interface PropsEscolha<T extends string> {
  rotulo: string
  nome: string
  opcoes: readonly { valor: T; texto: string }[]
  escolhida: T
  aoEscolher: (valor: T) => void
}

export function Escolha<T extends string>(props: PropsEscolha<T>) {
  const { rotulo, nome, opcoes, escolhida, aoEscolher } = props
  return (
    <fieldset className="escolha">
      <legend>{rotulo}</legend>
      {opcoes.map(({ valor, texto }) => (
        <label key={valor}>
          <input
            type="radio"
            name={nome}
            checked={valor === escolhida}
            onChange={() => aoEscolher(valor)}
          />
          <span>{texto}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function Erro({ children }: { children: ReactNode }) {
  return children ? (
    <p className="erro" role="alert">
      {children}
    </p>
  ) : null
}
