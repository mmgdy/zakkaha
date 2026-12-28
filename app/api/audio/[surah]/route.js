import {RECITERS,surahStream} from '../../../../lib/reciters'

export const dynamic='force-dynamic'

export async function GET(request,{params}){
  const n=Number(params.surah)
  const key=new URL(request.url).searchParams.get('reciter') || 'dosari'
  if(!Object.hasOwn(RECITERS,key)||!Number.isInteger(n)||n<1||n>114)
    return new Response('Invalid recording',{status:400})
  const range=request.headers.get('range')
  if(range&&!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return new Response(null,{status:416})
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),10000)
  try{
    const source=await fetch(surahStream(key,n),{cache:'no-store',
      headers:{'Accept-Encoding':'identity',...(range?{Range:range}:{})},signal:controller.signal})
    if(!source.ok||!/^audio\/|^application\/octet-stream/.test(source.headers.get('content-type')||'')){
      await source.body?.cancel()
      return new Response(null,{status:source.status===416?416:502})
    }
    const headers=new Headers({'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'public,max-age=604800,no-transform'})
    for(const name of ['content-range','content-length','etag','last-modified']){
      const value=source.headers.get(name)
      if(value)headers.set(name,value)
    }
    return new Response(source.body,{status:source.status,headers})
  }catch{return new Response(null,{status:503})}
  finally{clearTimeout(timer)}
}
