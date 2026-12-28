import {RECITERS} from '../lib/reciters'
import {useVerseAudio} from './useVerseAudio'
import {createPortal} from 'react-dom'
import React,{useEffect,useRef,useState} from 'react'
import {SURAHS} from '../lib/surahs'
import {index} from './Taraweeh'

function saved(){
  try{return JSON.parse(localStorage.getItem('zk:quiet'))||{}}catch{return {}}
}
export default function QuietReader({rtl,selected,onSelect}){
  const [prefs,set]=useState(saved)
  const {page=1,size=28,night=false,mark}=prefs
  const [choice,choose]=useState(()=>{
    try{const k=JSON.parse(localStorage.getItem('zk:reciter'));if(Object.hasOwn(RECITERS,k))return k}catch{}
    return 'dosari'
  })
  const [visible,show]=useState(false)
  const reciter=selected||choice
  const verse=useVerseAudio(reciter,visible)
  const [rows,load]=useState(null)
  const [error,fail]=useState(false)
  const [storage,warn]=useState(false)
  const dialog=useRef(),body=useRef(),touch=useRef()
  const tr=(a,b)=>rtl?a:b
  const list=rows?.filter(r=>r[2]===page)
  const title=n=>rtl?SURAHS[n-1].ar:SURAHS[n-1].en
  function update(patch){
    const next={...prefs,...patch}
    set(next)
    try{localStorage.setItem('zk:quiet',JSON.stringify(next));warn(false)}catch{warn(true)}
  }
  function go(p,surah,following=false){
    if(!Number.isInteger(p)||p<1||p>604)return
    if(!following)verse.stop()
    update({page:p})
    body.current.scrollTop=0
    if(surah)requestAnimationFrame(()=>body.current?.querySelector('[data-surah="'+surah+'"]')?.scrollIntoView({block:'start'}))
  }
  useEffect(()=>{
    if(!visible||!verse.active||!rows)return
    const [s,v]=verse.active.split(':').map(Number)
    const target=rows.find(row=>row[0]===s&&row[1]===v)
    if(target&&target[2]!==page){go(target[2],null,true);return}
    body.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'})
  },[verse.active,page,visible,rows])
  async function open(){
    show(true)
    fail(false)
    try{load((await index()).rows);update({page})}catch{fail(true)}
  }
  useEffect(()=>{
    if(!visible)return
    const el=dialog.current
    if(el.showModal)el.showModal()
    else el.setAttribute('open','')
    el.querySelector('button')?.focus()
    document.documentElement.classList.add('reading-now')
    return ()=>document.documentElement.classList.remove('reading-now')
  },[visible])
  return <>
    <button className="quiet-open" onClick={open}>
      <b>{tr('المصحف · قراءة هادئة','Mushaf · Quiet reading')}</b>
      <span>{prefs.page?tr('تابع من صفحة ','Resume p. '):tr('ابدأ من صفحة ','Start p. ')}{page} ‹</span>
    </button>
    {visible&&createPortal(<dialog role="dialog" aria-modal="true" onClose={()=>show(false)} className={'quiet'+(night?' night':'')} ref={dialog} dir={rtl?'rtl':'ltr'} aria-label={tr('قراءة هادئة','Quiet reading')}
      onKeyDown={e=>{if(e.key==='Escape')show(false)
        if(e.target.tagName==='SELECT')return
        if(e.key==='ArrowLeft')go(page+1)
        if(e.key==='ArrowRight')go(page-1)}}>
      <header>
        <button onClick={()=>show(false)}>{tr('خروج','Exit')}</button>
        <button disabled={size<=20} onClick={()=>update({size:size-2})}>A−</button>
        <button disabled={size>=42} onClick={()=>update({size:size+2})}>A+</button>
        <button onClick={()=>update({night:!night})}>{night?tr('ورقي','Paper'):tr('ليلي','Night')}</button>
        <button aria-pressed={mark===page} onClick={()=>update({mark:mark===page?null:page})}>{mark===page?tr('✓ معلّمة','✓ Marked'):tr('علّم','Mark')}</button>
      </header>
      <div className="quiet-meta">
        {list?.length>0&&<select aria-label={tr('السورة','Surah')} value="" onChange={e=>go(rows.find(r=>r[0]===+e.target.value)[2],+e.target.value)}>
          <option disabled value="">{title(list[0][0])}</option>
          {SURAHS.map(s=><option key={s.n} value={s.n}>{title(s.n)}</option>)}
        </select>}
        {list?.length>0&&<span>{tr('جزء ','Juz ')}{list[0][3]}</span>}
        {mark&&<button onClick={()=>go(mark)}>{tr('علامتي ','Bookmark ')}{mark}</button>}
      </div>
      <div className="quiet-meta">
        <select aria-label={tr('القارئ','Reciter')} value={reciter} onChange={e=>{
          const key=e.target.value
          verse.stop();choose(key);onSelect?.(key)
          try{localStorage.setItem('zk:reciter',JSON.stringify(key))}catch{}
        }}>
          {Object.entries(RECITERS).map(([k,r])=><option key={k} value={k}>{rtl?r.label:r.labelEn}</option>)}
        </select>
        <select aria-label={tr('تشغيل الآيات','Playback mode')} value={Number(verse.continuous)} onChange={e=>verse.changeMode(e.target.value==='1')}>
          <option value="1">{tr('لنهاية السورة','To surah end')}</option>
          <option value="0">{tr('آية واحدة','One verse')}</option>
        </select>
      </div>
      <div className="quiet-meta" style={{justifyContent:'center'}}>
        {verse.active?<button onClick={verse.stop}>{tr('■ إيقاف التلاوة','■ Stop playback')}</button>:<small role="status">{verse.error?tr('تعذّر التشغيل، أعد المحاولة','Playback failed. Retry.'):tr('اضغط على آية لبدء التلاوة','Tap a verse to start')}</small>}
      </div>
      <article dir="rtl" lang="ar" ref={body} style={{fontSize:size}}
        onTouchStart={e=>{touch.current=e.touches.length===1?e.touches[0]:null}}
        onTouchEnd={e=>{const a=touch.current,b=e.changedTouches[0];touch.current=null
          if(!a||!b)return
          const dx=b.clientX-a.clientX
          if(Math.abs(dx)>70&&Math.abs(dx)>2*Math.abs(b.clientY-a.clientY))go(page+(dx>0?1:-1))}}>
        {error?tr('تعذّر تحميل المصحف. أغلق وحاول من جديد.','Unable to load. Close and retry.'):!list?'…':list.map(([n,v,,,,text])=><React.Fragment key={n+'-'+v}>
          {v===1&&<><h3 data-surah={n}>سورة {SURAHS[n-1].ar}</h3>{n!==1&&n!==9&&!text.startsWith('بِسْمِ ٱللَّهِ')&&<div>{rows[0][5]}</div>}</>}
          <span role="button" tabIndex={0} aria-pressed={verse.active===n+':'+v}
            onClick={()=>verse.play(n,v)}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();verse.play(n,v)}}}>{text}</span> <small>﴿{v.toLocaleString('ar-EG')}﴾</small>{' '}
        </React.Fragment>)}
      </article>
      <footer>
        <button disabled={page===1} onClick={()=>go(page-1)}>{tr('السابقة','Previous')}</button>
        <select aria-label={tr('الصفحة','Page')} value={page} onChange={e=>go(+e.target.value)}>
          {rows&&Array.from({length:604},(_,i)=><option value={i+1} key={i}>{tr('ص ','p. ')}{i+1} / 604</option>)}
        </select>
        <button disabled={page===604} onClick={()=>go(page+1)}>{tr('التالية','Next')}</button>
      </footer>
      {storage&&<small role="alert">{tr('تعذّر حفظ الصفحة','Page could not be saved')}</small>}
    </dialog>,document.body)}
  </>
}
