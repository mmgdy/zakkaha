import assert from 'node:assert/strict'
import {plan,names} from './plan.mjs'
const now=+new Date(2026,0,1)
const cfg={method:'Egyptian',coords:[30,31],minutes:10,voice:2,spoken:true,flags:{}}
assert.equal(plan(cfg,now,60).length,0)
for(const id of Object.keys(names)){
  cfg.flags[id+'-before']=true
  cfg.flags[id+'-adhan']=true
}
for(const minutes of [5,10,15,20,30]){
  const list=plan({...cfg,minutes},now,60)
  assert.equal(list.length,60)
  for(let i=0;i<60;i+=2){
    assert.equal(list[i].sound,4)
    assert.equal(list[i+1].sound,2)
    assert.equal(list[i+1].at-list[i].at,60000*minutes)
  }
}
const year=plan({...cfg,salawat:true},now,4100)
assert.equal(year.length,366*11)
for(const interval of [15,30,60]){
  const events=plan({salawat:true,salawatInterval:interval},now,4100)
  const day=events.filter(e=>e.at<now+86400000)
  assert.equal(day.length,720/interval)
  assert.equal(new Date(day[0].at).getHours(),9)
  assert.ok(day.every(e=>e.sound===4&&new Date(e.at).getHours()<21))
  assert.equal(day[1].at-day[0].at,interval*60000)
}
assert.equal(plan({salawat:false},now,60).length,0)
assert.equal(new Date(plan({salawat:true},now,60)[0].at).getHours(),12)
assert.ok(year.every((event,i)=>!i||year[i-1].at<=event.at))
assert.equal(plan({...cfg,flags:{'fajr-adhan':true},voice:0},now,60)[0].sound,0)
console.log('Schedules OK')
import {readFileSync} from 'node:fs'
import {localData} from './reader.mjs'
const quran=JSON.parse(readFileSync('lib/uthmani.json','utf8'))
const index=localData(quran,'/api/reader-index')
assert.equal(index.length,6236)
for(const [n,i,page,juz,,text] of index){
  const row=localData(quran,'/api/quran/'+n+'?v=2').ayahs[i-1]
  assert.deepEqual(row,{n:i,text,page,juz})
}
assert.equal(localData(quran,'/api/mentor'),null)
console.log('Offline Quran verified')

import {makeMatcher,compassReading,prayerDay} from '../lib/companion.mjs'
const lookup=makeMatcher(index)
assert.deepEqual(index[lookup('قل هو الله أحد الله الصمد')].slice(0,2),[112,2])
assert.equal(lookup('فبأي آلاء ربكما تكذبان'),null)
assert.equal(lookup('ولقد يسرنا القرآن للذكر فهل من مدكر'),null)
assert.equal(lookup('لم يلد'),null)
assert.equal(new Set(index.map(r=>r[2])).size,604)
assert.equal(prayerDay(new Date(2026,0,2,2)),prayerDay(new Date(2026,0,1,21)))
const samples=[359,0,359,1,0].map((heading,i)=>({heading,time:i*200,lat:30,lon:31,radius:12,accuracy:2}))
assert.equal(compassReading(samples,900),samples[4])
assert.equal(compassReading(samples,3000),null)
for(const patch of [{accuracy:3},{radius:51},{heading:10},{heading:NaN}])
 assert.equal(compassReading([...samples,{...samples[4],...patch}],900),null)
console.log('Reading, matching and compass filters OK')
const noisy='بسم الله وحمن الرحيم. واله الله أحد الله صمد لم يلدوا لمنو'
assert.equal(lookup(noisy),null)
assert.deepEqual(index[lookup.suggest(noisy)]?.slice(0,2),[112,3])
assert.equal(lookup.suggest('ولقد يسرنا القرآن للذكر فهل من مدكر'),null)
assert.equal(lookup.suggest('بسم الله الرحمن الرحيم'),null)
assert.equal(lookup.suggest('هذا مجرد اختبار صوتي لا يوجد له موضع'),null)
console.log('Ambiguous and noisy recordings OK')

const samplesFromRecitations=["بسم الله الرحمن الرحيم قل هو الله أحد الله الصمد لم يلد ولم يؤمن","الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين","وبقارهم غشاوة ولهم عذاب عظيم ومن الناس من يقول آمنا بالله وباليوم الآخر","ولاق مستقيم تنزيل العزيز الرحيم لتنذر قوما ما أنذر آباؤهم فهم غافلون","والنجم والشجر يسجدان والسماء رفعها ووضع الميزان ألا تطغوا"]
for(const [i,text] of samplesFromRecitations.entries()){
  const pos=lookup(text)??lookup.suggest(text)
  assert.deepEqual(index[pos]?.slice(0,2),[[112,3],[1,4],[2,8],[36,6],[55,8]][i])
}
console.log('Five short recitation transcripts matched')
