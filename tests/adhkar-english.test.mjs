import assert from 'node:assert/strict'
import fs from 'node:fs'
import {englishAdhkar,adhkarSourceEnglish} from '../lib/adhkarEnglish.mjs'
const src=fs.readFileSync(new URL('../lib/adhkar.js',import.meta.url),'utf8')
let count=0
for(const m of src.matchAll(/\{ id:'([^']+)'\s*,\s*count:\s*\d+,[^\n]*?source:'([^']+)'/g)){
  const [_,id,source]=m;count++
  const entry=englishAdhkar(id)
  assert.ok(entry?.title&&entry?.note,id)
  assert.doesNotMatch(adhkarSourceEnglish(source),/\p{Script=Arabic}/u,source)
}
assert.ok(count>100,count)
console.log('English titles, notes and references available for '+count+' adhkar entries')
