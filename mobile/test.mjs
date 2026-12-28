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
