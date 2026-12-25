import { where } from './where.js'

// What this browser lacks to show an app, in words for whoever is looking; empty where it lacks nothing.
export function lacks() {
  if (typeof WebAssembly !== 'object' || !WebAssembly.compileStreaming) return 'This browser cannot run WebAssembly, which this app is built as.'
  const gl = document.createElement('canvas').getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gl ? '' : 'This browser cannot draw with WebGL 2, which this app is drawn by. It may be switched off, or the graphics driver too old.'
}

// The module at `at`, or an error that says why there is none.
export async function module(at) {
  const r = await fetch(where(at))
  if (!r.ok) throw Error(`${at} could not be fetched: ${r.status}`)
  try {
    return await WebAssembly.compileStreaming(r)
  } catch (error) {
    if (error instanceof WebAssembly.CompileError) throw Error('This browser is too old for this app: it does not know all of the WebAssembly in it.', { cause: error })
    throw error
  }
}
