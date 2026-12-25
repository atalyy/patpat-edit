import {AudioLines,Captions,Film,Magnet,Minus,Plus,Scissors,Trash2} from 'lucide-react'
import type {DragEvent} from 'react'
import {fmt,length} from './state'
import type {Clip,Cue,Media,Project} from './state'
import type {Word} from './i18n'

export function offsets(clips:Clip[]){
  let offset=0
  return clips.map(clip=>{const start=offset;offset+=length(clip);return{clip,start}})
}
export function timelineCues(doc:Project){
  return offsets(doc.clips).flatMap(({clip,start})=>(doc.media.find(a=>a.id===clip.asset)?.cues||[])
    .map(cue=>({...cue,start:start+Math.max(0,cue.start-clip.start),end:start+Math.min(length(clip),cue.end-clip.start)}))
    .filter(cue=>cue.end-cue.start>=.01))
}
interface Props{
  t:(key:Word)=>string;doc:Project;media:Record<string,Media>;total:number;time:number;
  selected?:Clip;waveforms:Record<string,number[]>;snap:boolean;zoom:number;busy:boolean;cues:Cue[];
  setSnap(value:boolean):void;setZoom(value:number):void;split():void;trim():void;remove():void;
  seek(value:number):void;select(id:string,start:number):void;reorder(event:DragEvent,target:string):void;
}
export default function Timeline(p:Props){
  const {t,doc,media,total,time,selected,waveforms,snap,zoom,busy,cues}=p
  const pps=zoom*Math.max(12,Math.min(70,670/Math.max(total,1)))
  const width=Math.max(720,total*pps+120)
  const clips=offsets(doc.clips)
  const step=Math.max(1,Math.ceil(total/10))
  return <section className="timeline panel">
    <div className="timeline-tools"><strong>{t('source')}</strong><i/>
      <button className="icon" title={t('split')} aria-label={t('split')} disabled={busy||!selected} onClick={p.split}><Scissors size={17}/></button>
      <button className="icon" title={t('trim')} aria-label={t('trim')} disabled={busy||!selected} onClick={p.trim}><Film size={17}/></button>
      <button className="icon" title={t('remove')} aria-label={t('remove')} disabled={busy||!selected} onClick={p.remove}><Trash2 size={16}/></button>
      <button className={'icon '+(snap?'accent':'')} title={t('snap')} aria-label={t('snap')} aria-pressed={snap} onClick={()=>p.setSnap(!snap)}><Magnet size={17}/></button>
      <div className="timeline-zoom"><span>{doc.clips.length} {t('clips')}</span><Minus size={14}/>
        <input type="range" min=".5" max="5" step=".1" value={zoom} onChange={e=>p.setZoom(Number(e.target.value))} aria-label={t('zoom')}/><Plus size={14}/></div>
    </div>
    <div className="tracks">
      <div className="track-labels"><div/><div><Film size={15}/>{t('video')}</div><div><AudioLines size={15}/>{t('audio')}</div><div><Captions size={15}/>{t('captions')}</div></div>
      <div className="track-scroll" onDragOver={e=>e.preventDefault()} onDrop={e=>p.reorder(e,'')}>
        <div className="track-content" style={{width}}>
          <div className="ruler" role="slider" aria-label={t('source')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={time} tabIndex={0}
            onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();p.seek(time+(e.key==='ArrowRight'?.2:-.2))}}}
            onClick={e=>{
              let value=(e.clientX-e.currentTarget.getBoundingClientRect().left)/pps
              const nearest=snap&&clips.find(c=>Math.abs(c.start-value)*pps<8)
              if(nearest)value=nearest.start
              p.seek(value)
            }}>{Array.from({length:Math.min(100,Math.ceil(width/pps/step)+1)},(_,i)=><span key={i} style={{left:i*pps*step}}>{fmt(i*step).slice(0,-4)}</span>)}</div>
          <div className="track">{clips.map(({clip,start})=><button key={clip.id} className={'clip '+(selected?.id===clip.id?'selected':'')}
            draggable={!busy} onDragStart={e=>e.dataTransfer.setData('application/x-patpat-clip',clip.id)} onDrop={e=>p.reorder(e,clip.id)}
            title={media[clip.asset]?.name} aria-label={t('select')+' '+media[clip.asset]?.name} style={{left:start*pps,width:Math.max(3,length(clip)*pps-2)}}
            onClick={()=>p.select(clip.id,start)}>{media[clip.asset]?.image&&<img src={media[clip.asset].image} alt=""/>}<span>{media[clip.asset]?.name}</span></button>)}</div>
          <div className="track">{clips.filter(({clip})=>media[clip.asset]?.audioIndex!=null).map(({clip,start})=>{
            const values=waveforms[clip.asset]||[]
            const span=media[clip.asset]?.duration||1
            const bins=values.slice(Math.floor(clip.start/span*values.length),Math.ceil(clip.end/span*values.length))
            return <button key={clip.id} className="wave" aria-label={t('audio')+' '+media[clip.asset]?.name} style={{left:start*pps,width:Math.max(3,length(clip)*pps-2)}} onClick={()=>p.select(clip.id,start)}>
              {bins.map((peak,i)=><i key={i} style={{height:Math.max(1,Math.sqrt(peak)*26)}}/>)}</button>
          })}</div>
          <div className="track">{cues.map((cue,i)=><button className="cue-block" key={i} title={cue.text} style={{left:cue.start*pps,width:Math.max(3,(cue.end-cue.start)*pps-1)}} onClick={()=>p.seek(cue.start)}>{cue.text}</button>)}</div>
          {!!clips.length&&<div className="playhead" style={{left:Math.min(width-1,time*pps)}}><b/></div>}
        </div>
      </div>
    </div>
  </section>
}
