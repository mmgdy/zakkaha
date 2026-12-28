import {captureClip} from './localRecitation'
import React,{useState,useEffect,useRef} from 'react'
import {SURAHS} from '../lib/surahs'
import {makeMatcher,prayerDay} from '../lib/companion.mjs'

let dataPromise
export function index(){
  if(!dataPromise){
    const response=window.zkDevice?window.zkDevice.api('/api/reader-index'):fetch('/api/reader-index')
    dataPromise=response.then(r=>r.json()).then(rows=>{
      if(rows?.length!==6236)throw Error()
      return {rows,match:makeMatcher(rows)}
    }).catch(e=>{dataPromise=null;throw e})
  }
  return dataPromise
}
function load(){
  try{return JSON.parse(localStorage.getItem('zk:taraweeh'))||{days:[]}}catch{return {days:[]}}
}
function dateKey(offset=0){
  const date=new Date()
  date.setDate(date.getDate()+offset)
  return prayerDay(date)
}
export default function Taraweeh({rtl,resume}){
  const [record,setRecord]=useState(load)
  const [expanded,expand]=useState(false)
  const [candidate,setCandidate]=useState(null)
  const [problem,setProblem]=useState('')
  const [query,setQuery]=useState('')
  const [listening,listen]=useState(false)
  const [selection,select]=useState([record.imam?.[0]||1,record.imam?.[1]||1])
  const [today,refresh]=useState(()=>dateKey())
  const [live,setLive]=useState(null)
  const session=useRef(null)
  const worker=useRef(null)
  const [mode,setMode]=useState('auto')
  const [progress,setProgress]=useState('')
  function release(){
    clearTimeout(worker.current?.timeout)
    worker.current?.terminate()
    worker.current=null
    setProgress('')
    setMode('auto')
  }
  function prepare(){
    stop();setProblem('');setMode('loading')
    try{
      const w=worker.current=new Worker('/recitation-worker.js',{type:'module'})
      const fail=()=>{if(worker.current===w){release();setProblem('download')}}
      w.timeout=setTimeout(fail,240000)
      w.onerror=fail
      w.onmessage=({data})=>{
        if(worker.current!==w)return
        if(data.failed)return fail()
        if(data.ready){clearTimeout(w.timeout);setMode('ready');setProgress('');return}
        if(data.total)setProgress(data.mb+' / '+data.total+' MB')
      }
      w.postMessage('prepare')
    }catch{release();setProblem('download')}
  }
  function recordClip(){
    stop();setProblem('');setCandidate(null);setQuery('')
    const w=worker.current
    if(!w)return
    const id=++sequence.current
    const current=session.current={}
    listen(true);setMode('recording')
    const failed=code=>{
      if(session.current!==current)return
      stop();setProblem(code)
    }
    current.clip=captureClip(samples=>{
      if(session.current!==current)return
      setMode('processing')
      current.timer=setTimeout(()=>failed('processing'),90000)
      w.onerror=()=>failed('processing')
      w.onmessage=async({data})=>{
        if(session.current!==current||id!==sequence.current)return
        if(data.failed)return failed('processing')
        const text=data.text||''
        try{
          const {match,rows}=await index()
          if(session.current!==current||id!==sequence.current)return
          clearTimeout(current.timer)
          session.current=null;listen(false);setMode('ready')
          const i=match(text)
          const suggestion=i===null?match.suggest(text):null
          setQuery(i===null?text:'')
          show(rows,i??suggestion,suggestion!==null)
        }catch{failed('data')}
      }
      w.postMessage(samples,[samples.buffer])
    },failed)
  }
  const sequence=useRef(0)
  const tr=(a,b)=>rtl?a:b
  const done=record.days.includes(today)
  const days=Array.from({length:7},(_,i)=>dateKey(i-6))
  const label=row=>rtl?'سورة '+SURAHS[row[0]-1].ar+' · الآية '+row[1]:SURAHS[row[0]-1].en+' · '+row[1]
  function persist(next){
    try{localStorage.setItem('zk:taraweeh',JSON.stringify(next));setRecord(next)}
    catch{setProblem('storage')}
  }
  function stop(){
    const current=session.current
    session.current=null
    if(current?.native)window.zkDevice.send('listenStop')
    current?.engine?.abort()
    if(current?.clip){
      current.clip.cancel()
      if(current.timer)release()
      else setMode('ready')
    }
    clearTimeout(current?.timer)
    listen(false)
  }
  useEffect(()=>{
    function visible(){
      if(document.hidden)stop()
      refresh(dateKey())
    }
    document.addEventListener('visibilitychange',visible)
    const clock=setInterval(()=>refresh(dateKey()),60000)
    return ()=>{
      stop();release();sequence.current++
      clearInterval(clock)
      document.removeEventListener('visibilitychange',visible)
      delete window.zkSpeech
      delete window.zkSpeechEnd
    }
  },[])
  const errors={
    mic:tr('الميكروفون غير متاح هنا. افتح الموقع في متصفح الهاتف وتأكد من الإذن.','Open the site in your phone browser and check microphone access.'),
    download:tr('تعذّر تجهيز التعرّف على الجهاز. تحقق من الاتصال أو جرّب متصفحًا أحدث.','Could not load recognition. Check the connection or try a newer browser.'),
    processing:tr('تعذّرت معالجة المقطع على الجهاز. جرّب مقطعًا أقصر.','Processing failed. Try a shorter clip.'),
    silent:tr('لم نسمع صوتًا واضحًا. تحقق من الميكروفون.','No clear audio. Check the microphone.'),
    short:tr('المقطع قصير. جرّب خمس كلمات على الأقل.','Too short. Try five or more words.'),
    unavailable:tr('التعرّف المحلي على العربية غير متاح هنا. اكتب آخر كلمات سمعتها أو اختر الآية.','Offline Arabic recognition is unavailable. Enter words or select a verse.'),
    denied:tr('لم يُسمح بالميكروفون. يمكنك المتابعة بالكتابة.','Microphone access denied. You can type instead.'),
    nomatch:tr('الموضع غير مؤكد. جرّب كلمات أكثر تميّزًا أو اختر الآية يدويًا.','No unique match. Try a more distinctive passage or select the verse.'),
    data:tr('تعذّر تحميل فهرس القرآن. حاول مرة أخرى.','Could not load the Quran index. Try again.'),
    storage:tr('تعذّر حفظ التغييرات على الجهاز.','Could not save changes locally.')
  }
  function show(rows,i,suggested=false){
    if(i===null||i<0){setCandidate(null);setProblem('nomatch');return}
    setProblem('')
    setCandidate({suggested,row:rows[i],next:rows[i+1]||null})
  }
  async function lookup(manual){
    stop()
    const id=++sequence.current
    setProblem('');setCandidate(null)
    try{
      const {rows,match}=await index()
      if(id===sequence.current)show(rows,manual?rows.findIndex(r=>r[0]===selection[0]&&r[1]===selection[1]):match(query))
    }catch{setProblem('data')}
  }
  async function start(){
    stop();sequence.current++
    setCandidate(null);setLive(null);setProblem('')
    const current={native:!!window.zkDevice}
    session.current=current
    listen(true)
    function end(code){
      if(session.current!==current)return
      clearTimeout(current.timer)
      session.current=null;listen(false)
      if(!current.native&&code==='unavailable'){
        if(!navigator.mediaDevices?.getUserMedia||!window.Worker)return setProblem('mic')
        setMode('offer');return
      }
      if(!current.hit)setProblem(!code||code==='done'?'nomatch':code)
    }
    try{
      const SR=window.SpeechRecognition||window.webkitSpeechRecognition
      let lang
      if(!current.native){
        if(!SR?.available||!('processLocally' in SR.prototype))return end('unavailable')
        for(const locale of ['ar-SA','ar-EG','ar']){
          const state=await SR.available({langs:[locale],processLocally:true}).catch(()=>null)
          if(session.current!==current)return
          if(state==='available'){lang=locale;break}
        }
        if(!lang)return end('unavailable')
      }
      const {rows,match}=await index().catch(()=>({}))
      if(session.current!==current)return
      if(!rows)return end('data')
      const receive=text=>{
        if(session.current!==current)return
        const i=match(text)
        current.hit=i!==null
        if(i===null){setCandidate(null);setLive(null);return}
        setLive(text.split(/\s+/).slice(-4).join(' '))
        show(rows,i)
      }
      current.timer=setTimeout(()=>{if(session.current===current)stop()},60000)
      if(current.native){
        window.zkSpeech=receive
        window.zkSpeechEnd=end
        window.zkDevice.send('listen')
        return
      }
      const engine=current.engine=new SR()
      engine.lang=lang;engine.processLocally=true;engine.interimResults=true
      engine.onresult=e=>receive(Array.from(e.results,r=>r[0].transcript).join(' '))
      engine.onerror=e=>end(e.error==='not-allowed'?'denied':e.error==='no-speech'?'nomatch':'unavailable')
      engine.onend=()=>end('done')
      engine.start()
    }catch{end('unavailable')}
  }
  function remember(open){
    stop()
    const {row,next}=candidate
    persist({...record,imam:row,next})
    if(open)resume(row[0],row[1])
  }
  function toggle(){
    if(expanded){stop();release();sequence.current++;setLive(null);setCandidate(null);setQuery('');setProblem('')}
    expand(!expanded)
  }
  return <section className="taraweeh">
    <div className="tara-head">
      <div>
        <small>{tr('من الآن إلى رمضان','From today to Ramadan')}</small>
        <h2>{tr('رفيق التراويح','Taraweeh companion')}</h2>
      </div>
      <svg className="fanous" viewBox="0 0 110 110" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M54 0v24m-4 5a4 4 0 1 1 8 0v3h-8zM54 32Q49 40 35 46h38Q59 40 54 32ZM35 46l5 8h28l5-8M40 54l-3 26h34l-3-26M36 80l-3 5h42l-3-5M37 85q9 9 17 9t17-9M54 94v10"/>
        <path d="M46 80V61l8-7 8 7v19z" fill="currentColor" opacity=".35"/>
        <path d="M54 63l4 8-4 6-4-6zM14 34l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM91 51l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="currentColor"/>
        <path d="M94 8a13 13 0 1 0 9 19A12 12 0 0 1 94 8Z" fill="currentColor"/>
      </svg>
    </div>
    <p>{tr('ابدأ بآية بعد العشاء. في التراويح احفظ موضع الإمام وارجع له في أي وقت.','Start with one verse after Isha. During Taraweeh, save the imam’s place to return to it.')}</p>
    <div className="tara-week">
      <div aria-hidden="true">{days.map(d=><i key={d} className={record.days.includes(d)?'filled':''}/>)}</div>
      <small>{tr('آخر ٧ أيام','Last 7 days')} · {days.filter(d=>record.days.includes(d)).length}/7</small>
    </div>
    {record.imam&&<div className="imam-place">
      <small>{tr('آخر موضع للإمام','Imam’s last verse')} · {label(record.imam)}</small>
      <div className="tara-actions">
        <button onClick={()=>resume(record.imam[0],record.imam[1])}>{tr('اقرأ من هنا','Read from here')}</button>
        {record.next&&<button onClick={()=>resume(record.next[0],record.next[1])}>{tr('أكمل من الآية التالية','Continue with the next verse')}</button>}
      </div>
    </div>}
    <div className="tara-actions">
      <button aria-expanded={expanded} onClick={toggle}>{expanded?tr('إغلاق','Close'):tr('تابع مع الإمام','Follow the imam')}</button>
      <button aria-pressed={done} onClick={()=>persist({...record,days:done?record.days.filter(d=>d!==today):[...record.days.slice(-365),today]})}>{done?tr('✓ أتممت وِرد الليلة','✓ Tonight’s reading done'):tr('أتممت وِرد الليلة','Mark tonight’s reading done')}</button>
    </div>
    {expanded&&<div className="tara-panel">
      <p>{tr('استمع لمقطع قصير بإذن من حولك. التعرّف تجريبي على جهازك فقط، ولا نحفظ الصوت. راجع الآية قبل تثبيتها.','Use a short clip with permission. Recognition is experimental, on-device only. No audio is saved. Check the verse before saving.')}</p>
      {mode==='auto'&&<button className="mic" aria-pressed={listening} onClick={listening?stop:start}>{listening?tr('■ إيقاف الاستماع','■ Stop listening'):tr('استمع للتلاوة','Listen to recitation')}</button>}
      {mode==='offer'&&<>
        <p>{tr('لتشغيل الاستماع هنا، نزّل أداة التعرّف على جهازك (حوالي ٦٥ ميجابايت أول مرة). بعدها اضغط لبدء مقطع مدته ١٥ ثانية. الصوت لا يغادر جهازك.','Download the recognition tool (about 65 MB initially), then tap to capture up to 15 seconds. Audio stays on this device.')}</p>
        <button className="mic" onClick={prepare}>{tr('تجهيز الاستماع على جهازي','Prepare on-device listening')}</button>
      </>}
      {mode==='loading'&&<><p role="status">{tr('جارٍ تجهيز الاستماع…','Preparing recognition…')} <bdi>{progress}</bdi></p><button onClick={release}>{tr('إلغاء','Cancel')}</button></>}
      {mode==='ready'&&<button className="mic" onClick={recordClip}>{tr('استمع الآن · ١٥ ثانية','Listen now · 15 seconds')}</button>}
      {mode==='recording'&&<button className="mic" onClick={()=>session.current?.clip?.finish()}>{tr('إنهاء الاستماع وتحديد الآية','Finish and find verse')}</button>}
      {mode==='processing'&&<p role="status">{tr('جارٍ تحديد الآية على جهازك…','Finding the verse on this device…')}</p>}
      {['processing','recording'].includes(mode)&&<button onClick={stop}>{tr('إلغاء','Cancel')}</button>}
      {!listening&&<form onSubmit={e=>{e.preventDefault();lookup(false)}}>
        <input dir="rtl" autoComplete="off" maxLength={300} aria-label={tr('كلمات من التلاوة','Arabic recitation words')} placeholder={tr('اكتب خمس كلمات متتالية أو أكثر','Enter at least five Arabic words')} value={query} onChange={e=>{setQuery(e.target.value);setCandidate(null);setProblem('')}}/>
        <button disabled={!query.trim()}>{tr('بحث','Find')}</button>
      </form>}
      {mode==='ready'&&query&&<small>{tr('تفريغ آلي قد يخطئ. صحّح الكلمات ثم اضغط بحث.','Automatic transcript. Correct any errors and search again.')}</small>}
      <div role="status">{problem?errors[problem]:listening&&!live?tr('في انتظار عبارة مميّزة…','Listening for a distinctive phrase…'):null}</div>
      {candidate&&<div className="verse-match">
        {candidate.suggested&&<p role="status">{tr('اقتراح تقريبي من المقطع. راجع الآية قبل حفظ الموضع.','Possible match. Verify the verse before saving.')}</p>}
        <strong>{label(candidate.row)} · {tr('ص','p.')} {candidate.row[2]}</strong>
        <blockquote dir="rtl" lang="ar">{candidate.row[5]}</blockquote>
        {candidate.next&&<small>{tr('التالية','Next')} · {label(candidate.next)}</small>}
        <div className="tara-actions">
          <button onClick={()=>remember(true)}>{tr('ثبّت وافتح المصحف','Save and read')}</button>
          <button onClick={()=>remember(false)}>{record.imam?.[0]===candidate.row[0]&&record.imam?.[1]===candidate.row[1]?tr('✓ محفوظ','✓ Saved'):tr('احفظ موضع الإمام','Save imam’s place')}</button>
        </div>
      </div>}
      {!listening&&<details>
        <summary>{tr('اختيار السورة والآية يدويًا','Select surah and verse manually')}</summary>
        <form onSubmit={e=>{e.preventDefault();lookup(true)}}>
          <select aria-label={tr('السورة','Surah')} value={selection[0]} onChange={e=>{select([+e.target.value,1]);setCandidate(null)}}>{SURAHS.map(s=><option key={s.n} value={s.n}>{rtl?s.ar:s.en}</option>)}</select>
          <select aria-label={tr('الآية','Verse')} value={selection[1]} onChange={e=>{select([selection[0],+e.target.value]);setCandidate(null)}}>{Array.from({length:SURAHS[selection[0]-1].ayahs},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select>
          <button>{tr('عرض','Show')}</button>
        </form>
      </details>}
    </div>}
  </section>
}
