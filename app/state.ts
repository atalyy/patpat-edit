import {create} from 'zustand'

export type Lang = 'tr' | 'en'
export type Cue = {start:number; end:number; text:string}
export type Media = {id:string; name:string; url:string; image:string; duration:number; width:number; height:number; audioIndex:number|null; codec:string}
export type Clip = {id:string; asset:string; start:number; end:number}
export type Profile = 'original'|'tiktok'|'reels'|'shorts'|'youtube'|'square'|'portrait'
export type Settings = {profile:Profile; fit:'fit'|'crop'|'blur'; fps:number; quality:number; resolution:number}
export type Project = {version:1;id:string;name:string;media:{id:string;cues:Cue[]}[];clips:Clip[];settings:Settings}
export type Operation =
  | {type:'captions';language:'tr'|'en'|'auto'}
  | {type:'profile';profile:Profile}
  | {type:'limit'|'removeFirst'|'removeLast';seconds:number}
  | {type:'removeRange'|'keepRange';start:number;end:number}
  | {type:'silence'}
export type Plan = {version:1;operations:Operation[]}
type Restored = {doc:Project;media:Media[]}
type Imported = {items:Media[];errors:string[]}
type Health = {ffmpeg:boolean;ffprobe:boolean;python:boolean;captions:boolean}
type Rendered = {duration:number;width:number;height:number;codec:string;url?:string;output?:string}

declare global {
  interface Window {
    patpat: {
      importMedia():Promise<Imported>; importDrop(files:FileList):Promise<Imported>
      open():Promise<Restored|null>; openRecent(index:number):Promise<Restored|null>
      recent():Promise<string[]>; recover():Promise<Restored|null>
      save(doc:Project):Promise<boolean>; autosave(doc:Project):Promise<void>
      health():Promise<Health>; setup(captions:boolean):Promise<void>
      plan(text:string):Promise<Plan>; silence(id:string):Promise<[number,number][]>
      transcribe(id:string,language:'auto'|'tr'|'en'):Promise<Cue[]>
      waveform(id:string):Promise<number[]>
      render(doc:Project,preview:boolean):Promise<Rendered|null>
      subtitles(doc:Project,format:'srt'|'vtt'):Promise<boolean>
      cancel():Promise<void>; onProgress(action:(progress:number)=>void):()=>void
    }
  }
}

export const api=window.patpat
export const uuid=()=>crypto.randomUUID()
export const createProject=(name:string):Project=>({
  version:1,id:uuid(),name,media:[],clips:[],settings:{profile:'original',fit:'fit',fps:30,quality:22,resolution:0}
})
export const length=(c:Clip)=>c.end-c.start
export const duration=(p:Project)=>p.clips.reduce((sum,c)=>sum+length(c),0)
export const fmt=(seconds:number)=>{
  const value=Math.round(Math.max(0,seconds)*1000)
  const min=Math.floor(value/60000), sec=Math.floor(value/1000)%60
  return [min,sec].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(value%1000).padStart(3,'0')
}

export function section(clips:Clip[], start:number,end:number) {
  let offset=0
  const result:Clip[]=[]
  for(const c of clips) {
    const first=Math.max(0,start-offset), last=Math.min(length(c),end-offset)
    if(last-first>=.039) result.push({...c,id:uuid(),start:c.start+first,end:c.start+last})
    offset+=length(c)
  }
  return result
}

export async function evaluate(doc:Project, plan:Plan, media:Record<string,Media>) {
  const result=structuredClone(doc)
  for(const op of plan.operations) {
    const total=duration(result)
    if(op.type==='profile') {
      result.settings.profile=op.profile
      result.settings.fit='crop'
    } else if(op.type==='captions') {
      for(const asset of result.media.filter(asset=>result.clips.some(c=>c.asset===asset.id))) {
        if(media[asset.id]?.audioIndex!=null) asset.cues=await api.transcribe(asset.id,op.language)
      }
      if(!result.media.some(a=>a.cues.length)) throw Error('NO_SPEECH')
    } else if(op.type==='silence') {
      const cache=new Map<string,[number,number][]>()
      const clips:Clip[]=[]
      for(const c of result.clips) {
        if(media[c.asset]?.audioIndex==null) {clips.push(c);continue}
        if(!cache.has(c.asset)) cache.set(c.asset,await api.silence(c.asset))
        let cursor=c.start
        for(const [a,b] of cache.get(c.asset)!) {
          const lo=Math.max(a,c.start), hi=Math.min(b,c.end)
          if(hi<=lo) continue
          if(lo-cursor>=.039) clips.push({...c,id:uuid(),start:cursor,end:lo})
          cursor=Math.max(cursor,hi)
        }
        if(c.end-cursor>=.039) clips.push({...c,id:uuid(),start:cursor})
      }
      result.clips=clips
    } else if(op.type==='removeRange'||op.type==='keepRange') {
      if(!Number.isFinite(op.start)||!Number.isFinite(op.end)||op.start<0||op.end>total+.001||op.end<=op.start) throw Error('INVALID_RANGE')
      result.clips=op.type==='keepRange'?section(result.clips,op.start,op.end):
        [...section(result.clips,0,op.start),...section(result.clips,op.end,total)]
    } else if('seconds' in op) {
      if(!Number.isFinite(op.seconds)||op.seconds<=0) throw Error('INVALID_RANGE')
      result.clips=op.type==='limit'?section(result.clips,0,Math.min(total,op.seconds)):
        op.type==='removeFirst'?section(result.clips,op.seconds,total):section(result.clips,0,total-op.seconds)
    }
    if(!result.clips.length||result.clips.length>400) throw Error('INVALID_TIMELINE')
  }
  return result
}

type State={
  doc:Project|null; media:Record<string,Media>; past:Project[]; future:Project[]
  setPage(doc:Project|null,items?:Media[]):void; commit(doc:Project,items?:Media[]):void
  undo():void; redo():void
}
const index=(items:Media[])=>Object.fromEntries(items.map(item=>[item.id,item]))
export const useEditor=create<State>((set,get)=>({
  doc:null,media:{},past:[],future:[],
  setPage:(doc,items=[])=>set({doc,media:index(items),past:[],future:[]}),
  commit:(doc,items=[])=>{
    const previous=get()
    set({doc,media:{...previous.media,...index(items)},past:previous.doc?[...previous.past.slice(-79),previous.doc]:[],future:[]})
  },
  undo:()=>set(s=>{
    const doc=s.past.at(-1)
    return doc&&s.doc?{doc,past:s.past.slice(0,-1),future:[s.doc,...s.future]}:s
  }),
  redo:()=>set(s=>{
    const doc=s.future[0]
    return doc&&s.doc?{doc,past:[...s.past,s.doc],future:s.future.slice(1)}:s
  })
}))
