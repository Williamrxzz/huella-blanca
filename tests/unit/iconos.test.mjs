import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'

// El 2026-12-10 se descubrió que pwa-192.png y apple-touch-icon.png eran un recorte de la esquina
// (1 KB, sin la huella) desde v1.1.2. Un ícono con la huella pesa varios KB.
const iconos = { 'public/pwa-192.png': 192, 'public/pwa-512.png': 512, 'public/apple-touch-icon.png': 180 }

for (const [ruta, lado] of Object.entries(iconos)) {
  test(`${ruta} tiene el tamaño declarado y trae la huella`, () => {
    const b = readFileSync(ruta)
    assert.equal(b.readUInt32BE(16), lado, 'ancho')
    assert.equal(b.readUInt32BE(20), lado, 'alto')
    assert.ok(statSync(ruta).size > 5000, `${ruta} pesa muy poco: probablemente no tiene la huella`)
  })
}
