// MP3Quran timing and recordings must refer to the same read ID.
export async function excerpt(url,read,surah,ayah,signal){
  const timing=await fetch('https://www.mp3quran.net/api/v3/ayat_timing?surah='+surah+'&read='+read,
    {next:{revalidate:604800},signal})
  if(!timing.ok)return null
  const rows=await timing.json()
  const verse=rows.find(row=>+row.ayah===ayah)
  const duration=Math.max(...rows.map(row=>+row.end_time))/1000
  if(!verse||!(duration>0))return null
  const part=range=>fetch(url,{cache:'no-store',signal,headers:{Range:range,'Accept-Encoding':'identity'}})
  const head=await part('bytes=0-9')
  if(head.status!==206){await head.body?.cancel();return null}
  const size=Number(head.headers.get('content-range')?.split('/')[1])
  const bytes=new Uint8Array(await head.arrayBuffer())
  const tag=bytes[0]===73&&bytes[1]===68&&bytes[2]===51?
    10+((bytes[6]<<21)|(bytes[7]<<14)|(bytes[8]<<7)|bytes[9]):0
  if(!(size>tag))return null
  const rate=(size-tag)/duration
  const start=Math.max(0,Math.floor(tag+(verse.start_time/1000-10)*rate))
  const end=Math.min(size-1,start+720000,Math.ceil(tag+(verse.end_time/1000+5)*rate))
  if(!Number.isFinite(start+end)||end<=start)return null
  const response=await part('bytes='+start+'-'+end)
  if(response.status!==206){await response.body?.cancel();return null}
  return response
}
