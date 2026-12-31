import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readings} from '../lib/hadithData.mjs'
const paths=process.argv.slice(2)
assert.equal(paths.length,3,'Supply the three local source files listed in HADITH-SOURCES.md')
const [ar,en,other]=paths.map(p=>JSON.parse(readFileSync(p,'utf8')).hadiths)
const clean=s=>s.replace(/[\s\u200e\u200f"]/gu,'')
const compare=new Map(other.map(h=>[clean(h.arabic),h]))
for(const h of readings){
  const a=ar.find(row=>row.hadithnumber===h.id)
  const b=en.find(row=>row.hadithnumber===h.id)
  assert.equal(a.arabicnumber,h.id)
  assert.equal(a.reference.book,h.book)
  assert.deepEqual(a.reference,b.reference)
  const c=compare.get(clean(a.text))
  assert.equal(c?.chapterId,h.book,'book mismatch '+h.id)
  assert.ok(a.text.split('"').some((piece,i)=>i%2===1&&piece.includes(h.arabic)),h.id)
  assert.ok(clean(c.arabic).includes(clean(h.arabic)),h.id)
  console.log(h.id,h.narrator.en,'|',c.english.narrator)
}
console.log(readings.length,'Arabic texts and book references matched. Review the narrator pairs above.')
