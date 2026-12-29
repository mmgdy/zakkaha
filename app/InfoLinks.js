import React from 'react'
import {infoKeys,infoPages,SITE_ORIGIN} from '../lib/siteInfo.mjs'
export default function InfoLinks({lang,native=false}){
  return <nav className="info-links" aria-label={lang==='ar'?'معلومات زكّاها':'Zakkaha information'}>
    {infoKeys.map(id=><a key={id} href={(native?SITE_ORIGIN:'')+'/'+id} lang={lang}>{infoPages[id][lang].title}</a>)}
  </nav>
}
