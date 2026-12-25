const {app, BrowserWindow, dialog, ipcMain, protocol} = require('electron')
const {spawn} = require('node:child_process')
const fs = require('node:fs/promises')
const {createReadStream, existsSync, readdirSync} = require('node:fs')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {pathToFileURL} = require('node:url')
const {Readable} = require('node:stream')
const {z} = require('zod')
const model = require('./model.cjs')
const profiles = require('../presets/profiles.json')
const root = path.join(__dirname, '..')
const bundled = app.isPackaged ? process.resourcesPath : root
const entry = pathToFileURL(path.join(root, 'dist', 'index.html')).href
const formats = {
  mp4:'video/mp4', mov:'video/quicktime', m4v:'video/mp4', webm:'video/webm',
  mkv:'video/x-matroska', avi:'video/x-msvideo', mts:'video/mp2t', m2ts:'video/mp2t',
  mpg:'video/mpeg', mpeg:'video/mpeg', flv:'video/x-flv', mxf:'application/mxf', ogv:'video/ogg'
}
const tokens = new Map()
const sources = new Map()
const projectPaths = new Map()
const children = new Set()
let window
let runtime
let work
let activeRender
let setupRunning = false
let currentPreview
let stateQueue = Promise.resolve()
let shuttingDown = false

protocol.registerSchemesAsPrivileged([{scheme:'patmedia', privileges:{
  standard:true, secure:true, supportFetchAPI:true, stream:true
}}])

function toolEnv() {
  const links = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links')
  const tools = {}
  const packageRoot = links && path.join(links,'..','Packages')
  const bins = links ? [links] : []
  if (packageRoot && existsSync(packageRoot)) {
    const packages = readdirSync(packageRoot).filter(name => name.startsWith('Gyan.FFmpeg_'))
    for (const name of packages) {
      const directory = path.join(packageRoot,name)
      for (const folder of readdirSync(directory).filter(item => item.startsWith('ffmpeg-'))) {
        bins.push(path.join(directory,folder,'bin'))
      }
    }
  }
  for (const name of ['ffmpeg','ffprobe']) {
    const executable = bins.map(bin => path.join(bin,name+'.exe')).find(file => existsSync(file))
    if (executable) tools['PATPAT_' + name.toUpperCase()] = executable
  }
  return {...process.env, ...tools, PYTHONUTF8:'1', PYTHONDONTWRITEBYTECODE:'1'}
}

function python() {
  const sub = process.platform === 'win32' ? ['Scripts','python.exe'] : ['bin','python']
  const candidates = [path.join(runtime,'whisper',...sub)]
  if (!app.isPackaged) candidates.push(path.join(root,'.venv',...sub))
  if (process.platform === 'win32') {
    candidates.push(
      path.join(process.env.LOCALAPPDATA || '', 'Programs','Python','Launcher','py.exe'),
      path.join(process.env.WINDIR || '', 'py.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Microsoft','WindowsApps','py.exe')
    )
  }
  const local = candidates.find(file => existsSync(file))
  return local || (process.platform === 'win32' ? 'py' : 'python3')
}

function ownProcess(bin, args, options = {}) {
  const child = spawn(bin, args, {windowsHide:true, env:toolEnv(), ...options})
  children.add(child)
  child.once('close', () => children.delete(child))
  return child
}

function terminate(child) {
  if (!child || !child.pid || child.exitCode !== null) return
  if (process.platform === 'win32') {
    const kill = spawn(path.join(process.env.WINDIR || 'C:\\Windows','System32','taskkill.exe'),
      ['/PID', String(child.pid), '/T', '/F'], {windowsHide:true, stdio:'ignore'})
    kill.on('error', () => child.kill())
  } else {
    child.kill()
  }
}

function engine(op, data = {}, onChild) {
  return new Promise((resolve, reject) => {
    const child = ownProcess(python(), ['-I', '-X', 'utf8', '-c',
      'import runpy,sys; sys.path.insert(0,sys.argv[1]); runpy.run_module("main",run_name="__main__")',
      path.join(bundled, 'engine')])
    onChild?.(child)
    let pending = ''
    let stderr = ''
    let reply
    child.stdout.setEncoding('utf8').on('data', chunk => {
      pending += chunk
      let end
      while ((end = pending.indexOf('\n')) !== -1) {
        const line = pending.slice(0, end)
        pending = pending.slice(end + 1)
        try {
          const message = JSON.parse(line)
          if ('progress' in message) {
            if (!window?.isDestroyed()) window?.webContents.send('patpat:progress', message.progress)
          } else reply = message
        } catch {}
      }
    })
    child.stderr.setEncoding('utf8').on('data', chunk => {stderr = (stderr + chunk).slice(-1600)})
    child.on('error', reject)
    child.stdin.on('error', () => {})
    child.on('close', code => {
      if (code === 0 && reply && 'result' in reply) resolve(reply.result)
      else reject(new Error(reply?.error || stderr.trim() || 'Media processing was interrupted.'))
    })
    child.stdin.end(JSON.stringify({op, ...data}))
  })
}

