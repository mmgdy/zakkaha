import {voiceTicket} from '../../../lib/mentorTicket'
import {cleanReply} from '../../../lib/mentorText.mjs'
import {SURAHS} from '../../../lib/surahs'
import mushaf from '../../../lib/uthmani.json'

function renderReply(text){
  return cleanReply(text.replace(/\[\[([0-9٠-٩]{1,3}):([0-9٠-٩]{1,3})\]\]/g,(_,chapter,verse)=>{
    const parse=n=>Number(n.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    const s=parse(chapter),a=parse(verse)
    const line=mushaf[s-1]?.[a-1]?.[0]
    return line?'﴿'+line.trim()+'﴾ (سورة '+SURAHS[s-1].ar+'، الآية '+a.toLocaleString('ar-EG')+')':''
  }))
}
import OpenAI from 'openai'

async function callOpenAI(messages, system) {
  const client = new OpenAI({ maxRetries:0, timeout:14000, apiKey: process.env.OPENAI_API_KEY })
  const res = await client.chat.completions.create({
    model: process.env.MENTOR_OPENAI_MODEL || 'gpt-5-mini',
    max_completion_tokens: 2000,
    messages: [{ role: 'system', content: system }, ...messages],
  })
  return res.choices?.[0]?.message?.content || null
}

async function callGroq(messages, system) {
  const client = new OpenAI({
    maxRetries:0, timeout:14000, apiKey: process.env.GROQ_API_KEY,
    baseURL: 'https://api.groq.com/openai/v1',
  })
  const res = await client.chat.completions.create({
    model: process.env.MENTOR_GROQ_MODEL || 'openai/gpt-oss-120b',
    max_completion_tokens: 2000,
    messages: [{ role: 'system', content: system }, ...messages],
  })
  return res.choices?.[0]?.message?.content || null
}

export async function POST(request) {
  try {
    const { messages, system } = (await request.json().catch(()=>null)) || {}
    if (!Array.isArray(messages) || !messages.length || messages.length > 20 ||
        typeof system !== 'string' || system.length > 8000 ||
        messages.some(m => !['user','assistant'].includes(m?.role) ||
          typeof m.content !== 'string' || !m.content.trim() || m.content.length > 12000)) {
      return Response.json({ error: 'Invalid conversation' }, { status: 400 })
    }

    const instructions=system+'\n'+
      'Write short, natural, plain paragraphs. No markdown, asterisks, headings or emoji. Use the user’s language. For Quran citations output only the marker [[surah:ayah]] with numeric indices, for example [[2:286]]. The site inserts the actual Arabic text. Never generate a verse verbatim yourself. Keep citations accurate. Do not invent hadith or prayers.'
    const providers = [
      {
        name: 'OpenAI',
        key: process.env.OPENAI_API_KEY,
        fn: () => callOpenAI(messages, instructions),
      },
      {
        name: 'Groq',
        key: process.env.GROQ_API_KEY,
        fn: () => callGroq(messages, instructions),
      },
    ].filter(p => !!p.key)

    let limited=false
    for(const provider of providers){
      try{
        const reply=renderReply((await provider.fn())||'')
        const expiry=Date.now()+24*60*60*1000
        if(reply)return Response.json({content:[{type:'text',text:reply}],provider:provider.name,expiry,token:voiceTicket(reply,expiry)})
      }catch(err){
        limited ||= err?.status===429
        console.warn('[Mentor]',provider.name,err?.status,err?.code)
      }
    }
    return Response.json({error:limited?'busy':'unavailable'},{status:limited?429:503})
  }catch{
    return Response.json({error:'unavailable'},{status:503})
  }
}
