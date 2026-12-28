// Display prose, never read markdown punctuation, web addresses or list numbering.
export function cleanReply(value){
  return String(value||'').replace(/\r/g,'')
    .replace(/<think>[\s\S]*?<\/think>/gi,'')
    .replace(/!?\[([^\]\n]+)\]\(https?:\/\/[^)\s]+\)/g,'$1')
    .replace(/^[ \t]*(?:#{1,6}|>+|[-+•]+(?=\s))\s*/gm,'')
    .replace(/[*＊٭★☆✦✧✩✪✫✬✭✮✯✰✱✲✳✴✵✶✷✸✹✺✻✼✽✾✿⭐🌟]+\uFE0F?\u20E3?/gu,'')
    .replace(/_{2,}|[\x60~]/g,'')
    .replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim()
}

export function spokenText(text){
  return cleanReply(text)
    .replace(/https?:\/\/[^\s]+|www\.[^\s]+|\b[\w.-]+\.(?:info|org|com|net)\b(?:\/\S*)?/gi,'')
    .replace(/^[ \t]*[0-9٠-٩]+[.)-]\s+/gm,'')
    .replace(/ﷺ/g,' صلى الله عليه وسلم ').replace(/ﷻ/g,' جل جلاله ')
    .replace(/[﴿﴾“”«»"()[\]{}<>_#|\\\/•ـ\u200b-\u200f\uFE0F\u20e3\p{Extended_Pictographic}]/gu,' ')
    .replace(/([٠-٩0-9])\s*:\s*(?=[٠-٩0-9])/g,'$1، ')
    .replace(/([^.!؟،؛:])\n+/g,'$1. ')
    .replace(/\s+/g,' ').replace(/ +([.،,!?؟؛])/g,'$1').trim()
}
export function speechParts(text){
  let rest=spokenText(text)
  const parts=[]
  while(rest.length>180){
    let end=0
    for(const match of rest.slice(0,180).matchAll(/[.!؟،؛,]\s/g))end=match.index+1
    if(end<50)end=rest.lastIndexOf(' ',180)
    if(end<1)end=180
    parts.push(rest.slice(0,end))
    rest=rest.slice(end).trim()
  }
  if(rest)parts.push(rest)
  return parts
}

export const cloudVoices={'groq:fahad':'فهد','groq:abdullah':'عبد الله','groq:noura':'نورة'}

export function voicePreferences(saved,allowCloud){
  const choice=saved?.choice
  const valid=choice==='auto'||(typeof choice==='string'&&
    (choice.startsWith('device:')||(allowCloud&&(choice==='masri'||Object.keys(cloudVoices).includes(choice)))))
  return {
    enabled:saved?.enabled!==false,
    speed:[0.82,0.95,1.12].includes(saved?.speed)?saved.speed:0.95,
    choice:valid?choice:allowCloud?'groq:fahad':'auto',
    dialect:saved?.dialect==='standard'?'standard':'egyptian'
  }
}

export function isEgyptianVoice(voice){
  return /^ar[-_]EG(?:[-_]|$)/i.test(voice.lang)
}

export function rankedVoices(voices,rtl){
  const language=rtl?/^ar(?:[-_]|$)/i:/^en(?:[-_]|$)/i
  function score(v){
    const premium=/neural|natural|premium|enhanced|ممتاز|محسّن|طبيعي/i.test(v.name)
    const localAccent=rtl?isEgyptianVoice(v):/^en[-_]US/i.test(v.lang)
    return (premium?12:0)+(localAccent?6:/^ar[-_]SA/i.test(v.lang)?3:0)+(v.default?1:0)
  }
  return voices.filter(v=>language.test(v.lang)).sort((a,b)=>score(b)-score(a))
}
