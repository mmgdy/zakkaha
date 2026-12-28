import {createHmac} from 'node:crypto'
export function voiceTicket(text,expiry){
  if(!process.env.GROQ_API_KEY)return null
  return createHmac('sha256',process.env.GROQ_API_KEY).update('mentor-voice-v1/'+expiry+'/'+text).digest('hex')
}
