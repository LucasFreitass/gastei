import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'
import type { Aparelho } from '../src/servidor/cifra.ts'

const CABECALHO = 86

/** Um aparelho inventado, que decifra o que recebe como o navegador faz. */
export function criarAparelho(privada?: string, auth = randomBytes(16).toString('base64url')) {
  const curva = createECDH('prime256v1')
  if (privada) curva.setPrivateKey(privada, 'base64url')
  else curva.generateKeys()

  const aparelho: Aparelho = {
    endereco: `https://web.push.apple.com/${randomBytes(12).toString('base64url')}`,
    p256dh: curva.getPublicKey('base64url'),
    auth,
  }

  function ler(corpo: Uint8Array): string {
    const sal = corpo.subarray(0, 16)
    const deles = corpo.subarray(21, CABECALHO)
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), curva.getPublicKey(), deles])
    const base = hkdfSync(
      'sha256',
      curva.computeSecret(deles),
      Buffer.from(auth, 'base64url'),
      info,
      32,
    )
    const derivar = (nome: string, tamanho: number) =>
      Buffer.from(
        hkdfSync('sha256', new Uint8Array(base), sal, `Content-Encoding: ${nome}\0`, tamanho),
      )
    const cifra = createDecipheriv('aes-128-gcm', derivar('aes128gcm', 16), derivar('nonce', 12))
    cifra.setAuthTag(corpo.subarray(-16))
    const texto = Buffer.concat([cifra.update(corpo.subarray(CABECALHO, -16)), cifra.final()])
    if (texto.at(-1) !== 2) throw new Error('A mensagem não termina como devia')
    return texto.subarray(0, -1).toString()
  }

  return { ...aparelho, ler }
}
