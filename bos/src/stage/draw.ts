// origin: siso build. Draws one model on a canvas, in the same light every time: from above on the left, a little back from below, no shine but on the edge.
import type { Model } from './glb.ts'

const CORNER = `#version 300 es
in vec3 at; in vec3 looks; in vec2 uv; in vec3 tint; uniform mat4 lens; uniform mat3 turn; uniform vec3 middle; uniform float reach; out vec3 n; out vec2 u; out vec3 c;
void main() { n = turn * looks; u = uv; c = tint; gl_Position = lens * vec4(turn * ((at - middle) / reach), 1.); }`
// The colours of a file are linear, a picture's are not: it is brought to light, lit, and brought back.
const DOT = `#version 300 es
precision highp float; in vec3 n; in vec2 u; in vec3 c; uniform vec4 color; uniform sampler2D picture; uniform bool has; uniform float gloss; out vec4 seen;
vec3 open(vec3 v) { return mix(v / 12.92, pow((v + .055) / 1.055, vec3(2.4)), step(.04045, v)); } vec3 shut(vec3 v) { return mix(v * 12.92, 1.055 * pow(v, vec3(1. / 2.4)) - .055, step(.0031308, v)); }
void main() { vec4 own = color; if (has) { vec4 p = texture(picture, u); own *= vec4(open(p.rgb), p.a); } own.rgb *= c; if (own.a < .4) discard;
  vec3 f = normalize(gl_FrontFacing ? n : -n); float key = max(dot(f, normalize(vec3(-.45, .8, .62))), 0.), sky = f.y * .5 + .5, side = max(dot(f, normalize(vec3(.8, .1, .5))), 0.), edge = pow(1. - max(f.z, 0.), 3.) * .1;
  vec3 way = normalize(normalize(vec3(-.45, .8, .62)) + vec3(0., 0., 1.)); float back = pow(max(dot(f, way), 0.), 42.) * gloss, shelf = smoothstep(.1, .5, f.y) * gloss * .16;
  seen = vec4(shut(min(own.rgb * (.34 + sky * .26 + key * .72 + side * .16 + shelf) + edge * own.rgb + back * mix(own.rgb, vec3(1.), .5), 1.)), 1.); }`

export interface Hand { /** Turned so far round, and tipped so far to you, in degrees. */ show(round: number, tip: number): void; end(): void }

export function handOn(canvas: HTMLCanvasElement, model: Model): Hand | undefined {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' })
  if (!gl) return undefined
  const made = gl.createProgram()!
  for (const [kind, text] of [[gl.VERTEX_SHADER, CORNER], [gl.FRAGMENT_SHADER, DOT]] as const) { const part = gl.createShader(kind)!; gl.shaderSource(part, text); gl.compileShader(part); gl.attachShader(made, part) }
  gl.linkProgram(made)
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return undefined
  gl.useProgram(made); gl.enable(gl.DEPTH_TEST)
  const spot = (name: string) => gl.getUniformLocation(made, name), at = { lens: spot('lens'), turn: spot('turn'), color: spot('color'), has: spot('has'), gloss: spot('gloss') }
  gl.uniform3fv(spot('middle'), model.middle); gl.uniform1f(spot('reach'), model.reach)
  const pieces = model.pieces.map((piece) => {
    const list = gl.createVertexArray()!; gl.bindVertexArray(list)
    for (const [name, values, wide] of [['at', piece.at, 3], ['looks', piece.looks, 3], ['uv', piece.uv, 2], ['tint', piece.tint, 3]] as const) {
      const where = gl.getAttribLocation(made, name)
      if (where < 0) continue
      if (!values) { gl.vertexAttrib3f(where, 1, 1, 1); continue }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW); gl.enableVertexAttribArray(where); gl.vertexAttribPointer(where, wide, gl.FLOAT, false, 0, 0)
    }
    let picture: WebGLTexture | null = null
    if (piece.picture) { picture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, picture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, piece.picture); gl.generateMipmap(gl.TEXTURE_2D) }
    return { list, picture, many: piece.at.length / 3, color: piece.color, gloss: piece.gloss ?? 0 }
  })
  const FAR = 4.3, near = 2.6, far = 6
  return {
    show(round, tip) {
      const scale = Math.min(devicePixelRatio || 1, 2), wide = Math.max(1, Math.round(canvas.clientWidth * scale)), tall = Math.max(1, Math.round(canvas.clientHeight * scale))
      if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall }
      const long = 4.05, ratio = wide / tall, fit = Math.min(1, ratio), y = (round * Math.PI) / 180, x = (tip * Math.PI) / 180, [s, c, d, e] = [Math.sin(y), Math.cos(y), Math.sin(x), Math.cos(x)]
      gl.viewport(0, 0, wide, tall); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(at.lens, false, [(long * fit) / ratio, 0, 0, 0, 0, long * fit, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far) + (-(far + near) / (near - far)) * FAR, FAR])
      gl.uniformMatrix3fv(at.turn, false, [c, d * s, -e * s, 0, e, d, s, -d * c, e * c])
      for (const { list, picture, many, color, gloss } of pieces) { gl.bindVertexArray(list); gl.uniform4fv(at.color, color); gl.uniform1f(at.gloss, gloss); gl.uniform1i(at.has, picture ? 1 : 0); if (picture) gl.bindTexture(gl.TEXTURE_2D, picture); gl.drawArrays(gl.TRIANGLES, 0, many) }
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); for (const { picture } of model.pieces) picture?.close() },
  }
}
