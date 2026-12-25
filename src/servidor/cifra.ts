/**
 * A cifra dos avisos: RFC 8291 para a mensagem e RFC 8292 para provar quem
 * envia. Usa só o WebCrypto, que existe na função, no navegador e nos testes.
 */

export interface Aparelho {
  endereco: string
  p256dh: string
  auth: string
}

/** A chave com que o servidor se identifica nos serviços de entrega. */
export interface Identidade {
  publica: string
  privada: JsonWebKey
}

type Bytes = Uint8Array<ArrayBuffer>

const CURVA = { name: 'ECDH', namedCurve: 'P-256' }
const ASSINATURA = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }
/** Uma mensagem inteira cabe em um registro só. */
const TAMANHO_DO_REGISTRO = [0, 0, 0x10, 0]
const FIM_DA_MENSAGEM = 2
const VALIDADE_DA_ASSINATURA = 12 * 3600

const emBytes = (texto: string): Bytes => new TextEncoder().encode(texto)

export const deBase64 = (texto: string): Bytes =>
  Uint8Array.from(atob(texto.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

export const emBase64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

const juntar = (...partes: ArrayLike<number>[]): Bytes =>
  new Uint8Array(partes.flatMap((parte) => Array.from(parte)))

const publicaDe = async (par: CryptoKeyPair): Promise<Bytes> =>
  new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))

const gerarPar = () =>
  crypto.subtle.generateKey(CURVA, true, ['deriveBits']) as Promise<CryptoKeyPair>

export async function criarIdentidade(): Promise<Identidade> {
  const par = await gerarPar()
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', par.privateKey)
  return { publica: emBase64(await publicaDe(par)), privada: { kty, crv, x, y, d } as JsonWebKey }
}

async function derivar(segredo: Bytes, salt: Bytes, info: Bytes, tamanho: number): Promise<Bytes> {
  const chave = await crypto.subtle.importKey('raw', segredo, 'HKDF', false, ['deriveBits'])
  const opcoes = { name: 'HKDF', hash: 'SHA-256', salt, info }
  return new Uint8Array(await crypto.subtle.deriveBits(opcoes, chave, tamanho * 8))
}

/** Cifra para um aparelho. O sal e o par só são informados nos testes. */
export async function cifrar(
  texto: string,
  aparelho: Aparelho,
  sal: Bytes = crypto.getRandomValues(new Uint8Array(16)),
  par?: CryptoKeyPair,
): Promise<Bytes> {
  const meu = par ?? (await gerarPar())
  const minha = await publicaDe(meu)
  const dele = deBase64(aparelho.p256dh)

  const chaveDele = await crypto.subtle.importKey('raw', dele, CURVA, false, [])
  const combinado = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: chaveDele },
    meu.privateKey,
    256,
  )
  const base = await derivar(
    new Uint8Array(combinado),
    deBase64(aparelho.auth),
    juntar(emBytes('WebPush: info\0'), dele, minha),
    32,
  )
  const chave = await derivar(base, sal, emBytes('Content-Encoding: aes128gcm\0'), 16)
  const iv = await derivar(base, sal, emBytes('Content-Encoding: nonce\0'), 12)

  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await crypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['encrypt']),
    juntar(emBytes(texto), [FIM_DA_MENSAGEM]),
  )
  return juntar(sal, TAMANHO_DO_REGISTRO, [minha.length], minha, new Uint8Array(cifrado))
}

/** O cabeçalho que autoriza o envio, válido só para o serviço daquele endereço. */
export async function autorizar(
  endereco: string,
  { publica, privada }: Identidade,
  contato: string,
  agora: Date,
): Promise<string> {
  const parte = (dados: object) => emBase64(emBytes(JSON.stringify(dados)))
  const conteudo = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({
    aud: new URL(endereco).origin,
    exp: Math.floor(agora.getTime() / 1000) + VALIDADE_DA_ASSINATURA,
    sub: contato,
  })}`
  const chave = await crypto.subtle.importKey('jwk', privada, ASSINATURA, false, ['sign'])
  const assinado = await crypto.subtle.sign(ASSINATURA, chave, emBytes(conteudo))
  return `vapid t=${conteudo}.${emBase64(new Uint8Array(assinado))}, k=${publica}`
}
