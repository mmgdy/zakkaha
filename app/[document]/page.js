import {notFound} from 'next/navigation'
import {infoPages,infoKeys} from '../../lib/siteInfo.mjs'
import InfoPage from '../InfoPage'
export const dynamicParams=false
export function generateStaticParams(){return infoKeys.map(document=>({document}))}
export function generateMetadata({params}){
  const info=infoPages[params.document]
  if(!info)return {}
  return {title:info.ar.title+' | '+info.en.title+' — Zakkaha',description:info.ar.intro+' '+info.en.intro}
}
export default function PublicDocument({params}){
  if(!infoKeys.includes(params.document))notFound()
  return <InfoPage id={params.document}/>
}
