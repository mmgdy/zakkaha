// Only exact, unambiguous suffixes count as a match. Other results need review.
export function normalize(text){
  return text.replace(/[أإآٱ]/g,'ا').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
    .replace(/ة/g,'ه').replace(/[وـ]ٰ/g,'ا').replace(/[ـ\u064b-\u065f\u0670\u06d6-\u06ed]/g,'')
    .replace(/الرحمان/g,'الرحمن').replace(/ءا/g,'ا')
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
  const exact=text=>{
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
  // Spoken Arabic may omit the article or merge the next conjunction.
  // Provide a suggestion only, never silently store an inferred position.
  exact.suggest=text=>{
    const heard=normalize(text).split(' ').slice(-18)
    const candidates=new Map()
    for(let skip=0;skip<=2;skip++){
      const limit=heard.length-skip
      if(limit<6)break
      const examined=new Set()
      for(let j=limit-2;j>=Math.max(0,limit-8);j--){
        for(const pos of offsets.get(heard[j])||[]){
          if(words[pos+1]!==heard[j+1])continue
          const last=pos+limit-j-1
          if(last>=words.length||examined.has(last))continue
          examined.add(last)
          let score=0,hits=0,missed=0
          const unique=new Set()
          for(let k=0;k<limit&&last>=k;k++){
            if(rows[ends[last-k]][0]!==rows[ends[last]][0])break
            const a=heard[limit-1-k],b=words[last-k]
            if(a===b){score+=1;hits++;unique.add(a)}
            else if(b.length>=3&&a.length>=3&&
              (b==='ال'+a||a==='ال'+b||a===b+'وا'||a==='و'+b||b==='و'+a)){score+=0.6}
            else if(!k||++missed>1)break
            else score-=1
            if(k>=5&&hits>=4&&unique.size>=3&&score>=0.8*(k+1)){
              const row=ends[last]
              candidates.set(row,Math.max(candidates.get(row)||0,score-skip*0.15))
            }
          }
        }
      }
    }
    const ranked=[...candidates].sort((a,b)=>b[1]-a[1])
    if(!ranked.length||ranked[1]&&ranked[0][1]-ranked[1][1]<1)return null
    return ranked[0][0]
  }
  // A reciter may pause, repeat a word or be cut off mid-word. Align the best
  // passage anywhere in the clip and end at a word actually heard.
  exact.review=text=>{
    const heard=normalize(text).split(' ').filter(Boolean).slice(-40)
    if(heard.length<3)return null
    const starts=new Set()
    for(const w of new Set(heard)){
      const list=offsets.get(w)
      if(!list||list.length>350)continue
      for(const p of list)starts.add(Math.floor(p/40))
    }
    const scores=new Map()
    const blank={points:0,hits:0,length:0}
    for(const block of starts){
      let prev=[]
      const from=Math.max(0,block*40-heard.length-5)
      const to=Math.min(words.length,(block+1)*40+heard.length+5)
      for(let p=from;p<to;p++){
        if(p&&rows[ends[p-1]][0]!==rows[ends[p]][0])prev=[]
        const next=[blank]
        for(let j=1;j<=heard.length;j++){
          const a=heard[j-1],b=words[p],same=a===b
          const diagonal=prev[j-1]||blank,up=prev[j]||blank,left=next[j-1]
          const partial=!same&&Math.min(a.length,b.length)>=3&&
            (a==='و'+b||b==='و'+a||a==='ال'+b||b==='ال'+a||a.replace(/ا/g,'')===b.replace(/ا/g,''))
          const value=diagonal.points+(same?2:partial?1:-1.5)
          const gap=up.points>left.points?up:left
          if(value<=0&&gap.points<=2){next.push(blank);continue}
          if(gap.points-2>value){next.push({...gap,points:gap.points-2});continue}
          const hits=diagonal.hits+Number(same),length=diagonal.length+(same?a.length:0)
          next.push({points:value,hits,length})
          if(!same||hits<3||length<12||value<6)continue
          if(hits===3&&(value!==6||length<14||new Set(heard.slice(j-3,j)).size<3))continue
          const score=value-0.12*(heard.length-j)
          scores.set(ends[p],Math.max(score,scores.get(ends[p])||0))
        }
        prev=next
      }
    }
    const ranked=[...scores].sort((a,b)=>b[1]-a[1])
    if(!ranked.length||ranked[1]&&ranked[0][1]-ranked[1][1]<1.4)return null
    return ranked[0][0]
  }
  return exact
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
