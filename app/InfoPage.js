'use client'
import React,{useEffect,useState} from 'react'
import {infoPages,CONTACT_EMAIL} from '../lib/siteInfo.mjs'
import InfoLinks from './InfoLinks'
export default function InfoPage({id}){
  const [lang,change]=useState('ar')
  const [light,setLight]=useState(false)
  useEffect(()=>{
    try{change(JSON.parse(localStorage.getItem('zk:lang'))==='en'?'en':'ar');setLight(JSON.parse(localStorage.getItem('zk:light'))===true)}catch{}
  },[])
  useEffect(()=>{document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.documentElement.dataset.theme=light?'day':'night'},[lang,light])
  const rtl=lang==='ar',content=infoPages[id][lang]
  const localLang=()=>{const next=rtl?'en':'ar';change(next);try{localStorage.setItem('zk:lang',JSON.stringify(next))}catch{}}
  const theme=()=>{setLight(!light);try{localStorage.setItem('zk:light',JSON.stringify(!light))}catch{}}
  return <main className="public-info" lang={lang} dir={rtl?'rtl':'ltr'}>
    <div className="public-info-header">
      <a href="/" className="public-home">{rtl?'العودة إلى زكّاها':'Back to Zakkaha'}</a>
      <button onClick={localLang}>{rtl?'English':'العربية'}</button>
      <button onClick={theme} aria-label={rtl?'تغيير المظهر':'Switch theme'}>{light?'☾':'☼'}</button>
    </div>
    <article className="info-document">
      <h1>{content.title}</h1><p className="info-intro">{content.intro}</p>
      {content.sections.map(([title,body])=><section key={title}><h2>{title}</h2><p>{body}</p></section>)}
      {['contact','privacy','about','terms'].includes(id)&&<a className="info-action" href={'mailto:'+CONTACT_EMAIL}>{CONTACT_EMAIL}</a>}
      {id==='contact'&&<a className="info-action" href="https://github.com/mmgdy/zakkaha/issues" target="_blank" rel="noopener noreferrer">{rtl?'الإبلاغ عن مشكلة تقنية — رابط خارجي ↗':'Report a technical issue — external link ↗'}</a>}
      {id==='privacy'&&<a className="info-action" href="/contact">{rtl?'تواصل معنا':'Contact us'}</a>}
    </article>
    <InfoLinks lang={lang}/>
  </main>
}
