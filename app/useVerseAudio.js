import {useEffect,useRef,useState} from 'react'
import {RECITERS,surahStream} from '../lib/reciters'
import {SURAHS} from '../lib/surahs'

const base=()=>window.zkDevice?'https://zakkaha.baytzaki.com':''
export function backupStream(key,n){
  return base()+'/api/audio/'+n+'?reciter='+key
}
export function useVerseAudio(reciter,scope){
  const player=useRef(null)
  const [active,setActive]=useState(null)
  const [error,setError]=useState(null)
  const [continuous,setContinuous]=useState(()=>{
    try{return localStorage.getItem('zk:verse-mode')!=='single'}catch{return true}
  })
  function changeMode(enabled){
    stop()
    setContinuous(enabled)
    try{localStorage.setItem('zk:verse-mode',enabled?'continuous':'single')}catch{}
  }
  function stop(){
    const a=player.current
    player.current=null
    if(a){
      clearTimeout(a.timer)
      a.ontimeupdate=a.onended=a.onerror=a.onplaying=null
      a.pause()
      a.removeAttribute('src')
      a.load()
    }
    setActive(null);setError(null)
  }
  useEffect(()=>()=>stop(),[scope,reciter])
  function play(s,n,repeats=1){
    let id=s+':'+n
    stop()
    if(active===id)return
    setActive(id)
    const folder=RECITERS[reciter].folder
    const last=continuous?SURAHS[s-1].ayahs:n
    let start=0,end=Infinity,timings,remaining=repeats,sources
    const a=new Audio()
    player.current=a
    let attempt=0
    function loadVerse(){
      const filename=[s,n].map(v=>String(v).padStart(3,'0')).join('')
      sources=folder?[base()+'/api/ayah-audio?s='+s+'&a='+n+'&reciter='+reciter,
        ...(!window.zkDevice?['https://everyayah.com/data/'+folder+'/'+filename+'.mp3']:[])]
        :[surahStream(reciter,s),backupStream(reciter,s)]
      next()
    }
    function fail(){
      if(player.current!==a)return
      stop();setError(id)
    }
    function next(){
      if(player.current!==a)return
      clearTimeout(a.timer)
      if(!sources.length)return fail()
      const current=++attempt
      function retry(e){
        if(player.current!==a||current!==attempt)return
        if(e?.name==='NotAllowedError')return fail()
        next()
      }
      a.onerror=retry
      a.onplaying=()=>clearTimeout(a.timer)
      a.timer=setTimeout(retry,12000)
      a.src=sources.shift()+(start?'#t='+start:'')
      if(start)a.currentTime=start
      a.play().catch(retry)
    }
    function finish(){
      if(player.current!==a)return
      if(--remaining>0){
        a.currentTime=start
        a.play().catch(fail)
        return
      }
      if(n>=last)return stop()
      id=s+':'+(++n)
      remaining=repeats
      setActive(id)
      if(folder)return loadVerse()
      // A timed recording is already playing the rest of this surah.
      if(!timings[n])return fail()
      ;[start,end]=timings[n]
      if(a.ended)return fail()
    }
    a.onended=finish
    a.ontimeupdate=()=>{if(!a.ended&&a.currentTime>=end-0.05)finish()}
    if(folder)return loadVerse()
    const path='/api/verse-times?s='+s+'&reciter='+reciter
    const data=window.zkDevice?window.zkDevice.api(path):fetch(path)
    data.then(r=>r.json()).then(times=>{
      if(player.current!==a)return
      if(!times[n])return fail()
      timings=times
      ;[start,end]=times[n]
      loadVerse()
    }).catch(fail)
  }
  return {active,error,play,stop,continuous,changeMode}
}
