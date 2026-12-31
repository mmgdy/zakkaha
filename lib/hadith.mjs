import {readings} from './hadithData.mjs'
export const topics = {
  heart: {ar:'أعمال القلوب',en:'Inner life'}, learn:{ar:'العلم والقرآن',en:'Learning & Quran'},
  give:{ar:'العطاء',en:'Giving'}, manners:{ar:'الآداب',en:'Manners'},
  dhikr:{ar:'الذكر والدعاء',en:'Remembrance & prayer'}, family:{ar:'العلاقات',en:'Relationships'},
  worship:{ar:'العبادة',en:'Worship'}
}
export const collection={ar:'صحيح البخاري',en:'Sahih al-Bukhari'}
export const grade={ar:'صحيح',en:'Sahih'}
export const source=h=>'https://sunnah.com/bukhari:'+h.id
export const storageKey='zk:hadith:answers:v1'
const ms=86400000
// Convert local calendar dates to day numbers without elapsed-hour/DST drift.
export const dayNumber=(now=new Date())=>Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/ms
const origin=Date.UTC(2026,11,31)/ms
export const entry=day=>readings[((day-origin)%readings.length+readings.length)%readings.length]
export const archive=today=>Array.from({length:readings.length-1},(_,i)=>today-i-1)
export const dayLabel=(day,lang)=>new Date(day*ms).toLocaleDateString(lang==='ar'?'ar-EG':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
export const answerIndex=h=>(h.id ^ (h.id>>3))&1
export function normal(s){
  return s.normalize('NFKD').toLowerCase().replace(/[\u0640\u064b-\u065f\u0670\u0300-\u036f]/g,'')
    .replace(/ى/g,'ي').replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
export function matches(h,query,topic){
  if(topic && h.topic!==topic)return false
  const haystack=normal([h.id,h.arabic,h.meaning,...[h.narrator,h.section,h.note,h.action,topics[h.topic]].flatMap(Object.values)].join(' '))
  return normal(query).split(' ').every(part=>haystack.includes(part))
}
export function parseAnswers(raw){
  try{
    const data=JSON.parse(raw)
    if(!data||typeof data!=='object'||Array.isArray(data))return {}
    return Object.fromEntries(Object.entries(data).filter(([key,value])=>/^\d{1,7}$/.test(key)&&(value===0||value===1)))
  }catch{return {}}
}
export function score(answers,today){
  const correct=d=>answers[d]===answerIndex(entry(d))
  let streak=0, day=answers[today]===undefined?today-1:today
  while(correct(day--))streak++
  const points=10*Object.keys(answers).filter(d=>Number(d)<=today&&correct(+d)).length
  return {streak,points}
}
