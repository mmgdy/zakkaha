import {RECITERS} from '../../../lib/reciters'
export async function GET(request){
  const q=new URL(request.url).searchParams
  const n=Number(q.get('s')),key=q.get('reciter')
  if(!Object.hasOwn(RECITERS,key)||!Number.isInteger(n)||n<1||n>114)
    return Response.json([],{status:400})
  try {
    const res=await fetch('https://www.mp3quran.net/api/v3/ayat_timing?surah='+n+'&read='+RECITERS[key].id,
      {next:{revalidate:604800},signal:AbortSignal.timeout(9000)})
    if(!res.ok)throw Error()
    const result={}
    for(const {ayah,start_time,end_time} of await res.json()){
      if(ayah>0 && start_time>=0 && end_time>start_time)
        result[ayah]=[start_time/1000,end_time/1000]
    }
    return Response.json(result,{headers:{'Cache-Control':'public,max-age=604800'}})
  } catch {return Response.json({},{status:503})}
}
