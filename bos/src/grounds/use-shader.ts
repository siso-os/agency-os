// origin: siso build
// Shared WebGL shader runner: DPR capped at 1.5, 30 fps throttle, stops off screen or hidden or reduced motion, reads tokens live.
import { useEffect, useState, type RefObject } from 'react'
import { readGroundPalette } from './palette.ts'
import { SHADER_SOURCES, VERTEX_SHADER } from './shaders.ts'
import type { LivingGroundName } from './types.ts'
import { isWeakDevice } from './use-caldera.ts'

const STILL_HERO_TIME = 4.2
const FRAME_MS = 1000 / 30
const MAX_DPR = 1.5

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createProgram(gl: WebGLRenderingContext, fragSource: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSource)
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  return program
}

export function useShaderGround(
  ref: RefObject<HTMLCanvasElement | null>,
  name: Exclude<LivingGroundName, 'caldera'>,
  still: boolean,
  quiet: boolean,
): boolean {
  const [ready, setReady] = useState(false)
  const [frag, setFrag] = useState<string | null>(() => (name === 'dusk-tide' ? null : SHADER_SOURCES[name]))

  useEffect(() => {
    if (name !== 'dusk-tide') {
      setFrag(SHADER_SOURCES[name])
      return
    }
    let alive = true
    void import('./dusk-tide.ts').then(({ DUSK_TIDE_FRAG }) => {
      if (alive) setFrag(DUSK_TIDE_FRAG)
    })
    return () => { alive = false }
  }, [name])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !frag) return
    const host = canvas.parentElement ?? canvas

    let gl: WebGLRenderingContext | null = null
    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true,
      })
    } catch {
      gl = null
    }
    if (!gl) {
      setReady(false)
      return
    }

    const program = createProgram(gl, frag)
    if (!program) {
      setReady(false)
      return
    }

    const quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.useProgram(program)

    const aPos = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const u = {
      res: gl.getUniformLocation(program, 'u_res'),
      time: gl.getUniformLocation(program, 'u_time'),
      quiet: gl.getUniformLocation(program, 'u_quiet'),
      dark: gl.getUniformLocation(program, 'u_dark'),
      surface: gl.getUniformLocation(program, 'u_surface'),
      canvas: gl.getUniformLocation(program, 'u_canvas'),
      sunken: gl.getUniformLocation(program, 'u_sunken'),
      action: gl.getUniformLocation(program, 'u_action'),
      actionSoft: gl.getUniformLocation(program, 'u_actionSoft'),
      actionDeep: gl.getUniformLocation(program, 'u_actionDeep'),
      ink: gl.getUniformLocation(program, 'u_ink'),
      muted: gl.getUniformLocation(program, 'u_muted'),
      line: gl.getUniformLocation(program, 'u_line'),
      gold: gl.getUniformLocation(program, 'u_gold'),
    }

    const uploadPalette = () => {
      if (!gl) return
      const p = readGroundPalette(host)
      gl.useProgram(program)
      gl.uniform1f(u.dark, p.isDark)
      gl.uniform3fv(u.surface, p.surface)
      gl.uniform3fv(u.canvas, p.canvas)
      gl.uniform3fv(u.sunken, p.sunken)
      gl.uniform3fv(u.action, p.action)
      gl.uniform3fv(u.actionSoft, p.actionSoft)
      gl.uniform3fv(u.actionDeep, p.actionDeep)
      gl.uniform3fv(u.ink, p.ink)
      gl.uniform3fv(u.muted, p.muted)
      gl.uniform3fv(u.line, p.line)
      gl.uniform3fv(u.gold, p.gold)
    }

    const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const schemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)')
    const weak = isWeakDevice()
    let shouldMove = !still && !weak && !(reduceQuery?.matches ?? false)
    let visible = true
    let lost = false
    let rafId = 0
    let lastDraw = 0
    let currentTime = STILL_HERO_TIME
    let originMs = performance.now() - STILL_HERO_TIME * 1000

    const draw = (timeSec: number) => {
      if (!gl || lost || !canvas.width || !canvas.height) return
      currentTime = timeSec
      gl.useProgram(program)
      gl.uniform2f(u.res, canvas.width, canvas.height)
      gl.uniform1f(u.time, timeSec)
      gl.uniform1f(u.quiet, quiet ? 1 : 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    const resize = () => {
      if (!gl || lost) return
      const box = host.getBoundingClientRect()
      if (box.width < 1 || box.height < 1) return
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      const nextW = Math.max(1, Math.round(box.width * dpr))
      const nextH = Math.max(1, Math.round(box.height * dpr))
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW
        canvas.height = nextH
        gl.viewport(0, 0, nextW, nextH)
      }
      uploadPalette()
      draw(currentTime)
    }

    const tick = (now: number) => {
      if (!shouldMove || !visible || document.hidden || lost) {
        rafId = 0
        return
      }
      if (now - lastDraw >= FRAME_MS) {
        lastDraw = now
        draw((now - originMs) * 0.001)
      }
      rafId = requestAnimationFrame(tick)
    }

    const syncRun = () => {
      if (shouldMove && visible && !document.hidden && !lost) {
        if (!rafId) {
          originMs = performance.now() - currentTime * 1000
          rafId = requestAnimationFrame(tick)
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const onThemeChange = () => {
      uploadPalette()
      draw(currentTime)
    }

    const onReduceChange = () => {
      shouldMove = !still && !weak && !(reduceQuery?.matches ?? false)
      if (!shouldMove) draw(currentTime)
      syncRun()
    }

    const onContextLost = (event: Event) => {
      event.preventDefault()
      lost = true
      setReady(false)
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    canvas.addEventListener('webglcontextlost', onContextLost)
    resize()
    setReady(true)
    syncRun()

    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    sized?.observe(host)

    const seen =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            visible = entries.at(-1)?.isIntersecting ?? true
            syncRun()
          })
    seen?.observe(host)

    // Watch document root and any ancestor wearing data-look / data-mode.
    const worn = new MutationObserver(onThemeChange)
    worn.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-look', 'data-mode', 'data-look-mode', 'style', 'class'],
    })
    let cursor: HTMLElement | null = host
    while (cursor && cursor !== document.documentElement) {
      if (cursor.hasAttribute('data-look') || cursor.hasAttribute('data-mode') || cursor.hasAttribute('data-look-mode')) {
        worn.observe(cursor, {
          attributes: true,
          attributeFilter: ['data-look', 'data-mode', 'data-look-mode', 'style', 'class'],
        })
      }
      cursor = cursor.parentElement
    }

    document.addEventListener('visibilitychange', syncRun)
    reduceQuery?.addEventListener('change', onReduceChange)
    schemeQuery?.addEventListener('change', onThemeChange)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      sized?.disconnect()
      seen?.disconnect()
      worn.disconnect()
      document.removeEventListener('visibilitychange', syncRun)
      reduceQuery?.removeEventListener('change', onReduceChange)
      schemeQuery?.removeEventListener('change', onThemeChange)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      if (gl && !lost) {
        gl.deleteBuffer(quad)
        gl.deleteProgram(program)
      }
    }
  }, [ref, frag, still, quiet])

  return ready
}
