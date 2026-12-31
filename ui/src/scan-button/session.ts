// uihub: siso:scan-button
// Own every camera resource, including permission/decoder promises that settle after a panel closes.
export type CameraControls = { stop(): void }
export type CameraAdapter = {
  acquire(): Promise<MediaStream>
  decode(stream: MediaStream, video: HTMLVideoElement, read: (value: string) => void): Promise<CameraControls>
}
async function browserCamera(): Promise<CameraAdapter> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable')
  const { BrowserMultiFormatReader } = await import('@zxing/browser')
  const reader = new BrowserMultiFormatReader()
  return {
    acquire: () => navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }),
    decode: (stream, video, read) => reader.decodeFromStream(stream, video, result => { if (result) read(result.getText()) }),
  }
}
/** Starts on an explicit user action. The returned disposer is safe before import, permission or decode resolves. */
export function startCamera(video: HTMLVideoElement, read: (value: string) => void, error: () => void,
  load: () => Promise<CameraAdapter> = browserCamera): () => void {
  let closed = false, stream: MediaStream | undefined, controls: CameraControls | undefined
  const release = () => {
    const currentControls = controls, currentStream = stream
    controls = undefined; stream = undefined
    try { currentControls?.stop() } catch { /* Still release every owned track if the decoder fails to stop. */ }
    currentStream?.getTracks().forEach(track => track.stop())
    video.pause(); video.srcObject = null
  }
  const stop = () => { closed = true; release() }
  void (async () => {
    try {
      const camera = await load()
      if (closed) return
      stream = await camera.acquire()
      if (closed) { release(); return }
      controls = await camera.decode(stream, video, value => {
        if (closed || !value.trim()) return
        stop(); read(value.trim())
      })
      if (closed) release()
    } catch {
      release()
      if (!closed) { closed = true; error() }
    }
  })()
  return stop
}
