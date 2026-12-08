import { test } from 'node:test'
import assert from 'node:assert/strict'
import { genero } from '../../src/lib/genero.js'

test('el texto concuerda con el sexo de la mascota', () => {
  assert.equal(genero('macho').perdido, 'perdido')
  assert.equal(genero('macho').lo, 'lo')
  assert.equal(genero('hembra').perdido, 'perdida')
  assert.equal(genero(null).Perdido, 'Perdida', 'sin sexo cargado, femenino como antes')
})
