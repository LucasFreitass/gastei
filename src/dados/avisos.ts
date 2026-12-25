import { banco } from './atual.ts'
import { UNICA } from './banco.ts'
import { chaveDosAvisos, esquecerAparelho, guardarAparelho, testarAviso } from './nuvem.ts'

export type SituacaoDosAvisos = 'sem suporte' | 'bloqueados' | 'desligados' | 'ligados'

/** O aparelho é o endereço de entrega, guardado na sessão quando a pessoa liga. */
export function situacaoDosAvisos(aparelho: string | undefined): SituacaoDosAvisos {
  // No iPhone, só o app aberto pela Tela de Início tem os dois.
  if (!('PushManager' in window && 'Notification' in window)) return 'sem suporte'
  if (Notification.permission === 'denied') return 'bloqueados'
  return aparelho && Notification.permission === 'granted' ? 'ligados' : 'desligados'
}

/** Pede a permissão. O iPhone só mostra o pedido se ele vier direto do toque. */
export async function ligarAvisos(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') return
  await inscrever()
  await testarAvisos()
}

export async function testarAvisos(): Promise<void> {
  const sessao = await banco.sessao.get(UNICA)
  if (!(await testarAviso(sessao?.aparelho ?? ''))) {
    throw new Error('O teste não foi entregue. Desligue os avisos, ligue de novo e repita.')
  }
}

export async function desligarAvisos(): Promise<void> {
  const inscricao = await lerInscricao()
  if (inscricao) {
    // Basta um dos dois dar certo. Uma falha aqui não pode impedir a pessoa de sair.
    await inscricao.unsubscribe().catch(() => {})
    await esquecerAparelho(inscricao.endpoint).catch(() => {})
  }
  await banco.sessao.update(UNICA, { aparelho: undefined })
}

/** O navegador pode trocar o endereço sem avisar. Confere a cada abertura do app. */
export async function renovarAvisos(): Promise<void> {
  const aparelho = (await banco.sessao.get(UNICA))?.aparelho
  if (situacaoDosAvisos(aparelho) !== 'ligados') return
  const inscricao = await lerInscricao()
  if (!inscricao) await inscrever()
  else if (inscricao.endpoint !== aparelho) await guardar(inscricao)
}

const lerInscricao = async () =>
  (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()

async function inscrever(): Promise<void> {
  const { pushManager } = await navigator.serviceWorker.ready
  const applicationServerKey = await chaveDosAvisos()
  // O navegador recusa uma chave diferente da que ele já tem.
  await (await pushManager.getSubscription())?.unsubscribe()
  await guardar(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }))
}

async function guardar(inscricao: PushSubscription): Promise<void> {
  const { p256dh = '', auth = '' } = inscricao.toJSON().keys ?? {}
  await guardarAparelho({ p_endereco: inscricao.endpoint, p_p256dh: p256dh, p_auth: auth })
  await banco.sessao.update(UNICA, { aparelho: inscricao.endpoint })
}
