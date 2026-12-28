import React,{useState,useRef,useEffect} from 'react'
import {RECITERS} from '../lib/reciters'

export default function RecordingMatch({candidate,rtl}){
  const tr=(a,b)=>rtl?a:b
  const [status,set]=useState('')
  const [done,count]=useState(0)
  const task=useRef(null)
  const keys=Object.keys(RECITERS)
  function stop(){
    const active=task.current
    if(!active)return
    task.current=null
    active.controller.abort()
    active.worker?.terminate()
    clearTimeout(active.timer)
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden&&task.current){stop();set('')}}
    document.addEventListener('visibilitychange',hide)
    return ()=>{stop();document.removeEventListener('visibilitychange',hide)}
  },[])
  function identify(){
    stop();set('working');count(0)
    const active=task.current={controller:new AbortController()}
    const fail=()=>{if(task.current===active){stop();set('error')}}
    active.timer=setTimeout(fail,90000)
    try{
      const [s,a]=candidate.row
      const scores=[]
      const worker=active.worker=new Worker('/compare-recording.js',{type:'module'})
      const decoder=new OfflineAudioContext(1,1,16000)
      worker.onerror=fail
      worker.postMessage({clip:candidate.clip})
      let completed=0,index=0
      function finish(){
        if(task.current!==active)return
        count(++completed)
        if(completed<keys.length){next();return}
        stop()
        scores.sort((x,y)=>y.score-x.score)
        if(scores.length<10)return set('error')
        set(scores[0].score>=0.34&&scores[0].score-scores[1].score>=0.10?scores[0].key:'unknown')
      }
      worker.onmessage=({data})=>{scores.push(data);finish()}
      async function next(){
        if(index>=keys.length)return
        const key=keys[index++]
        try{
          const res=await fetch('/api/recitation-reference?s='+s+'&a='+a+'&reciter='+key,{signal:active.controller.signal})
          if(!res.ok)throw Error()
          const buffer=await decoder.decodeAudioData(await res.arrayBuffer())
          if(task.current!==active)return
          const audio=buffer.getChannelData(0).slice()
          worker.postMessage({key,audio},[audio.buffer])
        }catch{finish()}
      }
      next();next();next()
    }catch{fail()}
  }
  const voice=RECITERS[status]
  if(voice)return <p role="status">{tr('التسجيل المطابق · ','Recording match · ')}<strong>{rtl?voice.label:voice.labelEn}</strong></p>
  if(status==='working')return <p role="status">{tr('مقارنة التسجيلات','Comparing recordings')} {done}/{keys.length} <button onClick={()=>{stop();set('')}}>{tr('إلغاء','Cancel')}</button></p>
  return <div>
    {status==='unknown'?<p role="status">{tr('لم نجد تسجيلًا مطابقًا بدرجة كافية.','No reliable recording match.')}</p>:<>
      <p>{status==='error'?tr('تعذّر تحميل عدد كافٍ من التسجيلات.','Not enough recordings could be loaded.'):tr('لو بتسمع تسجيل، قارنه على جهازك بتلاوات زكّاها. قد يستهلك حتى ١١ ميجابايت. لا يحدّد هوية إمام المسجد.','Match a recording locally against Zakkaha recitations. Uses up to 11 MB. Does not identify a live imam.')}</p>
      <button onClick={identify}>{tr('معرفة قارئ التسجيل','Find the recording’s reciter')}</button>
    </>}
  </div>
}
