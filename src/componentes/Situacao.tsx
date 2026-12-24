import { emDemonstracao } from '../dados/atual.ts'
import { enviarAgora } from '../dados/envio.ts'
import { useEnvio, usePendencias } from '../ganchos.ts'

const quantas = (n: number) => (n === 1 ? '1 mudança será enviada' : `${n} mudanças serão enviadas`)

/** Só aparece quando há algo a dizer: demonstração, falta de internet ou falha. */
export function Situacao({ aoEntrar }: { aoEntrar: () => void }) {
  const { falha } = useEnvio()
  const pendencias = usePendencias()

  if (emDemonstracao) return <p className="situacao">Demonstração com dados inventados.</p>
  if (!falha) return null
  return (
    <div className="situacao" role="status">
      <p>
        {falha.message}
        {falha.tipo !== 'conta' && pendencias > 0 && ` ${quantas(pendencias)} depois.`}
      </p>
      {falha.tipo === 'conta' && (
        <button type="button" className="discreto" onClick={aoEntrar}>
          Entrar
        </button>
      )}
      {falha.tipo === 'servidor' && (
        <button type="button" className="discreto" onClick={() => void enviarAgora()}>
          Tentar agora
        </button>
      )}
    </div>
  )
}
