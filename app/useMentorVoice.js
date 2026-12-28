import React, {useEffect, useRef, useState} from 'react'
import {speechParts, rankedVoices, voicePreferences, cloudVoices, isEgyptianVoice} from '../lib/mentorText.mjs'

const defaults=voicePreferences(null,false)

export function useMentorVoice(rtl){
  const key='zk:mentor-voice:'+ (rtl?'ar':'en')
  const allowCloud=rtl&&typeof window!=='undefined'&&!window.zkDevice?.ios
  const [prefs,setPrefs]=useState(defaults)
  const [voices,setVoices]=useState([])
  const [active,setActive]=useState(null)
  const [notice,setNotice]=useState('')
  const current=useRef(null)
  const settings=useRef(defaults)
  const activeKey=useRef(null)

  function cancel(){
    const job=current.current
    current.current=null
    if(!job)return
    job.controller.abort()
    if(job.utterance)window.speechSynthesis?.cancel()
    job.audio?.pause()
    if(job.url)URL.revokeObjectURL(job.url)
  }
  function stop(){
    cancel()
    setActive(null)
    setNotice('')
  }
  useEffect(()=>{
    activeKey.current=key
    let saved
    try{saved=JSON.parse(localStorage.getItem(key))}catch{}
    settings.current=voicePreferences(saved,allowCloud)
    setPrefs(settings.current)
    stop()
    const synth=window.speechSynthesis
    const refresh=()=>setVoices(rankedVoices(synth?.getVoices()||[],rtl))
    refresh()
    synth?.addEventListener?.('voiceschanged',refresh)
    return ()=>{
      activeKey.current=null
      synth?.removeEventListener?.('voiceschanged',refresh)
      cancel()
    }
  },[key,allowCloud])
  function change(patch){
    stop()
    const next={...settings.current,...patch}
    settings.current=next
    setPrefs(next)
    try{localStorage.setItem(key,JSON.stringify(next))}catch{}
  }

  function read(message,index,automatic=false){
    const {enabled,speed,choice}=settings.current
    if(activeKey.current!==key||(automatic&&!enabled))return
    const same=current.current?.index===index
    stop()
    if(same)return
    const parts=speechParts(message.content)
    if(!parts.length)return
    const job={index,controller:new AbortController()}
    current.current=job
    setActive(index)
    const live=()=>current.current===job
    function finish(error){
      if(!live())return
      cancel()
      setActive(null)
      if(error)setNotice(error)
    }
    const errorText=rtl?'تعذّرت القراءة. جرّب زر الاستماع أو اختر صوتًا عربيًا آخر.':'Unable to play. Tap Listen or choose another voice.'
    function device(i){
      if(!live())return
      if(i===parts.length)return finish()
      try{
        const synth=window.speechSynthesis
        const available=rankedVoices(synth.getVoices(),rtl)
        const voice=available.find(v=>'device:'+v.voiceURI===choice)||available[0]
        if(!voice&&synth.getVoices().length)return finish(rtl?'أضف صوتًا عربيًا من إعدادات النطق على جهازك.':'Add an English voice in your device settings.')
        const u=new SpeechSynthesisUtterance(parts[i])
        if(voice)u.voice=voice
        u.lang=voice?.lang||(rtl?'ar-EG':'en-US')
        u.rate=speed
        u.onend=()=>{job.utterance=null;device(i+1)}
        u.onerror=()=>{job.utterance=null;finish(errorText)}
        job.utterance=u
        synth.speak(u)
      }catch{finish(errorText)}
    }
    async function playAudio(audio,src){
      audio.src=src
      audio.playbackRate=speed
      await new Promise((resolve,reject)=>{
        audio.onended=resolve
        audio.onerror=reject
        job.controller.signal.addEventListener('abort',reject,{once:true})
        audio.play().catch(reject)
      })
    }
    async function cloud(){
      const {content:text,token,expiry}=message
      const voice=choice==='masri'?'masri':choice.slice(5)
      async function post(path,data){
        const api=window.zkDevice?.api||fetch
        const response=await api(path,{
          method:'POST',headers:{'Content-Type':'application/json'},
          signal:job.controller.signal,body:JSON.stringify(data)
        })
        if(!response.ok)throw Error()
        return response
      }
      let i=0
      try{
        const audio=job.audio=new Audio()
        if(index==='sample'){
          await playAudio(audio,(window.zkDevice?'./':'/mentor-voices/')+voice+'.mp3')
          return finish()
        }
        if(!token||expiry<=Date.now()||parts.length>16)throw Error()
        for(;i<parts.length;i++){
          let response=await post('/api/mentor/voice',{text,token,expiry,part:i,voice})
          if(voice==='masri')response=await post('/api/masri',await response.json())
          if(!response.headers.get('content-type')?.startsWith('audio/'))throw Error()
          const blob=await response.blob()
          if(!live())return
          job.url=URL.createObjectURL(blob)
          await playAudio(audio,job.url)
          if(!live())return
          URL.revokeObjectURL(job.url)
          job.url=null
        }
        finish()
      }catch{
        if(!live())return
        if(index==='sample')return finish('تعذّر تشغيل عيّنة الصوت. جرّب مرة تانية.')
        setNotice('الصوت السحابي غير متاح لهذا الرد. سأستخدم صوت الجهاز.')
        device(i)
      }
    }
    if(allowCloud&&(choice==='masri'||choice.startsWith('groq:')))cloud()
    else device(0)
  }
  return {prefs,change,active,notice,read,stop,voices,allowCloud}
}

