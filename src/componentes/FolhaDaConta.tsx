import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { nomeDoMes } from '../dominio/datas.ts'
import { lerValor } from '../dominio/dinheiro.ts'
import type { ContaDoMes, Mes } from '../dominio/tipos.ts'
import { useHoje } from '../ganchos.ts'
import { CampoDeValor, Erro, paraEditar, VALOR_INVALIDO } from './Campos.tsx'
import { Folha } from './Folha.tsx'
import { FormularioDeConta } from './FormularioDeConta.tsx'

interface Props {
  conta: ContaDoMes
  mes: Mes
  aoFechar: () => void
}

/** Muda o valor só de um mês, como a conta de luz, ou abre a conta inteira. */
export function FolhaDaConta({ conta, mes, aoFechar }: Props) {
  const inteira = useLiveQuery(() => banco.contas.get(conta.id), [conta.id])
  const [valor, setValor] = useState(conta.valor ? paraEditar(conta.valor) : '')
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState(false)
  const esteMes = nomeDoMes(mes, useHoje())

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    const centavos = lerValor(valor)
    if (centavos === null || centavos < 0) return setErro(VALOR_INVALIDO)
    await mudar(banco, {
      tabela: 'registros',
      acao: 'gravar',
      dados: { conta: conta.id, mes, valor: centavos, pagaEm: conta.pagaEm },
    })
    aoFechar()
  }

  if (editando && inteira)
    return <FormularioDeConta conta={inteira} mes={mes} aoFechar={aoFechar} />

  return (
    <Folha titulo={conta.nome} aoFechar={aoFechar}>
      <form onSubmit={(evento) => void salvar(evento)}>
        <CampoDeValor
          rotulo={`Valor em ${esteMes}`}
          className="grande"
          value={valor}
          onChange={(evento) => setValor(evento.target.value)}
        />
        <p className="apoio">Muda só este mês. Os outros continuam com o valor da conta.</p>
        <Erro>{erro}</Erro>
        <button type="submit" className="botao">
          Salvar valor
        </button>
        <button type="button" className="discreto" onClick={() => setEditando(true)}>
          Editar a conta em todos os meses
        </button>
      </form>
    </Folha>
  )
}
