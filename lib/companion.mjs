// Match only an unambiguous suffix. Never infer an ayah from a similarity score.
export function normalize(text){
  return text.replace(/[أإآٱ]/g,'ا').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
    .replace(/ة/g,'ه').replace(/[وـ]ٰ/g,'ا').replace(/[ـ\u064b-\u065f\u0670\u06d6-\u06ed]/g,'')
    .replace(/[^ء-غف-ي]+/g,' ').trim()
}

export function makeMatcher(rows){
  const words=[],ends=[],offsets=new Map()
  for(let i=0;i<rows.length;i++){
    for(const word of normalize(rows[i][5]).split(' ')){
      if(!word)continue
      if(!offsets.has(word))offsets.set(word,[])
      offsets.get(word).push(words.length)
      words.push(word);ends.push(i)
    }
  }
  return text=>{
    const heard=normalize(text).split(' ').slice(-22)
    if(heard.length<5)return null
    const positions=offsets.get(heard.at(-1))||[]
    const matches=new Set()
    for(const pos of positions){
      let n=1
      while(n<heard.length && pos>=n && words[pos-n]===heard[heard.length-1-n])n++
      if(n<5||rows[ends[pos-n+1]][0]!==rows[ends[pos]][0])continue
      matches.add(ends[pos])
    }
    if(matches.size!==1)return null
    return [...matches][0]
  }
}

export function prayerDay(date){
  const day=new Date(date)
  // Keep reading after midnight attached to the same evening.
  day.setHours(day.getHours()-4)
  return [day.getFullYear(),day.getMonth()+1,day.getDate()].join('-')
}

export function compassReading(samples,now){
  const last=samples.at(-1)
  if(!last||samples.length<5||now-last.time>1250||now<last.time)return null
  const recent=samples.filter(s=>now-s.time<=1800)
  if(recent.length<5||last.time-recent[0].time<650)return null
  for(const s of recent){
    if(![s.heading,s.accuracy,s.lat,s.lon,s.radius,s.time].every(Number.isFinite)||
       s.heading<0||s.heading>=360||s.accuracy<=0||s.accuracy>3||s.radius<=0||s.radius>50||
       Math.abs(s.lat)>89||Math.abs(s.lon)>180||s.time>now||
       Math.abs(((s.heading-last.heading+540)%360)-180)>2)return null
  }
  const rad=Math.PI/180
  const cosAngle=Math.sin(last.lat*rad)*Math.sin(21.4225*rad)+Math.cos(last.lat*rad)*Math.cos(21.4225*rad)*Math.cos((last.lon-39.8262)*rad)
  const base=6371000*Math.sqrt(Math.max(0,1-cosAngle*cosAngle))
  if(base<100||last.radius>=base||last.accuracy+Math.asin(last.radius/base)/rad>3)return null
  return last
}
