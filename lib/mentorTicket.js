import {createHmac} from 'node:crypto'
export function voiceTicket(text,expiry){
  if(!process.env.GROQ_API_KEY)return null
  return createHmac('sha256',process.env.GROQ_API_KEY).update('mentor-voice-v1/'+expiry+'/'+text).digest('hex')
}

export function masriTicket(input){
  const expiry=Date.now()+60000
  const proof=createHmac('sha256',process.env.GROQ_API_KEY)
    .update('mentor-masri-v1/'+expiry+'/'+input).digest('hex')
  return {input,expiry,proof}
}
