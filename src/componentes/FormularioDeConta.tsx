import { type FormEvent, useState } from 'react'
import { lerAjustes } from '../dados/ajustes.ts'
import { banco } from '../dados/atual.ts'
import { mudar } from '../dados/banco.ts'
import { recebimento } from '../dados/entradas.ts'
import {
  entradasDoMes,
  mesDaUltimaParcela,
  mesDoVencimento,
  parcelaNoMes,
} from '../dominio/contas.ts'
import { dataNoMes, diaEMes, mesDe, nomeDoMes } from '../dominio/datas.ts'
import type { Conta, Mes } from '../dominio/tipos.ts'
import { useHoje } from '../ganchos.ts'
import { Campo, CampoDeValor, Erro, Escolha, SEM_VALOR } from './Campos.tsx'
import { Confirmar, Folha } from './Folha.tsx'
import { EscolhaDeCor } from './Selo.tsx'

const TIPOS: { valor: Conta['tipo']; texto: string }[] = [
  { valor: 'fixa', texto: 'Conta fixa' },
  { valor: 'fatura', texto: 'Fatura do cartão' },
]

const REPETICOES = (mes: string) =>
  [
    { valor: 'sempre', texto: 'Todo mês' },
    { valor: 'uma vez', texto: `Só em ${mes}` },
  ] as const

const TEXTOS = {
  conta: {
    coisa: 'conta',
    dia: 'Vence no dia',
    parcelada: 'É um parcelamento',
    some: 'A conta e todos os pagamentos dela somem',
  },
  entrada: {
    coisa: 'entrada',
    dia: 'Cai no dia',
    parcelada: 'Tem um número certo de parcelas',
    some: 'A entrada e todos os recebimentos dela somem',
  },
}

interface Props {
  conta?: Conta
  /** Uma conta nova pode ser dinheiro que entra. */
  entrada?: boolean
  /** Mês aberto na tela: é nele que uma conta nova começa. */
  mes: Mes
  aoFechar: () => void
}

