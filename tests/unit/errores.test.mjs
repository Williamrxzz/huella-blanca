import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esErrorDeRed, esLimiteDePedidos, mensajeDeError } from '../../src/lib/errores.js'

test('sin conexión: se dice en palabras simples, nunca "TypeError: Failed to fetch"', () => {
  for (const texto of ['TypeError: Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'Network request failed']) {
    assert.ok(esErrorDeRed(new Error(texto)), texto)
    const m = mensajeDeError(new Error(texto), 'guardar los cambios')
    assert.match(m, /No hay conexión/)
    assert.ok(!/TypeError|fetch/i.test(m))
  }
})

test('el tope de envíos del correo se explica en castellano', () => {
  for (const e of [{ message: 'email rate limit exceeded' }, { status: 429, message: 'x' }]) {
    assert.ok(esLimiteDePedidos(e))
    assert.match(mensajeDeError(e), /Esperá unos minutos/)
  }
})

test('cualquier otro error: qué no se pudo hacer, sin el detalle técnico', () => {
  const m = mensajeDeError({ message: 'permission denied for table mascotas' }, 'eliminarla')
  assert.equal(m, 'No pudimos eliminarla. Probá de nuevo en un momento.')
  assert.equal(mensajeDeError(null), 'No pudimos completar la operación. Probá de nuevo en un momento.')
})