async function mediaResponse(request) {
  const url = new URL(request.url)
  const asset = tokens.get(url.hostname)
  if (!asset || url.pathname !== '/file') return new Response(null, {status:404})
  try {
    const source = await fs.stat(asset.file)
    if (!source.isFile() || source.size === 0) return new Response(null, {status:404})
    let start = 0
    let end = source.size - 1
    const range = request.headers.get('range')
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range)
      if (!match || (!match[1] && !match[2])) return new Response(null, {status:416})
      if (match[1]) {
        start = Number(match[1])
        if (match[2]) end = Math.min(end, Number(match[2]))
      } else start = Math.max(0, source.size - Number(match[2]))
      if (start > end) return new Response(null, {status:416, headers:{'Content-Range':'bytes */'+source.size}})
    }
    const headers = {'Content-Type':asset.mime, 'Content-Length':String(end-start+1),
      'Accept-Ranges':'bytes', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}
    if (range) headers['Content-Range'] = 'bytes '+start+'-'+end+'/'+source.size
    const body = request.method === 'HEAD' ? null : Readable.toWeb(createReadStream(asset.file,{start,end}))
    return new Response(body, {headers, status:range ? 206 : 200})
  } catch {return new Response(null, {status:404})}
}

function register(file, mime) {
  const token = randomUUID()
  tokens.set(token,{file,mime})
  return {token,url:'patmedia://'+token+'/file'}
}

async function inspect(file, id = randomUUID()) {
  const real = await fs.realpath(file)
  const suffix = path.extname(real).slice(1).toLowerCase()
  if (!Object.hasOwn(formats,suffix) || !path.isAbsolute(real) || real.startsWith('\\\\')) {
    throw new Error('Select a supported video from a local drive.')
  }
  const meta = await engine('probe',{path:real})
  const thumbnail = path.join(work, id + '.png')
  const image = await engine('thumbnail',{path:real, at:Math.min(0.5,meta.duration/2), output:thumbnail})
    .then(() => register(thumbnail,'image/png').url, () => '')
  const media = {id,name:path.basename(real),url:register(real,formats[suffix]).url,image,...meta}
  sources.set(id,{file:real,media})
  return media
}

function source(id) {
  const item = sources.get(model.id.parse(id))
  if (!item) throw new Error('Media file is unavailable.')
  return item
}

function validate(raw) {
  const doc = model.project.parse(raw)
  for (const media of doc.media) {
    const {duration} = source(media.id).media
    if (media.cues.some(cue => cue.end > duration + 0.004)) throw new Error('Caption exceeds the source duration.')
  }
  for (const clip of doc.clips) {
    if (clip.end > source(clip.asset).media.duration + 0.004) throw new Error('Clip exceeds the source duration.')
  }
  return doc
}

