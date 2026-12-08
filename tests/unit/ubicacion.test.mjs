// El límite de espera de la ubicación corre desde que la persona responde al
// permiso (hallazgo 12): antes eran 8 s desde que se abría el cartel.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pedirUbicacion } from '../../src/lib/ubicacion.js'

const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const poner = (navigator) => Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true, writable: true })
const LIMITES = { trasElPermiso: 120, respuestaAlCartel: 2000, sinApiDePermisos: 200 }

function simular({ permiso, posicionTrasMs, concederTrasMs }) {
  const estado = { state: permiso, onchange: null }
  poner({
    permissions: permiso === undefined ? undefined : { query: async () => estado },
    geolocation: {
      getCurrentPosition: (ok) => {
        if (posicionTrasMs != null) setTimeout(() => ok({ coords: { latitude: -46.4, longitude: -67.5 } }), posicionTrasMs)
      },
    },
  })
  if (concederTrasMs != null) setTimeout(() => { estado.state = 'granted'; estado.onchange?.() }, concederTrasMs)
}

test('la persona tarda en tocar "Permitir": la ubicación llega igual', async () => {
  // El cartel se responde a los 400 ms, más del límite de 120 ms: con el
  // temporizador viejo (corría desde el principio) esto devolvía null.
  simular({ permiso: 'prompt', concederTrasMs: 400, posicionTrasMs: 450 })
  assert.deepEqual(await pedirUbicacion(LIMITES), { lat: -46.4, lng: -67.5 })
})

test('permiso ya concedido: el límite corre desde el pedido', async () => {
  simular({ permiso: 'granted', posicionTrasMs: 20 })
  assert.deepEqual(await pedirUbicacion(LIMITES), { lat: -46.4, lng: -67.5 })
  simular({ permiso: 'granted', posicionTrasMs: 5000 })
  const t0 = Date.now()
  assert.equal(await pedirUbicacion(LIMITES), null)
  assert.ok(Date.now() - t0 < 600, 'no se cuelga si el navegador nunca responde')
})

test('permiso denegado: sin ubicación y sin esperar', async () => {
  simular({ permiso: 'denied' })
  const t0 = Date.now()
  assert.equal(await pedirUbicacion(LIMITES), null)
  assert.ok(Date.now() - t0 < 50)
})

test('nadie responde al cartel: no deja la pantalla colgada para siempre', async () => {
  simular({ permiso: 'prompt' })
  assert.equal(await pedirUbicacion({ ...LIMITES, respuestaAlCartel: 150 }), null)
})

test('sin API de permisos (navegadores viejos): límite propio', async () => {
  simular({ permiso: undefined, posicionTrasMs: 50 })
  assert.deepEqual(await pedirUbicacion(LIMITES), { lat: -46.4, lng: -67.5 })
  simular({ permiso: undefined })
  assert.equal(await pedirUbicacion(LIMITES), null)
})

test('sin geolocalización: null', async () => {
  poner({})
  assert.equal(await pedirUbicacion(LIMITES), null)
})
