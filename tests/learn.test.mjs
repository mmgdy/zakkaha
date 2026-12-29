import assert from 'node:assert/strict'
import {groupLessons,englishLessonTitle} from '../lib/learn.mjs'
const rows=[
  {id:'dfq9HlrzUFk',title:'تطبيق الموسوعة التاريخية من مؤسسة الدرر السنية - تحديث جديد'},
  {id:'LLxfL-2kpr4',title:'تطبيق الموسوعة التاريخية من مؤسسة الدرر السنية - تحديث جديد'},
  {id:'cAsyZWvolNY',title:'من أذكار المسلم (5)'},
  {id:'9Njw0v2smH8',title:'من أذكار المسلم (٥)'},
  {id:'9Njw0v2smH8',title:'من أذكار المسلم (٥)'},
  {id:'bad',title:'Invalid ID'},
]
const result=groupLessons(rows)
assert.equal(result.length,2)
assert.equal(result[0].titleEn,'Dorar Historical Encyclopedia app — new update')
assert.deepEqual(result[0].ids,['dfq9HlrzUFk','LLxfL-2kpr4'])
assert.equal(result[1].titleEn,'Remembrances of a Muslim (5)')
assert.equal(result[1].ids.length,2)
assert.equal(englishLessonTitle('عنوان جديد'),null)
assert.deepEqual(groupLessons(null),[])
console.log('Unique lessons, bilingual titles and alternate source links verified')
