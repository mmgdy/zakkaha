import {notFound} from 'next/navigation'
import {infoPages,infoKeys} from '../../lib/siteInfo.mjs'
import {sections,pageMetadata,sectionForPath} from '../../lib/sections.mjs'
import InfoPage from '../InfoPage'
import Page from '../page'
const appPaths=Object.values(sections).filter(s=>s.path!=='/').map(s=>s.path.slice(1))
export const dynamicParams=false
export function generateStaticParams(){return [...infoKeys,...appPaths].map(document=>({document}))}
export function generateMetadata({params}){
  const id=params.document
  const info=infoPages[id]
  if(info)return pageMetadata({title:info.ar.title+' | '+info.en.title+' — Zakkaha',description:info.ar.intro+' '+info.en.intro,path:'/'+id})
  const s=sections[sectionForPath('/'+id)]
  if(!appPaths.includes(id))return {}
  return pageMetadata({title:s.ar+' | '+s.en+' — Zakkaha',description:s.description,path:s.path,index:s.index})
}
export default function PublicDocument({params}){
  if(infoKeys.includes(params.document))return <InfoPage id={params.document}/>
  if(appPaths.includes(params.document))return <Page initialTab={sectionForPath('/'+params.document)}/>
  notFound()
}
