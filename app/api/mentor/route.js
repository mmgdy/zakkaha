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

    const providers = [
      {
        name: 'OpenAI',
        key: process.env.OPENAI_API_KEY,
        fn: () => callOpenAI(messages, system),
      },
      {
        name: 'Groq',
        key: process.env.GROQ_API_KEY,
        fn: () => callGroq(messages, system),
      },
    ].filter(p => !!p.key)

    let limited=false
    for(const provider of providers){
      try{
        const reply=(await provider.fn())?.trim()
        if(reply)return Response.json({content:[{type:'text',text:reply}],provider:provider.name})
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
