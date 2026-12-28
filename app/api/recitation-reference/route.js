import {RECITERS,surahStream} from '../../../lib/reciters'
import {SURAHS} from '../../../lib/surahs'
import {excerpt} from '../../../lib/excerpt.mjs'
export const dynamic='force-dynamic'

export async function GET(request){
  const q=new URL(request.url).searchParams
  const key=q.get('reciter'),s=Number(q.get('s')),a=Number(q.get('a'))
  if(!Object.hasOwn(RECITERS,key)||!Number.isInteger(s)||!SURAHS[s-1]||
    !Number.isInteger(a)||a<1||a>SURAHS[s-1].ayahs)return new Response(null,{status:400})
  try{
    const clip=await excerpt(surahStream(key,s),RECITERS[key].id,s,a,AbortSignal.timeout(15000))
    if(clip)return new Response(clip.body,{headers:{'Content-Type':'audio/mpeg',
      'Cache-Control':'public,max-age=604800,s-maxage=604800'}})
  }catch{}
  return new Response(null,{status:503})
}
