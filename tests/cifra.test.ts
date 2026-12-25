import { createPublicKey, verify } from 'node:crypto'
import { expect, test } from 'vitest'
import { autorizar, cifrar, criarIdentidade, deBase64, emBase64 } from '../src/servidor/cifra.ts'
import { criarAparelho } from './aparelho.ts'

const CURVA = { name: 'ECDH', namedCurve: 'P-256' }

test('cifra igual ao exemplo do padrão (RFC 8291, seção 5)', async () => {
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: '_jP0qw3qcZFNtVgj9ztUlI9BMG2SBzLbuaWaUyhkgiA',
    y: 'Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  }
  const par = {
    privateKey: await crypto.subtle.importKey(
      'jwk',
      { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' },
      CURVA,
      false,
      ['deriveBits'],
    ),
    publicKey: await crypto.subtle.importKey('jwk', jwk, CURVA, true, []),
  }
  const cifrado = await cifrar(
    'When I grow up, I want to be a watermelon',
    {
      endereco: 'https://push.example.net/push/JzLQ3raZJfFBR0aqvOMsLrt54w4rJUsV',
      p256dh:
        'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    },
    deBase64('DGv6ra1nlYgDCS1FRnbzlw'),
    par,
  )
  expect(emBase64(cifrado)).toBe(
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
      'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
      'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  )
})

test('só o aparelho certo lê, e cada envio sai diferente', async () => {
  const aparelho = criarAparelho()
  const texto = 'Amanhã: Condomínio, R$ 320,00'
  const [um, outro] = [await cifrar(texto, aparelho), await cifrar(texto, aparelho)]
  expect(aparelho.ler(um)).toBe(texto)
  expect(aparelho.ler(outro)).toBe(texto)
  expect(emBase64(um)).not.toBe(emBase64(outro))
  expect(() => criarAparelho().ler(um)).toThrow()
})

test('a autorização é assinada e vale só para o serviço daquele aparelho', async () => {
  const identidade = await criarIdentidade()
  const agora = new Date('2027-01-10T12:00:00Z')
  const { endereco } = criarAparelho()
  const cabecalho = await autorizar(endereco, identidade, 'https://exemplo.com', agora)
  const [, topo = '', dados = '', assinatura = '', publica] =
    /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(cabecalho) ?? []

  expect(publica).toBe(identidade.publica)
  expect(deBase64(identidade.publica)).toHaveLength(65)
  expect(JSON.parse(Buffer.from(topo, 'base64url').toString())).toEqual({
    typ: 'JWT',
    alg: 'ES256',
  })
  expect(JSON.parse(Buffer.from(dados, 'base64url').toString())).toEqual({
    aud: 'https://web.push.apple.com',
    exp: Date.parse('2027-01-11T00:00:00Z') / 1000,
    sub: 'https://exemplo.com',
  })
  const { d: _, ...semSegredo } = identidade.privada
  const chave = createPublicKey({ key: semSegredo, format: 'jwk' })
  expect(
    verify(
      'sha256',
      Buffer.from(`${topo}.${dados}`),
      { key: chave, dsaEncoding: 'ieee-p1363' },
      Buffer.from(assinatura, 'base64url'),
    ),
  ).toBe(true)
})