export function VoiceSettings({rtl,speech}){
  const {prefs,voices,change,read,active,notice,allowCloud}=speech
  const cloud=allowCloud&&prefs.choice.startsWith('groq:')
  const masri=allowCloud&&prefs.choice==='masri'
  const egyptian=voices.filter(isEgyptianVoice)
  const example={content:rtl?'إزيّك، عامل إيه النهارده؟ أنا رفيقك، تحب نبدأ سوا بخطوة بسيطة؟':'Welcome. Let’s take one small step together.'}
  const option=v=><option key={v.voiceURI} value={'device:'+v.voiceURI}>{v.name} ({v.lang})</option>
  const style={background:'var(--base)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:10,padding:8,font:'inherit',minWidth:0,cursor:'pointer'}
  return <div style={{flexShrink:0,background:'var(--surface)',padding:'0 14px',fontFamily:'var(--ui)',fontSize:13,color:'var(--muted)',maxHeight:'32dvh',overflowY:'auto'}}>
    <details>
      <summary style={{padding:'7px 0',color:'var(--accent)',cursor:'pointer'}}>{rtl?'صوت رفيقي':'Companion voice'}{cloud&&' · '+cloudVoices[prefs.choice]+' (Groq)'}{masri&&' · مصري رجالي'}</summary>
      <div style={{display:'flex',gap:6,paddingBottom:8,flexWrap:'wrap'}}>
        <select aria-label={rtl?'الصوت':'Voice'} style={{...style,flex:'1 1 160px',maxWidth:'100%'}} value={prefs.choice} onChange={e=>change({choice:e.target.value})}>
          {allowCloud&&<optgroup label="أصوات الويب">
            <option value="masri">مصري رجالي · زكّاها (الافتراضي)</option>
            {Object.entries(cloudVoices).map(([id,name])=><option key={id} value={id}>{name}</option>)}
          </optgroup>}
          {egyptian.length>0&&<optgroup label="أصوات مصرية على جهازك">{egyptian.map(option)}</optgroup>}
          <optgroup label={rtl?'أصوات الجهاز':'Device voices'}>
            <option value="auto">{rtl?'تلقائي':'Automatic'}{voices.length?' · '+voices[0].name:''}</option>
            {voices.filter(v=>!isEgyptianVoice(v)).map(option)}
          </optgroup>
        </select>
        {rtl&&<select aria-label="أسلوب الردود الجديدة" style={style} value={prefs.dialect} onChange={e=>change({dialect:e.target.value})}>
          <option value="egyptian">الرد بالمصري</option>
          <option value="standard">الرد بالفصحى</option>
        </select>}
        <select aria-label={rtl?'سرعة القراءة':'Reading speed'} style={style} value={prefs.speed} onChange={e=>change({speed:Number(e.target.value)})}>
          <option value="0.82">{rtl?'هادئ':'Slow'}</option>
          <option value="0.95">{rtl?'عادي':'Normal'}</option>
          <option value="1.12">{rtl?'أسرع':'Faster'}</option>
        </select>
        <button style={{...style,color:'var(--mint)'}} onClick={()=>read(example,'sample')}>{active==='sample'?(rtl?'إيقاف':'Stop'):rtl?'جرّب الصوت':'Preview'}</button>
      </div>
      {cloud&&<div style={{paddingBottom:8}}>اللكنة سعودية حتى لو الرد بالمصري. عند القراءة يُرسل نص الرد إلى Groq، ولو الخدمة مش متاحة هنستخدم صوت الجهاز.</div>}
      {masri&&<div style={{paddingBottom:8}}>صوت مصري مولّد بالذكاء الاصطناعي على خادم زكّاها. اختار «الرد بالمصري» عشان الكلام يبقى طبيعي أكتر.</div>}
    </details>
    {notice&&<div role="status" style={{paddingBottom:6}}>{notice}</div>}
  </div>
}
