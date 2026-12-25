import {ArrowUp,AudioLines,Captions,Check,Maximize,Scissors,Sparkles,X} from 'lucide-react'
import {duration,fmt} from './state'
import type {Plan,Project} from './state'
import type {Word} from './i18n'
import profiles from '../presets/profiles.json'

export type Pending={base:Project;next:Project;plan:Plan}
interface Props{
  t:(key:Word)=>string; disabled:boolean;busy:boolean; request:string;last:string; pending:Pending|null;
  setRequest(value:string):void;ask(text:string,plan?:Plan):void;apply():void;discard():void
}
export default function Assistant({t,disabled,busy,request,last,pending,setRequest,ask,apply,discard}:Props){
  function label(op:Plan['operations'][number]){
    if(op.type==='profile')return t('profile')+' · '+profiles.find(x=>x.id===op.profile)?.label
    if(op.type==='captions')return t('generate')+' · '+(op.language==='auto'?t('auto'):op.language.toUpperCase())
    if(op.type==='silence')return t('silence')
    if('seconds' in op)return t(op.type==='limit'?'limit':op.type==='removeFirst'?'cutFirst':'cutLast')+' · '+fmt(op.seconds)
    if('start' in op)return t(op.type==='keepRange'?'keepRange':'cutRange')+' · '+fmt(op.start)+' → '+fmt(op.end)
    return ''
  }
  return <aside className="assistant panel">
    <div className="ai-head"><div className="ai-mark"><Sparkles size={19}/></div><div><strong>PatPat AI</strong><small><i/>{t('local')}</small></div></div>
    <div className="chat"><h2>{t('help')}</h2>
      <div className="suggestions">{(['silence','vertical','generate','shorten'] as const).map((key,i)=>{
        const Symbol=[AudioLines,Maximize,Captions,Scissors][i]
        return <button key={key} disabled={disabled||busy} onClick={()=>ask(t(key),key==='generate'?{version:1,operations:[{type:'captions',language:'auto'}]}:undefined)}><Symbol size={15}/>{t(key)}<span>↗</span></button>
      })}</div>
      {last&&<div className="bubble">{last}</div>}
      {pending&&<section className="plan" aria-label={t('assess')}><strong><Sparkles size={15}/>{t('assess')}</strong>
        <ul>{pending.plan.operations.map((op,i)=><li key={i}>{label(op)}</li>)}</ul>
        <p>{fmt(duration(pending.base))} → {fmt(duration(pending.next))}<br/>{pending.base.clips.length} → {pending.next.clips.length} {t('clips')}</p>
        <div><button className="primary" disabled={busy} onClick={apply}><Check size={15}/>{t('apply')}</button>
          <button className="icon" title={t('discard')} aria-label={t('discard')} onClick={discard}><X size={16}/></button></div>
      </section>}
    </div>
    <form className="composer" onSubmit={e=>{e.preventDefault();ask(request)}}>
      <input value={request} disabled={busy} onChange={e=>setRequest(e.target.value)} maxLength={400} placeholder={t('placeholder')} aria-label={t('placeholder')}/>
      <button className="primary" type="submit" aria-label={t('assess')} title={t('assess')} disabled={!request.trim()||disabled||busy}><ArrowUp size={19}/></button>
    </form>
  </aside>
}
