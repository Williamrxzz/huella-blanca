import { test } from 'node:test'
import assert from 'node:assert/strict'
import { distanciaMetros, textoDistancia, textoCuando } from '../../src/lib/distancia.js'

test('misma coordenada: 0 m', () => assert.equal(Math.round(distanciaMetros(-46.43, -67.52, -46.43, -67.52)), 0))
test('~111 km por grado de latitud', () => {
  const d = distanciaMetros(-46, -67, -47, -67)
  assert.ok(d > 110000 && d < 112500, String(d))
})
test('textos de distancia', () => {
  assert.equal(textoDistancia(145), '145 m')
  assert.equal(textoDistancia(1600), '1,6 km')
  assert.equal(textoDistancia(12400), '12 km')
  assert.equal(textoDistancia(2), '5 m')
})
test('textos de cuándo', () => {
  const ahora = new Date(2026, 11, 10, 22, 0)
  assert.equal(textoCuando(new Date(2026, 11, 10, 20, 35).toISOString(), ahora), 'hoy 20:35')
  assert.equal(textoCuando(new Date(2026, 11, 9, 8, 5).toISOString(), ahora), 'ayer 08:05')
  assert.match(textoCuando(new Date(2026, 11, 1, 9, 0).toISOString(), ahora), /^1 dic, 09:00$/)
})
