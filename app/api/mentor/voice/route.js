import {voiceTicket,masriTicket} from '../../../../lib/mentorTicket'
import {speechParts} from '../../../../lib/mentorText.mjs'

export async function POST(req){
  const {text,expiry,token,part,voice}=await req.json().catch(()=>null)||{}
  if(typeof text!=='string'||text.length>12000||!Number.isSafeInteger(expiry)||expiry<Date.now()||
     typeof token!=='string'||token!==voiceTicket(text,expiry)||!Number.isInteger(part)||part<0||part>=16||
     !['fahad','abdullah','noura','masri'].includes(voice))return new Response(null,{status:403})
  const input=speechParts(text)[part]
  if(!input)return new Response(null,{status:400})
  if(voice==='masri')return Response.json(masriTicket(input),{headers:{'Cache-Control':'private,no-store'}})
  try{
    const res=await fetch('https://api.groq.com/openai/v1/audio/speech',{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(13000),
      headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({model:'canopylabs/orpheus-arabic-saudi',voice,input,response_format:'wav'})
    })
    if(!res.ok){
      const code=(await res.json().catch(()=>null))?.error?.code
      console.warn('Arabic speech',res.status,code)
      return Response.json({reason:code==='model_terms_required'?'activation':'unavailable',status:res.status},{status:503})
    }
    return new Response(res.body,{headers:{'Content-Type':'audio/wav','Cache-Control':'private,no-store'}})
  }catch{return new Response(null,{status:503})}
}
