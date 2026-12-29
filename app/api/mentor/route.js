import {voiceTicket} from '../../../lib/mentorTicket'
import {cleanReply} from '../../../lib/mentorText.mjs'
import {companionLanguage,companionPolicy,explicitFatwaRequest,scholarReferral} from '../../../lib/mentorPolicy.mjs'
import {SURAHS} from '../../../lib/surahs'
import mushaf from '../../../lib/uthmani.json'

function renderReply(text,lang){
  // A model may put its own partial quotation immediately before a verse marker.
  // Keep the text from the local mushaf in that case.
  return cleanReply(text.replace(/(?:(?:«[^»\n]+»|﴿[^﴾\n]+﴾|“[^”\n]+”|"[^"\n]+")\s*)?\[\[([0-9٠-٩]{1,3}):([0-9٠-٩]{1,3})\]\]/g,(_,chapter,verse)=>{
    const parse=n=>Number(n.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    const s=parse(chapter),a=parse(verse)
    const line=mushaf[s-1]?.[a-1]?.[0]
    return line?'﴿'+line.trim()+'﴾ '+(lang==='ar'?'(سورة '+SURAHS[s-1].ar+'، الآية '+a.toLocaleString('ar-EG')+')':'('+SURAHS[s-1].en+' '+s+':'+a+')'):''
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
    const { messages, lang, dialect } = (await request.json().catch(()=>null)) || {}
    if (!Array.isArray(messages) || !messages.length || messages.length > 20 ||
        messages.at(-1)?.role!=='user' || messages.some(m => !['user','assistant'].includes(m?.role) ||
          typeof m.content !== 'string' || !m.content.trim() || m.content.length > 12000)) {
      return Response.json({ error: 'Invalid conversation' }, { status: 400 })
    }

    const selectedLang=companionLanguage(lang,messages.at(-1).content)
    const replyResponse=(reply,provider)=>{
      const expiry=Date.now()+24*60*60*1000
      return Response.json({content:[{type:'text',text:reply}],provider,expiry,token:voiceTicket(reply,expiry)},{headers:{'Cache-Control':'private, no-store'}})
    }
    if(explicitFatwaRequest(messages.at(-1).content))return replyResponse(scholarReferral(selectedLang),'safety')
    // Legacy native clients may send a system field; ignore it. Policy lives here.
    const instructions=companionPolicy(selectedLang,dialect)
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
        const reply=renderReply((await provider.fn())||'',selectedLang)
        if(reply)return replyResponse(reply,provider.name)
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
