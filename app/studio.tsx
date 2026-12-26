import {useEffect,useRef,useState} from 'react'
import type {CSSProperties,DragEvent,PointerEvent as ReactPointer,ReactNode} from 'react'
import {Captions,Check,ChevronDown,Clapperboard,Download,Film,Files,FolderOpen,House,ImagePlus,
  Maximize,Pause,Play,Plus,Redo2,Save,Settings2,SkipBack,Sparkles,Undo2,X} from 'lucide-react'
import {api,createProject,duration,evaluate,fmt,length,useEditor,uuid} from './state'
import type {Clip,Lang,Media,Plan,Profile,Project} from './state'
import {translate} from './i18n'
import type {Word} from './i18n'
import Timeline,{offsets,timelineCues} from './timeline'
import Assistant from './ai'
import type {Pending} from './ai'
import profiles from '../presets/profiles.json'

type Modal='settings'|'export'|'new'|'trim'|null

export default function Studio(){
  const {doc,media,past,future,setPage,commit,undo,redo}=useEditor()
  const [lang,setLang]=useState<Lang>(localStorage.getItem('patpat-language')==='en'?'en':'tr')
  const t=(key:Word)=>translate(lang,key)
  const [modal,setModal]=useState<Modal>(null)
  const [recent,setRecent]=useState<string[]>([])
  const [health,setHealth]=useState<Awaited<ReturnType<typeof api.health>>>()
  const [busy,setBusy]=useState<Word|null>(null)
  const [progress,setProgress]=useState(0)
  const [message,setMessage]=useState<{text:string;error:boolean}>()
  const [tab,setTab]=useState<'library'|'captions'>('library')
  const [selection,setSelection]=useState('')
  const [active,setActive]=useState('')
  const [time,setTime]=useState(0)
  const [playing,setPlaying]=useState(false)
  const [safe,setSafe]=useState(false)
  const [codecError,setCodecError]=useState(false)
  const [preview,setPreview]=useState<string>()
  const [request,setRequest]=useState('')
  const [lastRequest,setLastRequest]=useState('')
  const [pending,setPending]=useState<Pending|null>(null)
  const [captionLanguage,setCaptionLanguage]=useState<'tr'|'en'|'auto'>('auto')
  const [projectName,setProjectName]=useState('')
  const [trim,setTrim]=useState({start:'0',end:'0'})
  const [snap,setSnap]=useState(true)
  const [zoom,setZoom]=useState(1)
  const [left,setLeft]=useState(250)
  const [right,setRight]=useState(314)
  const [bottom,setBottom]=useState(252)
  const [waveforms,setWaveforms]=useState<Record<string,number[]>>({})
  const player=useRef<HTMLVideoElement>(null)
  const playbackFrame=useRef<()=>void>(()=>{})
  const seekTarget=useRef(0)
  const queuePlay=useRef(false)
  const transition=useRef(false)
  const loading=useRef(false)
  const clipList=offsets(doc?.clips||[])
  const total=doc?duration(doc):0
  const selected=clipList.find(item=>item.clip.id===selection)||clipList[0]
  const current=clipList.find(item=>item.clip.id===active)||clipList[0]
  const item=current?media[current.clip.asset]:undefined
  const selectedMedia=selected?media[selected.clip.asset]:undefined
  const selectedAsset=selected&&doc?.media.find(a=>a.id===selected.clip.asset)
  const profile=profiles.find(item=>item.id===doc?.settings.profile)
  const portrait=Boolean(profile&&profile.height>profile.width)
  const videoSrc=preview||item?.url
  const cues=doc?timelineCues(doc):[]
  const visibleCue=!preview&&cues.find(cue=>time>=cue.start&&time<cue.end)

  function notify(text:string,error=false){setMessage({text,error})}
  function fail(error:unknown){
    let text=(error instanceof Error?error.message:String(error)).replace(/^Error invoking remote method '[^']+': Error: /,'')
    const keys:Record<string,Word>={NO_SPEECH:'noSpeech',INVALID_RANGE:'rangeError',INVALID_TIMELINE:'timelineError'}
    if(keys[text])text=t(keys[text])
    if(text.includes('Unsupported command'))text=t('planError')
    notify(text,true)
  }
  async function run<T>(label:Word,action:()=>Promise<T>){
    if(loading.current)return
    loading.current=true;setBusy(label)
    try{return await action()}
    catch(error){fail(error)}
    finally{loading.current=false;setBusy(null)}
  }
  const refresh=()=>api.health().then(setHealth).catch(fail)
  const recents=()=>api.recent().then(setRecent).catch(fail)
  useEffect(()=>{void refresh();void recents();return api.onProgress(setProgress)},[])
  useEffect(()=>{localStorage.setItem('patpat-language',lang);document.documentElement.lang=lang},[lang])
  useEffect(()=>{
    if(!doc)return
    void api.autosave(doc).catch(fail)
    setPending(null);setPreview(undefined);setCodecError(false)
    player.current?.pause()
    if(!doc.clips.some(clip=>clip.id===active)){
      const first=doc.clips[0]
      seekTarget.current=first?.start||0
      setActive(first?.id||'');setTime(0)
      if(player.current&&first)player.current.currentTime=first.start
    }
  },[doc])
  useEffect(()=>{
    if(!selectedMedia||selectedMedia.audioIndex===null||waveforms[selectedMedia.id])return
    let keep=true
    void api.waveform(selectedMedia.id).then(values=>{
      if(keep)setWaveforms(old=>({...old,[selectedMedia.id]:values}))
    }).catch(()=>{})
    return()=>{keep=false}
  },[selectedMedia?.id])
  useEffect(()=>{
    if(!message)return
    const timer=setTimeout(()=>setMessage(undefined),message.error?14000:6500)
    return()=>clearTimeout(timer)
  },[message])
  useEffect(()=>{
    const listener=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&doc){e.preventDefault();void save()}
      if((e.target as HTMLElement)?.closest('input,textarea,select,button')||modal||busy||!doc)return
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();e.shiftKey?redo():undo()
      }else if(e.code==='Space'){e.preventDefault();toggle()}
      else if(e.key==='Delete'&&selected)removeClip()
    }
    document.addEventListener('keydown',listener)
    return()=>document.removeEventListener('keydown',listener)
  })
  function enter(project:Project|null,items:Media[]=[]){
    player.current?.pause()
    setPage(project,items);setSelection('');setActive('');setTime(0);setTab('library')
    setLastRequest('');setRequest('');setPending(null);setPreview(undefined);setPlaying(false);setCodecError(false)
    seekTarget.current=0;transition.current=false;queuePlay.current=false
  }
  function importMedia(files?:FileList){
    return run('progress',async()=>{
      const loaded=await (files?api.importDrop(files):api.importMedia())
      const next=doc||createProject(t('unnamed'))
      if(next.media.length+loaded.items.length>120||next.clips.length+loaded.items.length>400)throw Error('Project media limit reached.')
      if(loaded.items.length){
        const clips=loaded.items.map(asset=>({id:uuid(),asset:asset.id,start:0,end:asset.duration}))
        const project={...next,media:[...next.media,...loaded.items.map(asset=>({id:asset.id,cues:[]}))],clips:[...next.clips,...clips]}
        if(doc)commit(project,loaded.items)
        else enter(project,loaded.items)
        setSelection(clips[0].id)
      }
      if(loaded.errors.length)notify(t('dropped')+'\n'+loaded.errors.join('\n'),true)
    })
  }
  function loadProject(action:()=>ReturnType<typeof api.open>){
    return run('progress',async()=>{const loaded=await action();if(loaded)enter(loaded.doc,loaded.media);else if(action===api.recover)notify(t('noRecent'))})
  }
  function save(){
    if(doc)return run('progress',async()=>{if(await api.save(doc)){notify(t('complete'));void recents()}})
  }
  function seek(value:number,continuePlay=false,exactClip?:string){
    if(!clipList.length)return
    const clamped=Math.min(Math.max(0,total-.001),Math.max(0,value))
    setTime(clamped)
    if(preview){if(player.current)player.current.currentTime=clamped;return}
    const target=clipList.find(x=>x.clip.id===exactClip)||clipList.find(x=>clamped<x.start+length(x.clip))||clipList.at(-1)!
    seekTarget.current=target.clip.start+Math.max(0,clamped-target.start)
    if(target.clip.asset===current?.clip.asset&&player.current){
      player.current.currentTime=seekTarget.current;transition.current=false
      if(continuePlay)void player.current.play().catch(()=>{})
    }else{queuePlay.current=continuePlay;transition.current=true}
    setCodecError(false);setActive(target.clip.id)
  }
  function onTime(){
    const video=player.current
    if(!video||transition.current)return
    if(preview){setTime(video.currentTime);return}
    if(!current)return
    const local=video.currentTime
    if(local>=current.clip.end-.012||video.ended){
      const next=clipList[clipList.findIndex(c=>c.clip.id===current.clip.id)+1]
      if(next){seek(next.start,playing,next.clip.id);return}
      video.pause();setTime(total);return
    }
    setTime(current.start+Math.max(0,local-current.clip.start))
  }
  playbackFrame.current=onTime
  useEffect(()=>{
    if(!playing)return
    let frame=0
    const sync=()=>{
      if(player.current&&!player.current.paused)playbackFrame.current()
      frame=requestAnimationFrame(sync)
    }
    frame=requestAnimationFrame(sync)
    return()=>cancelAnimationFrame(frame)
  },[playing])
  function toggle(){
    const video=player.current
    if(!video)return
    if(!video.paused)video.pause()
    else{
      if(time>=total-.02)seek(0,true)
      if(!transition.current)void video.play().catch(()=>setCodecError(true))
    }
  }
  function split(){
    if(!doc)return
    const match=clipList.find(x=>time-x.start>=.04&&x.start+length(x.clip)-time>=.04)
    if(!match){notify(t('rangeError'),true);return}
    const cut=match.clip.start+time-match.start
    const second={...match.clip,id:uuid(),start:cut}
    commit({...doc,clips:doc.clips.flatMap(c=>c.id===match.clip.id?[{...c,end:cut},second]:[c])})
    setSelection(second.id)
  }
  function removeClip(){if(doc&&selected)commit({...doc,clips:doc.clips.filter(c=>c.id!==selected.clip.id)})}
  function trimClip(){
    if(!doc||!selected)return
    const start=Number(trim.start),end=Number(trim.end)
    if(!trim.start||!trim.end||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end-start<.039||end>(selectedMedia?.duration||0)){
      notify(t('rangeError'),true);return
    }
    commit({...doc,clips:doc.clips.map(c=>c.id===selected.clip.id?{...c,start,end}:c)})
    setModal(null)
    if(player.current&&selected.clip.id===current?.clip.id)player.current.currentTime=start
  }
  function reorder(e:DragEvent,target:string){
    const dragged=e.dataTransfer.getData('application/x-patpat-clip')
    const asset=e.dataTransfer.getData('application/x-patpat-asset')
    if(!doc||busy||(!dragged&&!asset))return
    e.preventDefault();e.stopPropagation()
    if(dragged===target)return
    const clip=doc.clips.find(c=>c.id===dragged)||(asset&&doc.media.some(a=>a.id===asset)&&media[asset]?
      {id:uuid(),asset,start:0,end:media[asset].duration}:null)
    if(!clip)return
    const clips=doc.clips.filter(c=>c.id!==dragged)
    if(clips.length>=400)return
    const index=clips.findIndex(c=>c.id===target)
    clips.splice(index<0?clips.length:index,0,clip)
    commit({...doc,clips});setSelection(clip.id)
  }
  function ask(text:string,structured?:Plan){
    if(!doc?.clips.length||!text.trim())return
    return run('preparing',async()=>{
      setLastRequest(text);setRequest('');setPending(null)
      const plan=structured||await api.plan(text)
      const next=await evaluate(doc,plan,media)
      setPending({base:doc,next,plan})
    })
  }
  function render(previewOnly:boolean){
    if(!doc?.clips.length)return
    setModal(null);setProgress(0)
    return run('assembling',async()=>{
      const result=await api.render(doc,previewOnly)
      if(result?.url){
        player.current?.pause();queuePlay.current=false;transition.current=false
        seekTarget.current=0;setCodecError(false);setPreview(result.url);setTime(0)
      }
      if(result?.output)notify(result.width+' × '+result.height+' · H.264 · '+fmt(result.duration)+'\n'+result.output)
    })
  }
  function size(e:ReactPointer<HTMLDivElement>,kind:'left'|'right'|'bottom'){
    e.preventDefault()
    const grip=e.currentTarget
    const initial=kind==='left'?left:kind==='right'?right:bottom
    const coordinate=kind==='bottom'?e.clientY:e.clientX
    grip.setPointerCapture(e.pointerId)
    const move=(event:globalThis.PointerEvent)=>{
      const distance=(kind==='bottom'?event.clientY:event.clientX)-coordinate
      const value=initial+(kind==='left'?distance:-distance)
      if(kind==='left')setLeft(Math.min(330,Math.max(190,value)))
      else if(kind==='right')setRight(Math.min(400,Math.max(255,value)))
      else setBottom(Math.min(420,Math.max(200,value)))
    }
    const end=()=>{grip.removeEventListener('pointermove',move);grip.removeEventListener('lostpointercapture',end)}
    grip.addEventListener('pointermove',move);grip.addEventListener('lostpointercapture',end)
  }
  const icon=(label:Word,child:ReactNode,action:()=>void,disabled=false,extra='')=>
    <button type="button" className={'icon '+extra} title={t(label)} aria-label={t(label)} onClick={action} disabled={disabled}>{child}</button>
  const canvasRatio=profile?.width&&profile.height?profile.width/profile.height:(item?.width||16)/(item?.height||9)


  return <div className="app" onDragOver={e=>e.preventDefault()} onDrop={e=>{
    e.preventDefault();if(e.dataTransfer.files.length&&!busy)void importMedia(e.dataTransfer.files)
  }}>
    <header className="top">
      <div className="brand"><div className="mark"><Play size={18} fill="currentColor"/></div><div><strong>PatPat Edit</strong><small>KARA PRODUCTION</small></div></div>
      {doc&&<div className="top-project">{icon('home',<House size={17}/>,()=>{enter(null);void recents()},!!busy)}<span>/</span>
        <input aria-label={t('name')} defaultValue={doc.name} key={doc.id+':'+doc.name} maxLength={120}
          onBlur={e=>{const name=e.target.value.trim();if(name&&name!==doc.name)commit({...doc,name});else e.target.value=doc.name}} disabled={!!busy}/></div>}
      <div className="top-actions">
        {doc&&<>{icon('undo',<Undo2 size={17}/>,undo,!past.length||!!busy)}
          {icon('redo',<Redo2 size={17}/>,redo,!future.length||!!busy)}
          {icon('save',<Save size={17}/>,()=>void save(),!!busy)}<i/></>}
        {icon('settings',<Settings2 size={17}/>,()=>{setModal('settings');void refresh()},!!busy)}
        <button className="language" onClick={()=>setLang(lang==='tr'?'en':'tr')} aria-label={t('language')}>{lang.toUpperCase()} <ChevronDown size={12}/></button>
        {doc&&<button className="primary export" disabled={!doc.clips.length||!!busy} onClick={()=>setModal('export')}><Download size={16}/>{t('export')}</button>}
      </div>
    </header>
    {!doc?<main className="home">
      <section className="hero"><div className="hero-content">
        <div className="home-icon"><Clapperboard size={33}/></div><div className="caption-label">{t('studio')}</div>
        <h1>{t('welcome')}</h1><p>{t('intro')}</p>
        <div className="home-actions"><button className="primary" disabled={!!busy} onClick={()=>{setProjectName(t('unnamed'));setModal('new')}}><Plus size={17}/>{t('new')}</button>
          <button disabled={!!busy} onClick={()=>void importMedia()}><ImagePlus size={17}/>{t('import')}</button></div>
      </div><div className="hero-art" aria-hidden="true"><div className="art-window"><div className="art-play"><Play size={42} fill="currentColor"/></div><div className="art-track"><i/><i/><i/></div></div></div></section>
      <section className="recent">
        <div className="recent-heading"><h2>{t('recent')}</h2><div><button disabled={!!busy} onClick={()=>void loadProject(api.recover)}><Undo2 size={15}/>{t('recovery')}</button>
          <button disabled={!!busy} onClick={()=>void loadProject(api.open)}><FolderOpen size={16}/>{t('open')}</button></div></div>
        {recent.length?<div className="recent-list">{recent.map((name,i)=>
          <button key={i} disabled={!!busy} onClick={()=>void loadProject(()=>api.openRecent(i))}><Files size={23}/><strong>{name}</strong><small>.patpat</small></button>
        )}</div>:<div className="recent-empty"><FolderOpen size={18}/>{t('noRecent')}</div>}
      </section>
    </main>:
    <main className="editor" style={{'--left':left+'px','--right':right+'px','--bottom':bottom+'px'} as CSSProperties}>
      <aside className="library panel">
        <div className="tabs">
          <button className={tab==='library'?'chosen':''} onClick={()=>setTab('library')}><Film size={16}/>{t('library')}</button>
          <button className={tab==='captions'?'chosen':''} onClick={()=>setTab('captions')}><Captions size={16}/>{t('captions')}</button>
        </div>
        {tab==='library'?<div className="library-body">
          <button className="import" onClick={()=>void importMedia()} disabled={!!busy}><Plus size={18}/>{t('import')}</button>
          {doc.media.length===0?<div className="empty-library"><ImagePlus size={25}/>{t('choose')}</div>:
          <div className="media-grid">{doc.media.map(asset=>{
            const data=media[asset.id]
            return data&&<div key={data.id} draggable={!busy} className="media-card" onDragStart={e=>e.dataTransfer.setData('application/x-patpat-asset',data.id)}>
              <div className="media-thumb">{data.image&&<img src={data.image} alt=""/>}<small>{fmt(data.duration).slice(0,-4)}</small></div>
              <div className="media-caption"><span title={data.name}>{data.name}</span>{icon('add',<Plus size={15}/>,()=>{
                if(doc.clips.length>=400)return
                const clip={id:uuid(),asset:data.id,start:0,end:data.duration}
                commit({...doc,clips:[...doc.clips,clip]});setSelection(clip.id)
              },!!busy)}</div>
            </div>
          })}</div>}
        </div>:<div className="library-body caption-panel">
          <p>{t('captionNote')}</p><select aria-label={t('language')} value={captionLanguage} onChange={e=>setCaptionLanguage(e.target.value as typeof captionLanguage)}>
            <option value="auto">{t('auto')}</option><option value="tr">Türkçe</option><option value="en">English</option>
          </select>
          <button disabled={!!busy||!doc.clips.length} onClick={()=>void ask(t('generate'),{version:1,operations:[{type:'captions',language:captionLanguage}]})}><Sparkles size={15}/>{t('generate')}</button>
          <div className="subtitle-actions">{(['srt','vtt'] as const).map(format=><button key={format} disabled={!!busy||!cues.length} onClick={()=>void run('progress',async()=>{if(await api.subtitles(doc,format))notify(t('complete'))})}>{format.toUpperCase()} <Download size={13}/></button>)}</div>
          {!selectedAsset?.cues.length?<p>{t('captionEmpty')}</p>:selectedAsset.cues.map((cue,i)=><label className="cue" key={i}><small>{fmt(cue.start)} → {fmt(cue.end)}</small>
            <input aria-label={fmt(cue.start)} key={cue.text} defaultValue={cue.text} maxLength={300} disabled={!!busy} onBlur={e=>{
              const text=e.target.value
              if(text===cue.text)return
              commit({...doc,media:doc.media.map(asset=>asset.id===selectedAsset.id?{...asset,cues:asset.cues.map((word,j)=>i===j?{...word,text}:word)}:asset)})
            }}/></label>)}
        </div>}
      </aside>
      <div className="resize left-grip" onPointerDown={e=>size(e,'left')} title={t('resize')}/>
      <section className="monitor panel">
        <div className="panel-head"><span><Maximize size={15}/>{t('preview')}</span>
          <div className="monitor-actions">
            {preview&&<button className="plain" onClick={()=>{seekTarget.current=current?.clip.start||0;setPreview(undefined);setTime(current?.start||0)}}>{t('source')}</button>}
            <button className={'plain '+(safe?'accent':'')} title={t('safeGuide')} disabled={!item} onClick={()=>setSafe(!safe)}>{t('safe')}</button>
            {icon('previewRender',<Film size={16}/>,()=>void render(true),!!busy||!item)}
          </div></div>
        <div className="screen">
          {videoSrc?<div className="stage" style={{'--ratio':canvasRatio} as CSSProperties}>
            <video ref={player} src={videoSrc} playsInline aria-label={t('preview')} style={{objectFit:preview||doc.settings.fit!=='crop'?'contain':'cover'}}
              onLoadedMetadata={()=>{transition.current=false;if(player.current){player.current.currentTime=preview?0:seekTarget.current;if(queuePlay.current)void player.current.play().catch(()=>{});queuePlay.current=false}}}
              onTimeUpdate={onTime} onEnded={()=>{if(preview){setPlaying(false);return}onTime()}}
              onPlay={()=>setPlaying(true)} onPause={()=>{if(!transition.current)setPlaying(false)}} onError={()=>setCodecError(true)}/>
            {safe&&<div className={'safe-zone '+(portrait?'portrait':'')}/>}
            {visibleCue&&<span className="screen-caption">{visibleCue.text}</span>}
            {codecError&&<div className="codec-error">{t('browserCodec')}</div>}
          </div>:<div className="blank-screen"><div className="blank-icon"><Film size={34}/></div><span>{t('empty')}</span><button disabled={!!busy} onClick={()=>void importMedia()}><Plus size={15}/>{t('import')}</button></div>}
        </div>
        <div className="transport"><span>{fmt(time)} <b>/</b> {fmt(total)}</span><div>
          {icon('start',<SkipBack size={17}/>,()=>seek(0),!item)}
          {icon(playing?'pause':'play',playing?<Pause size={18} fill="currentColor"/>:<Play size={18} fill="currentColor"/>,toggle,!item||codecError,'play-button')}
        </div><span className="monitor-meta">{preview?t('edited'):doc.settings.profile==='original'?t('original'):profile?.label} <b>·</b> {doc.settings.fps} FPS</span></div>
      </section>
      <div className="resize right-grip" onPointerDown={e=>size(e,'right')} title={t('resize')}/>
      <Assistant t={t} disabled={!doc.clips.length} busy={!!busy} request={request} last={lastRequest} pending={pending}
        setRequest={setRequest} ask={(text,plan)=>void ask(text,plan)} apply={()=>{
          if(pending?.base!==doc)return
          commit(pending.next);setPending(null);notify(t('applied'))
        }} discard={()=>setPending(null)}/>
      <div className="resize bottom-grip" onPointerDown={e=>size(e,'bottom')} title={t('resize')}/>
      <Timeline t={t} doc={doc} media={media} total={total} time={time} selected={selected?.clip} waveforms={waveforms}
        snap={snap} zoom={zoom} busy={!!busy} cues={cues} setSnap={setSnap} setZoom={setZoom} split={split}
        trim={()=>{if(selected){setTrim({start:String(selected.clip.start),end:String(selected.clip.end)});setModal('trim')}}}
        remove={removeClip} seek={value=>seek(value,playing)} select={(id,start)=>{setSelection(id);seek(start,playing,id)}} reorder={reorder}/>
    </main>}


    {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal(null)}}>
      <section className="dialog" role="dialog" aria-modal="true" aria-label={t(modal==='settings'?'settings':modal==='export'?'export':modal==='new'?'new':'trim')}>
        <div className="dialog-head"><h2>{t(modal==='settings'?'settings':modal==='export'?'export':modal==='new'?'new':'trim')}</h2>{icon('cancel',<X size={19}/>,()=>setModal(null),!!busy)}</div>
        {modal==='new'&&<form onSubmit={e=>{e.preventDefault();if(projectName.trim()){enter(createProject(projectName.trim()));setModal(null)}}}>
          <label>{t('name')}<input autoFocus value={projectName} maxLength={120} onChange={e=>setProjectName(e.target.value)}/></label>
          <button type="submit" className="primary" disabled={!projectName.trim()}><Plus size={17}/>{t('create')}</button>
        </form>}
        {modal==='trim'&&<form onSubmit={e=>{e.preventDefault();trimClip()}}>
          <div className="form-grid">
            <label>{t('start')} (s)<input type="number" min="0" step="any" value={trim.start} onChange={e=>setTrim({...trim,start:e.target.value})}/></label>
            <label>{t('end')} (s)<input type="number" min="0" step="any" value={trim.end} onChange={e=>setTrim({...trim,end:e.target.value})}/></label>
          </div><button type="submit" className="primary"><Check size={17}/>{t('confirm')}</button>
        </form>}
        {modal==='settings'&&<div className="dialog-body">
          <label>{t('language')}<select value={lang} onChange={e=>setLang(e.target.value as Lang)}><option value="tr">Türkçe</option><option value="en">English</option></select></label>
          <h3>{t('dependency')}</h3>
          <div className="health">{(['python','ffmpeg','ffprobe','captions'] as const).map((key,i)=>
            <div key={key}><span>{['Python','FFmpeg','FFprobe','Faster-Whisper · tiny'][i]}</span><small className={health?.[key]?'good':''}>{health?health[key]?t('ready'):t('missing'):'…'}</small></div>)}</div>
          <p>{t('installNote')}</p>
          <div className="dialog-actions">
            <button disabled={!!busy} onClick={()=>void run('progress',async()=>{await api.setup(false);await refresh()})}>{t('install')}</button>
            <button disabled={!!busy} onClick={()=>void run('progress',async()=>{await api.setup(true);await refresh()})}>{t('model')}</button>
            <button disabled={!!busy} onClick={()=>void refresh()}>{t('verify')}</button>
          </div>
        </div>}
        {modal==='export'&&doc&&<div className="dialog-body"><div className="form-grid">
          <label>{t('file')}<input readOnly value="MP4 · H.264 / AAC"/></label>
          <label>{t('profile')}<select value={doc.settings.profile} onChange={e=>commit({...doc,settings:{...doc.settings,profile:e.target.value as Profile}})}>
            {profiles.map(p=><option key={p.id} value={p.id}>{p.id==='original'?t('original'):p.label}</option>)}
          </select></label>
          <label>{t('fit')}<select value={doc.settings.fit} onChange={e=>commit({...doc,settings:{...doc.settings,fit:e.target.value as Project['settings']['fit']}})}>
            <option value="fit">{t('fitIn')}</option><option value="crop">{t('fill')}</option><option value="blur">{t('blur')}</option>
          </select></label>
          <label>{t('resolution')}<select value={doc.settings.resolution} onChange={e=>commit({...doc,settings:{...doc.settings,resolution:Number(e.target.value)}})}>
            {[0,480,720,1080,1440,2160].map(v=><option key={v} value={v}>{v?v===2160?'4K':v+'p':t('original')}</option>)}
          </select></label>
          <label>{t('fps')}<select value={doc.settings.fps} onChange={e=>commit({...doc,settings:{...doc.settings,fps:Number(e.target.value)}})}>
            {[24,25,30,50,60].map(v=><option key={v}>{v}</option>)}
          </select></label>
          <label>{t('quality')}<select value={doc.settings.quality} onChange={e=>commit({...doc,settings:{...doc.settings,quality:Number(e.target.value)}})}>
            <option value="18">{t('high')}</option><option value="22">{t('standard')}</option><option value="27">{t('compact')}</option>
          </select></label>
        </div><div className="dialog-actions"><button className="primary" onClick={()=>void render(false)}><Download size={17}/>{t('export')}</button></div></div>}
      </section>
    </div>}
    {busy&&<div className="job" aria-live="polite"><span className="spinner"/><strong>{t(busy)}</strong>{busy==='assembling'&&
      <><progress value={progress} max={100}/><span>{Math.floor(progress)}%</span><button onClick={()=>void api.cancel()}>{t('cancel')}</button></>}</div>}
    {message&&<div className={'toast '+(message.error?'error':'')} role={message.error?'alert':'status'}><span>{message.text}</span><button className="icon" onClick={()=>setMessage(undefined)} aria-label={t('cancel')}><X size={17}/></button></div>}
  </div>
}
