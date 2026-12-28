import {makeMatcher} from '../../../lib/companion.mjs'
import mushaf from '../../../lib/uthmani.json'

export const maxDuration=30
let match
const attempts=new Map()
function limited(request){
  const now=Date.now(), key=request.headers.get('x-real-ip')||'unknown'
  if(attempts.size>1000)for(const [k,v] of attempts)if(v.end<=now)attempts.delete(k)
  let item=attempts.get(key)
  if(!item||item.end<=now){
    item={end:now+60000,count:0}
    attempts.set(key,item)
  }
  return ++item.count>10
}
function reply(data,status=200){
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
}
// Accept only short 16 kHz mono PCM clips. Never expose the transcription.
export async function POST(request){
  if(!request.headers.get('content-type')?.includes('application/json')||
    Number(request.headers.get('content-length'))>645000)return reply({},400)
  if(limited(request))return reply({},429)
  const {pcm,consent}=await request.json().catch(()=>null)||{}
  if(consent!==true||typeof pcm!=='string'||pcm.length>640000||!/^[A-Za-z0-9+/]+={0,2}$/.test(pcm))return reply({},400)
  const bytes=Buffer.from(pcm,'base64')
  if(bytes.length<64000||bytes.length>480000||bytes.length%2)return reply({},400)
  let power=0
  for(let i=0;i<bytes.length;i+=2)power+=bytes.readInt16LE(i)**2
  if(power/bytes.length<60)return reply({error:'silent'},422)
  const header=Buffer.alloc(44)
  header.write('RIFF');header.writeUInt32LE(36+bytes.length,4);header.write('WAVEfmt ',8)
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22)
  header.writeUInt32LE(16000,24);header.writeUInt32LE(32000,28)
  header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36)
  header.writeUInt32LE(bytes.length,40)
  const form=new FormData()
  form.append('language','ar')
  form.append('temperature','0')
  form.append('response_format','verbose_json')
  form.append('file',new Blob([header,bytes],{type:'audio/wav'}),'clip.wav')
  try{
    const signal=AbortSignal.timeout(21000)
    match??=makeMatcher(mushaf.flatMap((s,i)=>s.map(([line])=>[i+1,,,,,line])))
    for(const model of ['whisper-large-v3','whisper-large-v3-turbo']){
      form.set('model',model)
      if(model==='whisper-large-v3')form.set('prompt','تلاوة آيات من القرآن الكريم.')
      else form.delete('prompt')
      const res=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{
        method:'POST',headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY},body:form,
        cache:'no-store',signal
      })
      if(!res.ok)return reply({},res.status===429?429:503)
      const {text,segments}=await res.json()
      const heard=Array.isArray(segments)?segments.filter(s=>!(s.no_speech_prob>0.75||s.avg_logprob < -1.2||s.compression_ratio>2.6)).map(s=>s.text).join(' '):text
      // Singing-like sustained vowels can be marked as silence. In that case
      // still allow a unique, long verbatim passage from the complete transcript.
      const exact=text?.trim().split(/\s+/).length>=7?match(text):null
      const position=exact??(heard?match(heard)??match.suggest(heard)??match.review(heard):null)
      if(position!==null)return reply({position})
    }
    return reply({position:null})
  }catch{return reply({},503)}
}
