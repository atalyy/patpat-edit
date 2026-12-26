import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {cp, mkdir, mkdtemp, readFile, stat} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {_electron as electron} from 'playwright-core'

const directory=resolve('test-output')
const input=join(directory,'Studio Check.mp4')
const outputDir=await mkdtemp(join(directory,'desktop-'))
const profile=join(outputDir,'profile')
const project=join(outputDir,'Studio Check.patpat')
const exported=join(outputDir,'Studio Check - vertical.mp4')
const documentShots=process.argv.includes('--screenshots')
const digest=async file=>createHash('sha256').update(await readFile(file)).digest('hex')
const original=await digest(input)
await mkdir(profile,{recursive:true})
if(process.env.PATPAT_TEST_MODELS)await cp(process.env.PATPAT_TEST_MODELS,join(profile,'models'),{recursive:true})
const app=await electron.launch({args:['.'],env:{...process.env,PATPAT_TEST_PROFILE:profile},timeout:60000})
try{
  const page=await app.firstWindow()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  app.process().stderr?.on('data',data=>process.stderr.write(data))
  page.setDefaultTimeout(45000)
  await page.getByRole('heading',{name:'İlk kurgunu oluştur.'}).waitFor()
  if(documentShots){
    await mkdir('docs/screenshots',{recursive:true})
    await page.screenshot({path:'docs/screenshots/home.png'})
  }
  // Replace the OS file picker response only. Import, persistence and rendering use their normal IPC paths.
  await app.evaluate(({dialog},{input,project,exported})=>{
    dialog.showOpenDialog=async (_window,options)=>({
      canceled:false,filePaths:[options.filters[0].extensions.includes('patpat')?project:input]
    })
    dialog.showSaveDialog=async (_window,options)=>({
      canceled:false,filePath:options.filters[0].extensions.includes('patpat')?project:exported
    })
  },{input,project,exported})
  await page.getByRole('button',{name:'Dil',exact:true}).click()
  await page.getByRole('button',{name:'Import video',exact:true}).click()
  await page.locator('.clip').first().waitFor()
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
  const sourceLength=await page.locator('video').evaluate(video=>video.duration)
  assert.ok(sourceLength>10)
  await page.getByRole('button',{name:'Play',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('video').currentTime>.2)
  await page.getByRole('button',{name:'Pause',exact:true}).click()

  await page.getByRole('button',{name:'Trim clip',exact:true}).click()
  await page.getByRole('spinbutton',{name:'End (s)'}).fill('12')
  await page.getByRole('button',{name:'Apply',exact:true}).click()
  await page.locator('.ruler').press('ArrowRight')
  await page.locator('.ruler').press('ArrowRight')
  await page.getByRole('button',{name:'Split at playhead',exact:true}).click()
  assert.equal(await page.locator('.clip').count(),2)
  await page.getByRole('button',{name:'Undo',exact:true}).click()
  assert.equal(await page.locator('.clip').count(),1)
  await page.getByRole('button',{name:'Redo',exact:true}).click()
  assert.equal(await page.locator('.clip').count(),2)
  await page.getByRole('button',{name:'Undo',exact:true}).click()

  const command=page.getByRole('textbox',{name:'Ask for an edit…'})
  await command.fill('Remove silence and convert to vertical')
  await command.press('Enter')
  await page.getByRole('region',{name:'Review plan'}).waitFor()
  await page.getByRole('button',{name:'Apply edits',exact:true}).click()
  assert.ok(await page.locator('.clip').count()>1)
  if(process.env.PATPAT_TEST_MODELS){
    await command.fill('Add English captions')
    await command.press('Enter')
    await page.getByRole('button',{name:'Apply edits',exact:true}).click({timeout:90000})
    assert.ok(await page.locator('.cue-block').count()>4)
  }

  await page.getByRole('textbox',{name:'Project name',exact:true}).fill('Studio Check')
  await page.getByRole('textbox',{name:'Project name',exact:true}).press('Tab')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('status').filter({hasText:'Saved'}).waitFor()
  const stored=JSON.parse(await readFile(project,'utf8'))
  assert.equal(stored.version,1)
  assert.equal(stored.settings.profile,'tiktok')
  assert.ok(stored.clips.length>1)
  await page.getByRole('button',{name:'Home',exact:true}).click()
  await page.getByRole('button',{name:'Open project',exact:true}).click()
  await page.waitForFunction(count=>document.querySelectorAll('.clip').length===count,stored.clips.length)
  await page.getByRole('button',{name:'Home',exact:true}).click()
  await page.getByRole('button',{name:'Recover last session',exact:true}).click()
  await page.waitForFunction(count=>document.querySelectorAll('.clip').length===count,stored.clips.length)
  await page.getByRole('button',{name:'Render a preview',exact:true}).click()
  await page.locator('.job').getByRole('button',{name:'Cancel',exact:true}).click()
  await page.locator('.job').waitFor({state:'hidden'})
  await page.getByRole('button',{name:'Render a preview',exact:true}).click()
  await page.getByText(/Rendered preview/).waitFor({timeout:90000})
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
  await page.getByRole('button',{name:'Safe zone',exact:true}).click()
  await page.locator('.ruler').press('ArrowRight')
  await page.locator('.ruler').press('ArrowRight')
  await page.locator('.ruler').press('ArrowRight')
  await command.fill('Delete the first 1 second')
  await command.press('Enter')
  await page.getByRole('region',{name:'Review plan'}).waitFor()
  if(documentShots)await page.screenshot({path:'docs/screenshots/editor.png'})
  await page.getByRole('button',{name:'Discard',exact:true}).click()
  await page.getByRole('button',{name:'Export',exact:true}).click()
  if(documentShots)await page.screenshot({path:'docs/screenshots/export.png'})
  await page.getByRole('dialog',{name:'Export'}).getByRole('button',{name:'Export',exact:true}).click()
  await page.getByRole('status').filter({hasText:'1080 × 1920'}).waitFor({timeout:90000})
  assert.ok((await stat(exported)).size>0)
  assert.equal(await digest(input),original)
  assert.deepEqual(errors,[])
  console.log('PASS desktop import, playback, trim, split, undo/redo, AI review, silence, save/reopen, recovery, cancel/retry, preview, MP4 export and unchanged source')
  console.log('Output folder:',outputDir)
}finally{
  await app.close()
}
