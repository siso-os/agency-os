// origin: siso build. Keep the normal workspace response and authentication handling.
// Fetch does not expose bytes sent, so only a transfer with a progress listener uses XHR.
export function uploadProgress(url: string, request: RequestInit, progress: (fraction: number) => void) {
  return new Promise<Response>((resolve,reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT',url)
    new Headers(request.headers).forEach((value,key) => xhr.setRequestHeader(key,value))
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && event.total) progress(event.loaded / event.total)
    }
    xhr.onerror = xhr.onabort = xhr.ontimeout = () => reject(new Error('Upload interrupted'))
    xhr.onload = () => {
      const headers = new Headers(), retry = xhr.getResponseHeader('retry-after')
      if (retry) headers.set('retry-after',retry)
      resolve(new Response(xhr.responseText || null,{status:xhr.status,statusText:xhr.statusText,headers}))
    }
    xhr.send(request.body as Blob)
  })
}
