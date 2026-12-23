export const dynamic='force-dynamic'
export const runtime='nodejs'
const names={
  "dosari": "ياسر الدوسري",
  "mishary": "مشاري راشد العفاسي",
  "lahuni": "مصطفى اللاهوني",
  "hatem": "حاتم فريد الواعر",
  "hasan": "حسن صالح",
  "ramadan": "رمضان خليف",
  "sibaei": "محمد علاء الدين سباعي",
  "atiya": "عبد الخالق عطية",
  "barbari": "محمد فوزي البربري",
  "salem": "محمد سالم عامر",
  "siofi": "رضا السيوفي",
  "minshawi": "محمد صديق المنشاوي",
  "minshawi_m": "محمد صديق المنشاوي",
  "banna": "محمود علي البنا",
  "imran": "محمد عمران"
}
// Provider edition paths from the Arabic reciters catalog. Keep murattal
// and mujawwad distinct even when the same person recorded both.
const editions={
  dosari:'yasser-dosari/r1',mishary:'mishary-alafasy/r1',lahuni:'mustafa-lahouni/r1',
  hatem:'hatem-waer/r1',hasan:'hassan-saleh/r1',minshawi:'muhammad-minshawi/r1',
  minshawi_m:'muhammad-minshawi/r2',banna:'mahmoud-banna/r1'
}
const mirrors={
  dosari:['server11.mp3quran.net/yasser'],
  mishary:['server8.mp3quran.net/afs'],
  hatem:['server11.mp3quran.net/hatem'],
  lahuni:['server6.mp3quran.net/lahoni'],
  minshawi:['server8.mp3quran.net/minsh'],
  banna:['server8.mp3quran.net/bna']
}
const normalize=s=>s.replace(/[أإآ]/g,'ا').replace(/[\sـ\u064b-\u065f]/g,'')
async function catalog(){
  try{
    const result=await fetch('https://www.mp3quran.net/api/v3/reciters?language=ar',{next:{revalidate:86400},signal:AbortSignal.timeout(4000)})
    const data=await result.json()
    if(Array.isArray(data.reciters))return data.reciters
  }catch{}
  return []
}
function sources(key,n,reciters){
  const file=String(n).padStart(3,'0')+'.mp3'
  const urls=new Set()
  if(Object.hasOwn(editions,key))urls.add('https://cdn.mp3quran.net/audio/'+editions[key]+'/'+file)
  try{
    const aliases=[names[key]]
    if(key==='mishary')aliases.push('مشاري العفاسي')
    if(key==='banna')aliases.push('محمود البنا')
    for(const r of reciters){
      if(!aliases.some(a=>normalize(a)===normalize(r.name.replace(/\s*[-(]?\s*مجود\)?$/,''))))continue
      for(const m of r.moshaf){
        const mujawwad=/مجود/.test(normalize(r.name+m.name))||/mujawwad/i.test(m.server)
        if(mujawwad!==(key==='minshawi_m')||!m.surah_list.split(',').map(Number).includes(n))continue
        if(!/^https:\/\/(?:server\d+|cdn)\.mp3quran\.net\/[\w./-]+\/$/.test(m.server))continue
        if(!/حفص/.test(m.name)&&!mujawwad)continue
        if(key==='minshawi'&&!/مرتل/.test(m.name))continue
        urls.add(m.server+file)
      }
    }
  }catch{}
  for(const host of mirrors[key]||[])urls.add('https://'+host+'/'+file)
  return [...urls]
}

export async function GET(request,{params}){
  const n=Number(params.surah)
  const query=new URL(request.url).searchParams
  const key=query.get('reciter')||'dosari'
  if(!Object.hasOwn(names,key)||!/^\d{1,3}$/.test(params.surah)||n<1||n>114)return new Response(null,{status:400})
  const range=request.headers.get('range')
  if(range&&!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return new Response(null,{status:416})
  const reciters=await catalog()
  if(query.has('availability')){
    return Response.json(Object.keys(names).filter(k=>sources(k,n,reciters).length),{headers:{'Cache-Control':'private, max-age=60'}})
  }
  const urls=sources(key,n,reciters)
  if(query.get('retry')==='1'&&urls.length>1)urls.push(urls.shift())
  for(const url of urls){
    if(request.signal.aborted)break
    const ctrl=new AbortController()
    const timer=setTimeout(()=>ctrl.abort(),6000)
    try{
      const res=await fetch(url,{cache:'no-store',headers:{'Accept-Encoding':'identity',...(range?{Range:range}:{})},signal:ctrl.signal})
      clearTimeout(timer)
      const type=res.headers.get('content-type')||''
      const cr=res.headers.get('content-range')
      if(![200,206].includes(res.status)||!res.body||!/^audio\/(mpeg|mp3)|^application\/octet-stream/i.test(type)||res.headers.get('content-length')==='0'||(res.status===206&&!cr)){
        await res.body?.cancel()
        continue
      }
      const headers=new Headers({'Content-Type':'audio/mpeg','Cache-Control':'private, no-store'})
      for(const h of ['content-length','content-range','accept-ranges'])if(res.headers.has(h))headers.set(h,res.headers.get(h))
      return new Response(res.body,{status:res.status,headers})
    }catch{}finally{clearTimeout(timer)}
  }
  return Response.json({error:'No playable recording',reciter:key,surah:n},{status:503})
}
