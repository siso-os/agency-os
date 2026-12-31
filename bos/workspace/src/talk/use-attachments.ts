import { useEffect, useState } from 'react'
import { useBox, useOne } from '../base/box.ts'
import { useUploadQueue, type UploadJob } from '../base/upload.ts'
import { useKept } from '../files/use-kept.ts'
import { currentDraft } from './draft.ts'
import { previewOf, retainPreview, stagedFile } from './photo-store.ts'

export type Add = ReturnType<typeof useUploadQueue>['addFiles']
export function usePhoto(at: string, id: string, add: Add, job?: UploadJob) {
  const box = useBox(), saved = useOne('file',id)
  const [file,setFile] = useState<File | null>(), [preview,setPreview] = useState('')
  const kept = useKept(saved,!preview && !!saved?.type.startsWith('image/'))
  useEffect(() => {
    let live = true, release: (()=>void) | undefined
    void stagedFile(box,at,id).then(one => {
      if (!live) return
      setFile(one ?? null)
      if (!one) return
      if (one.type.startsWith('image/')) { release = retainPreview(box,id,one); setPreview(previewOf(box,id) ?? '') }
      if (!box.one('file',id)) void add([one],{scope:id})
    })
    return () => { live = false; release?.() }
  },[box,at,id,add])
  const name = file?.name ?? saved?.name ?? '', url = preview || kept
  const error = job?.state === 'failed', missing = file === null && !saved
  return { saved, name, url, error, missing }
}

export function useAttachments(at: string, t: { waiting: string; error: string }) {
  const box = useBox(), me = box.me, [progress,setProgress] = useState<Record<string,number>>({})
  const {queue,addFiles,retryOne,remove:forget} = useUploadQueue({
    concurrency:2,
    send:async ({scope:id,file}) => {
      const present = () => box.me === me && currentDraft(at)?.files?.includes(id) && !box.one('file',id)
      if (!present()) return
      if (!box.source.keepFile || !navigator.onLine) throw new Error(t.waiting)
      const update = (n:number) => setProgress(old => ({...old,[id]:n}))
      update(0)
      await box.source.keepFile(id,file,undefined,update)
      if (!present()) return
      box.quietly(() => box.put('file',{id,name:file.name,folder:null,type:file.type,size:file.size,by:me,at:Date.now()}))
      await box.settled()
      if (present()) throw new Error(t.error)
    },
  })
  return { queue, addFiles, retryOne, forget, progress, person: box.one('person', me) }
}
