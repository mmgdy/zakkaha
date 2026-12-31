import assert from 'node:assert/strict'
import {test} from 'node:test'
import {entry,archive,dayNumber,source,score,answerIndex,parseAnswers,topics,matches} from '../lib/hadith.mjs'
import {readings} from '../lib/hadithData.mjs'
import {sections,sectionForPath} from '../lib/sections.mjs'

const today=dayNumber(new Date(2026,11,31,23,59))
test('curated records carry complete source and learning data',()=>{
  assert.equal(readings.length,40)
  assert.equal(new Set(readings.map(h=>h.id)).size,40)
  assert.equal(new Set(readings.map(h=>h.arabic)).size,40)
  for(const h of readings){
    assert.ok(h.book>0 && h.id>0 && topics[h.topic])
    assert.match(h.arabic,/[ا-ي]/)
    assert.match(h.meaning,/[A-Za-z]/)
    assert.equal(source(h),'https://sunnah.com/bukhari:'+h.id)
    for(const lang of ['ar','en']){
      for(const key of ['section','narrator','note','action','question','answer','foil'])assert.ok(h[key][lang].trim())
      assert.notEqual(h.answer[lang],h.foil[lang])
    }
  }
  assert.equal(sectionForPath('/hadith'),'hadith')
  assert.ok(sections.hadith.index)
})
test('local calendar day changes across midnight, with a distinct 39-day archive',()=>{
  assert.equal(dayNumber(new Date(2027,0,1)),today+1)
  assert.equal(entry(today).id,13)
  assert.equal(entry(today+40),entry(today))
  assert.equal(new Set([today,...archive(today)].map(entry)).size,40)
  assert.ok(archive(today).every(d=>d<today))
})
test('search by Arabic without marks, English, number, narrator, or topic',()=>{
  for(const q of ['لأخيه','لاخيه','Anas','brother','١٣','أعمال القلوب'])assert.ok(matches(entry(today),q,''),q)
  assert.equal(matches(entry(today),'','learn'),false)
  assert.ok(matches(entry(today+1),'','learn'))
})
test('daily answers, gap, wrong answer, malformed storage and streak',()=>{
  const a={};const save=d=>{a[d]=answerIndex(entry(d))}
  save(today-2);save(today-1)
  assert.deepEqual(score(a,today),{streak:2,points:20})
  save(today);save(today)
  assert.deepEqual(score(parseAnswers(JSON.stringify(a)),today),{streak:3,points:30})
  assert.deepEqual(score(a,today+2),{streak:0,points:30})
  a[today]=1-answerIndex(entry(today))
  assert.deepEqual(score(a,today),{streak:0,points:20})
  for(const bad of ['not json','null','[]','{"hi":1,"24601":5}'])assert.deepEqual(parseAnswers(bad),{})
})
