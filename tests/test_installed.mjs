import assert from 'node:assert/strict'
import {access} from 'node:fs/promises'
import {_electron as electron} from 'playwright-core'

const executablePath=process.argv[2]
if(!executablePath)throw Error('Pass the installed PatPat Edit executable path.')
await access(executablePath)
const instance=await electron.launch({executablePath,timeout:60000})
try {
  const page=await instance.firstWindow()
  await page.locator('.brand strong').filter({hasText:'PatPat Edit'}).waitFor()
  const details=await instance.evaluate(({app})=>({
    packaged:app.isPackaged,name:app.getName(),version:app.getVersion()
  }))
  assert.equal(details.packaged,true)
  assert.equal(details.version,'0.1.0-alpha')
  const status=await page.evaluate(()=>window.patpat.health())
  assert.equal(status.python,true)
  assert.equal(status.ffmpeg,true)
  assert.equal(status.ffprobe,true)
  console.log('PASS installed application startup and renderer-to-Python dependency checks',details,status)
} finally {
  await instance.close()
}
