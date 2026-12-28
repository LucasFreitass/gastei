import { useLiveQuery } from 'dexie-react-hooks'
import { type FormEvent, useState } from 'react'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { receber } from '../dados/entradas.ts'
import { mesDe, nomeDoMes } from '../dominio/datas.ts'
import type { Centavos, ContaDoMes, Mes } from '../dominio/tipos.ts'
import { useHoje } from '../ganchos.ts'
import { CampoDeValor } from './Campos.tsx'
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
  const [valor, setValor] = useState<Centavos | null>(conta.valor || null)
  const [editando, setEditando] = useState(false)
  const esteMes = nomeDoMes(mes, useHoje())

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (valor === null) return
    if (conta.tipo === 'entrada' && conta.pagaEm) {
      // A parte separada acompanha o valor que caiu de verdade.
      await receber(banco, { ...conta, valor }, conta.pagaEm)
    } else {
      await mudar(banco, {
        tabela: 'registros',
        acao: 'gravar',
        dados: {
          conta: conta.id,
          mes: mesDe(conta.vencimento),
          // O valor digitado é o total. O guardado é sem as compras que o app soma.
          valor: conta.pagaEm ? valor : valor - conta.aConfirmar,
          pagaEm: conta.pagaEm,
          fechada: conta.fechada,
        },
      })
    }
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
          valor={valor}
          aoMudar={setValor}
        />
        <p className="apoio">Muda só este mês. Os outros continuam iguais.</p>
        <button type="submit" className="botao">
          Salvar valor
        </button>
        <button type="button" className="discreto" onClick={() => setEditando(true)}>
          {conta.tipo === 'entrada'
            ? 'Editar a entrada em todos os meses'
            : 'Editar a conta em todos os meses'}
        </button>
      </form>
    </Folha>
  )
}
