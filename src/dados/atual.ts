import { Banco } from './banco.ts'

/** A demonstração é o próprio app, em um banco separado e sem nuvem. */
export const emDemonstracao = new URLSearchParams(location.search).has('demo')

export const banco = new Banco(emDemonstracao ? 'gastei-demo' : 'gastei')
