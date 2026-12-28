import {useEffect,useRef,useState} from 'react'
import {RECITERS,surahStream} from '../lib/reciters'

const base=()=>window.zkDevice?'https://zakkaha.baytzaki.com':''
export function backupStream(key,n){
  return base()+'/api/audio/'+n+'?reciter='+key
}
export function useVerseAudio(reciter,scope){
  const player=useRef(null)
  const [active,setActive]=useState(null)
  const [error,setError]=useState(null)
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
    const id=s+':'+n
    stop()
    if(active===id)return
    setActive(id)
    const folder=RECITERS[reciter].folder
    const filename=[s,n].map(v=>String(v).padStart(3,'0')).join('')
    const sources=folder?[base()+'/api/ayah-audio?s='+s+'&a='+n+'&reciter='+reciter,
      ...(!window.zkDevice?['https://everyayah.com/data/'+folder+'/'+filename+'.mp3']:[])]
      :[surahStream(reciter,s),backupStream(reciter,s)]
    let start=0,end=Infinity
    const a=new Audio()
    player.current=a
    let attempt=0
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
      if(--repeats<=0)return stop()
      a.currentTime=start
      a.play().catch(fail)
    }
    a.onended=finish
    a.ontimeupdate=()=>{if(!a.ended&&a.currentTime>=end-0.05)finish()}
    if(folder)return next()
    const path='/api/verse-times?s='+s+'&reciter='+reciter
    const data=window.zkDevice?window.zkDevice.api(path):fetch(path)
    data.then(r=>r.json()).then(times=>{
      if(!times[n])return fail()
      ;[start,end]=times[n]
      next()
    }).catch(fail)
  }
  return {active,error,play,stop}
}
