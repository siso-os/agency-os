import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { USUAL } from '../workspace/src/send/names.ts'

it('preserves extra columns across two ordinary writes and a database copy, without preventing deletion', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'column-'))
  const keep = sqliteKeep(dir)
  try {
    const send = await openSend({ keep, box:new Box(memorySource(), {}), vault:{get:async()=>null,list:async()=>[]} })
    await keep.beside(run => {
      run('ALTER TABLE files ADD COLUMN cabinet TEXT')
      run('ALTER TABLE out_rules ADD COLUMN review_by TEXT')
      run("INSERT INTO files (id,type,who,at,bytes,cabinet) VALUES ('f','text/plain','desk',1,?,'green')", Buffer.from('original'))
      run("INSERT INTO out_rules (key,value,review_by) VALUES ('rules','{}','friday'), ('since/email','0','monday')")
    })
    for (const text of ['first','second']) {
      await keep.putFile('f',{bytes:Buffer.from(text), type:'text/plain', by:'desk'})
      await send.setRules({...USUAL,on:{}})
      await send.setRules({...USUAL,on:{email:true}})
      expect(await keep.beside(run => [...run("SELECT cabinet,CAST(bytes AS TEXT) AS body FROM files WHERE id='f'")])).toEqual([{cabinet:'green',body:text}])
      expect(await keep.beside(run => [...run('SELECT review_by FROM out_rules ORDER BY key')])).toEqual([{review_by:'friday'},{review_by:'monday'}])
    }
    const file = join(dir,'snapshot.db')
    await keep.backup(file)
    expect(await keep.dropFile('f')).toBe(true)
    expect(await keep.file('f')).toBeNull()
    const restored = new DatabaseSync(file,{readOnly:true})
    try {
      expect(restored.prepare("SELECT cabinet FROM files WHERE id='f'").get()?.cabinet).toBe('green')
      expect(restored.prepare("SELECT review_by FROM out_rules WHERE key='rules'").get()?.review_by).toBe('friday')
    } finally { restored.close() }
  } finally { await keep.close(); rmSync(dir,{recursive:true,force:true}) }
})
