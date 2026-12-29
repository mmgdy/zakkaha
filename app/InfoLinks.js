import React from 'react'
import {infoKeys,infoPages,SITE_ORIGIN} from '../lib/siteInfo.mjs'

export function ZakatLink({lang,native=false,onNavigate,className,children}){
  const label=lang==='ar'?'حاسبة الزكاة':'Zakat Calculator'
  return <a className={className} href={(native?SITE_ORIGIN:'')+'/zakat'} lang={lang} aria-label={label}
    onClick={onNavigate?e=>{
      if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.defaultPrevented)return
      e.preventDefault();onNavigate()
    }:undefined}>{children||label}</a>
}

export default function InfoLinks({lang,native=false,onZakat}){
  return <footer className="info-footer">
    <nav className="info-links" aria-label={lang==='ar'?'معلومات زكّاها':'Zakkaha information'}>
      <ZakatLink lang={lang} native={native} onNavigate={onZakat} className="footer-zakat-link"/>
      {infoKeys.map(id=><a key={id} href={(native?SITE_ORIGIN:'')+'/'+id} lang={lang}>{infoPages[id][lang].title}</a>)}
    </nav>
  </footer>
}
