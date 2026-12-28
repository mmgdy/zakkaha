import React from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/noto-sans-arabic'
import '@fontsource/amiri-quran/400.css'
import '../app/globals.css'
import '../app/companion.css'
import Page from '../app/page'
import {plan} from './plan.mjs'
import {localData} from './reader.mjs'
import text from '../lib/uthmani.json'

const ios=!!window.webkit?.messageHandlers?.zk
function send(type,fields={}){
  const data={type,...fields}
  if(ios)window.webkit.messageHandlers.zk.postMessage(data)
  else if(window.Zakkaha)window.Zakkaha.send(JSON.stringify(data))
  else throw new Error('Native bridge unavailable')
}

// Keep remote data separate from the local document and its native capabilities.
const requests=new Map()
let sequence=0
window.nativeResult=(id,code,body)=>requests.get(id)?.(code,body)
async function api(path,options={}){
  const local=localData(text,path)
  if(local)return new Response(JSON.stringify(local))
  return new Promise((resolve,reject)=>{
    const id=++sequence
    const timer=setTimeout(()=>window.nativeResult(id,504,'{}'),45000)
    requests.set(id,(code,body)=>{
      clearTimeout(timer)
      requests.delete(id)
      if(code===0)reject(new Error('Network unavailable'))
      else if(body.startsWith('wav:')){
        const wav=Uint8Array.from(atob(body.slice(4)),c=>c.charCodeAt(0))
        resolve(new Response(wav,{headers:{'Content-Type':'audio/wav'}}))
      }
      else resolve(new Response(body,{status:code,headers:{'Content-Type':'application/json'}}))
    })
    send('api',{id,path,body:options.body||''})
  })
}
function openLink(url){
  if(/^https:\/\//i.test(url))send('link',{url})
}
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href]')
  if(!link)return
  event.preventDefault()
  openLink(link.href)
})
window.open=openLink

// Import the former standalone prayer preferences once on an in-place update.
try{
  const old=JSON.parse(localStorage.getItem('cfg'))
  if(old&&!localStorage.getItem('zk:prayer-settings')){
    localStorage.setItem('zk:prayer-settings',JSON.stringify({...old,alerts:old.flags||{},nativeEnabled:true}))
  }
}catch{}
window.zkDevice={
  ios,api,send,
  schedule(settings){
    const events=plan({...settings,flags:settings.alerts},Date.now(),ios?60:4100)
    send('schedule',{events})
  }
}
createRoot(document.getElementById('root')).render(<Page/>)
