/** Utilitários mínimos de WebGL2, para não carregar uma lib 3D inteira. */
function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

export interface Program {
  handle: WebGLProgram
  /** Espera a compilação e lança o erro, se houver. */
  check: () => void
  /** Localização de um uniform, com cache. */
  u: (name: string) => WebGLUniformLocation | null
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  attributes: string[],
): Program {
  const handle = gl.createProgram()!
  const vs = compile(gl, gl.VERTEX_SHADER, vertex)
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment)
  gl.attachShader(handle, vs)
  gl.attachShader(handle, fs)
  attributes.forEach((name, i) => gl.bindAttribLocation(handle, i, name))
  gl.linkProgram(handle)

  const cache = new Map<string, WebGLUniformLocation | null>()
  return {
    handle,
    check() {
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
        const logs = [gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs), gl.getProgramInfoLog(handle)]
        throw new Error(`Shader: ${logs.filter(Boolean).join('\n')}`)
      }
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    },
    u(name) {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(handle, name))
      return cache.get(name)!
    },
  }
}

export function createTexture(
  gl: WebGL2RenderingContext,
  unit: number,
  source: TexImageSource,
) {
  const texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}