const stateFile = name => path.join(runtime,name+'.json')
async function load(file, fallback) {
  try {
    if ((await fs.stat(file)).size > 16_000_000) throw new Error('Project file exceeds 16 MB.')
    return JSON.parse(await fs.readFile(file,'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}
async function atomic(file,data) {
  const staged = file + '.' + randomUUID() + '.tmp'
  try {
    await fs.writeFile(staged,JSON.stringify(data,null,2),{flag:'wx'})
    await fs.rename(staged,file)
  } finally {await fs.rm(staged,{force:true})}
}
function queueState(run) {
  const result = stateQueue.then(run)
  stateQueue = result.catch(() => {})
  return result
}
const serialized = doc => ({
  ...doc, media:doc.media.map(item => ({...item,path:source(item.id).file}))
})
async function restore(raw, file) {
  const doc = model.project.parse(raw)
  const media = []
  const remap = new Map()
  for (const asset of doc.media) {
    const saved = raw.media.find(item => item.id === asset.id)
    const sourcePath = z.string().max(32760).parse(saved.path)
    if (!path.isAbsolute(sourcePath)) throw new Error('Media path must be absolute.')
    const item = await inspect(sourcePath)
    media.push(item)
    remap.set(asset.id,item.id)
  }
  doc.media = doc.media.map(asset => ({...asset,id:remap.get(asset.id)}))
  doc.clips = doc.clips.map(clip => ({...clip,asset:remap.get(clip.asset)}))
  if (file) projectPaths.set(doc.id,file)
  return {doc:validate(doc),media}
}

async function remember(file,name) {
  const recent = await load(stateFile('recent'),[])
  await atomic(stateFile('recent'), [{file,name},...recent.filter(item => item.file !== file)].slice(0,12))
}
async function open(file) {
  const doc = await restore(await load(file,null),file)
  await queueState(() => remember(file,doc.doc.name))
  return doc
}

async function outputDialog(defaultPath, name, extension) {
  const safeName = defaultPath.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'') || 'PatPat'
  const {filePath} = await dialog.showSaveDialog(window,{defaultPath:safeName+'.'+extension,filters:[{name,extensions:[extension]}]})
  if (!filePath) return null
  if (path.extname(filePath).toLowerCase() !== '.'+extension) throw new Error('Invalid output extension.')
  return filePath
}

function registerIpc() {
  function on(name, action) {
    ipcMain.handle('patpat:'+name, async (event,...args) => {
      if (event.sender !== window?.webContents || event.senderFrame?.url !== entry) throw new Error('Untrusted request.')
      return await action(...args)
    })
  }
  on('health', async () => {
    try {return await engine('health',{models:path.join(runtime,'models')})}
    catch {return {python:false,ffmpeg:false,ffprobe:false,captions:false}}
  })
  on('setup', async value => {
    const captions = z.boolean().parse(value)
    if (process.platform !== 'win32') throw new Error('Install Python and FFmpeg using your system package manager.')
    if (setupRunning) throw new Error('Setup is running.')
    setupRunning = true
    try {
      const script = path.join(app.isPackaged ? bundled : path.join(root,'scripts'),'setup.ps1')
      await new Promise((resolve,reject) => {
        const child = ownProcess(path.join(process.env.WINDIR || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),
          ['-NoProfile','-ExecutionPolicy','RemoteSigned','-File',script,'-Runtime',runtime,...(captions?['-Captions']:[])])
        let log = ''
        const append = chunk => {log = (log+chunk).slice(-3500)}
        child.stdout.on('data',append)
        child.stderr.on('data',append)
        child.on('error',reject)
        child.on('close',code => code === 0 ? resolve() : reject(new Error(log || 'Setup failed.')))
      })
    } finally {setupRunning = false}
  })
  async function importFiles(values) {
    const items = []
    const errors = []
    for (const value of values) {
      try {items.push(await inspect(value))}
      catch (error) {errors.push(path.basename(value)+': '+error.message)}
    }
    return {items,errors}
  }
  on('import',async () => {
    const result = await dialog.showOpenDialog(window,{properties:['openFile','multiSelections'],
      filters:[{name:'Video',extensions:Object.keys(formats)}]})
    return importFiles(result.filePaths.slice(0,120))
  })
  on('drop', values => importFiles(z.array(z.string().min(1).max(32760)).max(120).parse(values)))
  on('open',async () => {
    const {filePaths} = await dialog.showOpenDialog(window,{properties:['openFile'],filters:[{name:'PatPat Edit',extensions:['patpat']}]})
    return filePaths[0] ? open(filePaths[0]) : null
  })
  on('recent', async () => (await load(stateFile('recent'),[])).map(item => item.name))
  on('open-recent', async value => {
    const index = z.number().int().min(0).max(11).parse(value)
    const recent = await load(stateFile('recent'),[])
    return recent[index] ? open(recent[index].file) : null
  })
  on('recover', async () => {
    const saved = await load(stateFile('recovery'),null)
    return saved ? restore(saved.doc,saved.target) : null
  })
  on('autosave', raw => queueState(async () => {
    const doc = validate(raw)
    await atomic(stateFile('recovery'),{doc:serialized(doc),target:projectPaths.get(doc.id) || null})
  }))
  on('save', async raw => {
    const doc = validate(raw)
    const file = projectPaths.get(doc.id) || await outputDialog(doc.name,'PatPat Edit','patpat')
    if (!file) return false
    await queueState(async () => {
      await atomic(file,serialized(doc))
      projectPaths.set(doc.id,file)
      await remember(file,doc.name)
      await atomic(stateFile('recovery'),{doc:serialized(doc),target:file})
    })
    return true
  })
  on('plan',value => engine('plan',{text:z.string().trim().min(1).max(400).parse(value)}))
  on('silence',id => engine('silence',{path:source(id).file}))
  on('waveform',id => engine('waveform',{path:source(id).file}))
  on('transcribe',async (id,value) => {
    const language = z.enum(['auto','tr','en']).parse(value)
    const workspace = await fs.mkdtemp(path.join(work,'whisper-'))
    try {return await engine('transcribe',{path:source(id).file,language,models:path.join(runtime,'models'),workspace})}
    finally {await fs.rm(workspace,{recursive:true,force:true,maxRetries:5})}
  })
  on('subtitles',async (raw,value) => {
    const doc = validate(raw)
    const format = z.enum(['srt','vtt']).parse(value)
    const captions = model.projectCues(doc)
    if (!captions.length) throw new Error('There are no captions on the timeline.')
    const file = await outputDialog(doc.name,format.toUpperCase(),format)
    if (!file) return false
    const result = await engine('subtitles',{captions,vtt:format==='vtt'})
    await fs.writeFile(file,result,{flag:'wx'})
    return true
  })
  on('render',async (raw,value) => {
    if (activeRender) throw new Error('A render is already running.')
    const preview = z.boolean().parse(value)
    const doc = validate(raw)
    if (!doc.clips.length) throw new Error('Add a clip to the timeline first.')
    const reservation = {child:null,canceled:false}
    activeRender = reservation
    let workspace
    let staging
    try {
      workspace = await fs.mkdtemp(path.join(work,'render-'))
      const output = preview ? path.join(work,randomUUID()+'.mp4') : await outputDialog(doc.name,'MP4','mp4')
      if (!output || reservation.canceled) return null
      staging = path.join(path.dirname(output),'.patpat-'+randomUUID()+'.mp4')
      const {profile,fit,fps,quality,resolution} = doc.settings
      const preset = profiles.find(item => item.id === profile)
      const first = source(doc.clips[0].asset).media
      let width = preset.width || first.width
      let height = preset.height || first.height
      const scale = preview ? Math.min(1,720/Math.max(width,height)) :
        resolution ? resolution/Math.min(width,height) : Math.min(1,4096/Math.max(width,height))
      const round = size => Math.max(2,Math.round(size*scale/2)*2)
      width = round(width)
      height = round(height)
      if (Math.max(width,height) > 4096) {
        const cap = 4096/Math.max(width,height)
        width = Math.max(2,Math.round(width*cap/2)*2)
        height = Math.max(2,Math.round(height*cap/2)*2)
      }
      const segments = doc.clips.map(clip => ({start:clip.start,end:clip.end,path:source(clip.asset).file}))
      const cues = model.projectCues(doc)
      const result = await engine('render',{workspace,output,staging,plan:{
        settings:{width,height,fps,fit,quality:preview?27:quality},segments,captions:cues
      }},child => {reservation.child=child})
      if (!preview) return {output,...result}
      if (currentPreview) {
        tokens.delete(currentPreview.token)
        await fs.rm(currentPreview.output,{force:true}).catch(() => {})
      }
      currentPreview = {...register(output,'video/mp4'),output}
      return {url:currentPreview.url,...result}
    } catch (error) {
      if (reservation.canceled) return null
      throw error
    } finally {
      activeRender = null
      if (staging) await fs.rm(staging,{force:true,maxRetries:6,retryDelay:100}).catch(() => {})
      if (workspace) await fs.rm(workspace,{recursive:true,force:true,maxRetries:6,retryDelay:100})
    }
  })
  on('cancel',() => {
    if (activeRender) {
      activeRender.canceled = true
      terminate(activeRender.child)
    }
  })
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  if (process.env.PATPAT_TEST_PROFILE && !app.isPackaged) app.setPath('userData',process.env.PATPAT_TEST_PROFILE)
  app.on('second-instance', () => {if (window?.isMinimized()) window.restore(); window?.focus()})
  app.whenReady().then(async () => {
    runtime = app.getPath('userData')
    await fs.mkdir(runtime,{recursive:true})
    const cache = path.join(runtime,'processing')
    await fs.mkdir(cache,{recursive:true})
    // A single instance owns this directory. Recover temporary data from interrupted sessions.
    for (const dir of await fs.readdir(cache,{withFileTypes:true})) {
      if (dir.isDirectory() && /^job-[a-zA-Z0-9]+$/.test(dir.name)) {
        await fs.rm(path.join(cache,dir.name),{recursive:true,force:true}).catch(() => {})
      }
    }
    work = await fs.mkdtemp(path.join(cache,'job-'))
    protocol.handle('patmedia',mediaResponse)
    registerIpc()
    window = new BrowserWindow({
      width:1440,height:900,minWidth:1024,minHeight:720,backgroundColor:'#111217',
      title:'PatPat Edit',autoHideMenuBar:true,show:false,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}
    })
    window.webContents.setWindowOpenHandler(() => ({action:'deny'}))
    window.webContents.on('will-navigate',event => event.preventDefault())
    window.webContents.session.setPermissionRequestHandler((_contents,_permission,callback) => callback(false))
    window.once('ready-to-show', () => window.show())
    await window.loadURL(entry)
  }).catch(error => {dialog.showErrorBox('PatPat Edit',error.message);app.quit()})
  app.on('window-all-closed',()=>app.quit())
  app.on('before-quit', event => {
    if (shuttingDown) return
    event.preventDefault()
    shuttingDown = true
    for (const child of children) terminate(child)
    stateQueue.finally(async () => {
      if (work) await fs.rm(work,{recursive:true,force:true,maxRetries:2}).catch(() => {})
      app.quit()
    })
  })
}