export function FormularioDeConta({ conta, entrada = false, mes, aoFechar }: Props) {
  const hoje = useHoje()
  const ehEntrada = conta ? conta.tipo === 'entrada' : entrada
  const textos = TEXTOS[ehEntrada ? 'entrada' : 'conta']
  /** Uma entrada conta no mês em que cai. Uma conta pode vencer no mês seguinte. */
  const mesDoDia = (dia: number) => (ehEntrada ? mes : mesDoVencimento(dia, mes))
  const parcelaAtual = conta ? parcelaNoMes(conta, mesDoDia(conta.dia)) : null
  const [nome, setNome] = useState(conta?.nome ?? '')
  const [tipo, setTipo] = useState<Conta['tipo']>(conta?.tipo ?? (entrada ? 'entrada' : 'fixa'))
  const [valor, setValor] = useState(conta?.valor || null)
  const [dia, setDia] = useState(conta ? String(conta.dia) : '')
  const [parcelada, setParcelada] = useState(parcelaAtual !== null)
  const [numero, setNumero] = useState(String(parcelaAtual?.numero ?? 1))
  const [total, setTotal] = useState(String(parcelaAtual?.total ?? ''))
  const [cor, setCor] = useState(conta?.cor ?? null)
  const [erro, setErro] = useState('')
  const [confirmando, setConfirmando] = useState<'encerrar' | 'apagar' | null>(null)
  const esteMes = nomeDoMes(mes, hoje)
  const vence = mesDoDia(Number(dia))
  const diaValido = Number(dia) >= 1 && Number(dia) <= 31
  const [repeticao, setRepeticao] = useState<'sempre' | 'uma vez'>(
    ehEntrada && conta && conta.desde === conta.ate && !conta.parcelas ? 'uma vez' : 'sempre',
  )
  const umaVez = repeticao === 'uma vez'
  const [recebida, setRecebida] = useState(true)
  const podeTerCaido = !conta && umaVez && diaValido && dataNoMes(mes, Number(dia)) <= hoje

  function escolherRepeticao(nova: typeof repeticao) {
    setRepeticao(nova)
    setParcelada(false)
    // Um extra quase sempre é anotado no dia em que cai.
    if (nova === 'uma vez' && !dia && mesDe(hoje) === mes) setDia(String(Number(hoje.slice(8))))
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    // A fatura pode começar em zero, porque o valor só se sabe no fechamento.
    if (tipo !== 'fatura' && !valor) return setErro(SEM_VALOR)
    const parcela = { numero: Number(numero), total: Number(total) }
    if (parcelada && parcela.numero > parcela.total) {
      return setErro('A parcela deste mês não pode passar do total.')
    }

    const ateAntes = conta?.parcelas ? null : (conta?.ate ?? null)
    const dados: Conta = {
      id: conta?.id ?? crypto.randomUUID(),
      nome: nome.trim(),
      tipo,
      valor: valor ?? 0,
      dia: Number(dia),
      desde: conta?.desde ?? vence,
      ate: parcelada ? mesDaUltimaParcela(vence, parcela) : !conta && umaVez ? vence : ateAntes,
      parcelas: parcelada ? parcela.total : null,
      cor,
    }
    const [doMes] = podeTerCaido && recebida ? entradasDoMes([dados], [], mes) : []
    const { separar } = await lerAjustes(banco)
    await mudar(
      banco,
      { tabela: 'contas', acao: 'gravar', dados },
      ...(doMes ? recebimento(doMes, doMes.vencimento, separar) : []),
    )
    aoFechar()
  }

  async function encerrar(existente: Conta) {
    // Encerrada antes do fim, deixa de ser um parcelamento.
    const ate = mesDoDia(existente.dia)
    const dados: Conta = { ...existente, ate, parcelas: null }
    await mudar(banco, { tabela: 'contas', acao: 'gravar', dados })
    aoFechar()
  }

  async function apagar({ id }: Conta) {
    await mudar(banco, { tabela: 'contas', acao: 'apagar', dados: { id } })
    aoFechar()
  }

  if (conta && confirmando === 'encerrar') {
    return (
      <Confirmar
        titulo={`Encerrar ${conta.nome}?`}
        texto={`O último mês será ${esteMes}. Os meses anteriores continuam iguais.`}
        acao={`Encerrar ${textos.coisa}`}
        aoConfirmar={() => void encerrar(conta)}
        aoFechar={() => setConfirmando(null)}
      />
    )
  }
  if (conta && confirmando === 'apagar') {
    return (
      <Confirmar
        titulo={`Apagar ${conta.nome}?`}
        texto={`${textos.some} de todos os meses. Não dá para desfazer.`}
        acao={`Apagar ${textos.coisa}`}
        aoConfirmar={() => void apagar(conta)}
        aoFechar={() => setConfirmando(null)}
      />
    )
  }

  return (
    <Folha titulo={`${conta ? 'Editar' : 'Nova'} ${textos.coisa}`} aoFechar={aoFechar}>
      <form onSubmit={(evento) => void salvar(evento)}>
        {!ehEntrada && (
          <Escolha rotulo="Tipo" nome="tipo" opcoes={TIPOS} escolhida={tipo} aoEscolher={setTipo} />
        )}
        {ehEntrada && !conta && (
          <Escolha
            rotulo="Quando entra"
            nome="repeticao"
            opcoes={REPETICOES(esteMes)}
            escolhida={repeticao}
            aoEscolher={escolherRepeticao}
          />
        )}
        {tipo === 'fatura' && (
          <p className="apoio">
            Aparece no que falta pagar, mas não soma no total do mês, porque as compras do cartão já
            contam.
          </p>
        )}
        <Campo
          rotulo="Nome"
          required
          maxLength={60}
          value={nome}
          onChange={(evento) => setNome(evento.target.value)}
        />
        <div className="dupla">
          <CampoDeValor
            rotulo={umaVez ? 'Valor' : 'Valor por mês'}
            required={tipo !== 'fatura'}
            valor={valor}
            aoMudar={setValor}
          />
          <Campo
            rotulo={textos.dia}
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required
            value={dia}
            onChange={(evento) => setDia(evento.target.value)}
          />
        </div>
        {diaValido && !ehEntrada && (
          <p className="apoio">
            A conta de {esteMes} vence em {diaEMes(dataNoMes(vence, Number(dia)))}.
          </p>
        )}
        {podeTerCaido && (
          <label className="marcar">
            <input
              type="checkbox"
              checked={recebida}
              onChange={(evento) => setRecebida(evento.target.checked)}
            />
            <span>Já recebi</span>
          </label>
        )}
        {!umaVez && (
          <label className="marcar">
            <input
              type="checkbox"
              checked={parcelada}
              onChange={(evento) => setParcelada(evento.target.checked)}
            />
            <span>{textos.parcelada}</span>
          </label>
        )}
        {parcelada && (
          <div className="dupla">
            <Campo
              rotulo={`Parcela de ${esteMes}`}
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={numero}
              onChange={(evento) => setNumero(evento.target.value)}
            />
            <Campo
              rotulo="Total de parcelas"
              type="number"
              inputMode="numeric"
              min={2}
              max={600}
              required
              value={total}
              onChange={(evento) => setTotal(evento.target.value)}
            />
          </div>
        )}
        <EscolhaDeCor nome={nome} cor={cor} aoEscolher={setCor} />
        <Erro>{erro}</Erro>
        <button type="submit" className="botao">
          Salvar {textos.coisa}
        </button>
        {conta && (
          <div className="linha">
            {!umaVez && (
              <button type="button" className="discreto" onClick={() => setConfirmando('encerrar')}>
                Encerrar {textos.coisa}
              </button>
            )}
            <button
              type="button"
              className="discreto apagar"
              onClick={() => setConfirmando('apagar')}
            >
              Apagar {textos.coisa}
            </button>
          </div>
        )}
      </form>
    </Folha>
  )
}
