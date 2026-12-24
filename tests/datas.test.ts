import { expect, test } from 'vitest'
import {
  dataNoMes,
  diaDeHoje,
  mesesEntre,
  nomeDoMes,
  parteDoMes,
  somarMeses,
} from '../src/dominio/datas.ts'

test('soma meses atravessando o ano, para os dois lados', () => {
  expect(somarMeses('2026-12', 1)).toBe('2027-01')
  expect(somarMeses('2027-01', -1)).toBe('2026-12')
  expect(somarMeses('2027-01', 24)).toBe('2029-01')
  expect(mesesEntre('2027-01', '2029-01')).toBe(24)
})

test('dia 31 vira o último dia nos meses curtos', () => {
  expect(dataNoMes('2027-02', 31)).toBe('2027-02-28')
  expect(dataNoMes('2028-02', 31)).toBe('2028-02-29')
  expect(dataNoMes('2027-01', 7)).toBe('2027-01-07')
})

test('mede a parte do mês que já passou', () => {
  expect(parteDoMes('2027-01-31')).toBe(1)
  expect(parteDoMes('2028-02-29')).toBe(1)
  expect(parteDoMes('2027-04-15')).toBe(0.5)
})

test('hoje é o dia do aparelho, mesmo perto da meia-noite', () => {
  expect(diaDeHoje(new Date(2027, 0, 31, 23, 59))).toBe('2027-01-31')
})

test('só diz o ano quando não é o atual', () => {
  expect(nomeDoMes('2027-01', '2027-05-10')).toBe('janeiro')
  expect(nomeDoMes('2026-12', '2027-05-10')).toBe('dezembro de 2026')
})
