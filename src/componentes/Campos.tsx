import type { InputHTMLAttributes, ReactNode } from 'react'
import { formatar, lerDigitado } from '../dominio/dinheiro.ts'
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

interface PropsCampoDeValor extends Omit<PropsCampo, 'value' | 'onChange'> {
  valor: Centavos | null
  aoMudar: (valor: Centavos | null) => void
}

/** Campo de dinheiro, sempre escrito em reais enquanto a pessoa digita. */
export function CampoDeValor({ valor, aoMudar, ...resto }: PropsCampoDeValor) {
  return (
    <Campo
      inputMode="numeric"
      autoComplete="off"
      placeholder={formatar(0)}
      required
      {...resto}
      value={valor === null ? '' : formatar(valor)}
      onChange={(evento) => aoMudar(lerDigitado(evento.target.value, valor))}
    />
  )
}

export const SEM_VALOR = 'Digite um valor maior que zero.'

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
