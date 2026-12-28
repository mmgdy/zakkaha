import assert from 'node:assert/strict'
import {cleanReply,spokenText,speechParts,rankedVoices,voicePreferences,isEgyptianVoice} from '../lib/mentorText.mjs'

const reply='## **خطوة بسيطة** ⭐️\n\n١. اقرأ *صفحة* بعد الفجر.\n٢. ارجع إلى [المصدر](https://example.com).'
assert.equal(cleanReply(reply),'خطوة بسيطة\n\n١. اقرأ صفحة بعد الفجر.\n٢. ارجع إلى المصدر.')
assert.equal(spokenText(reply),'خطوة بسيطة. اقرأ صفحة بعد الفجر. ارجع إلى المصدر.')
assert.equal(spokenText('النبي ﷺ'),'النبي صلى الله عليه وسلم')
assert.equal(spokenText('٭🌟 **ذِكر** *️⃣ ✳️ ＊ ☆'),'ذِكر')
assert.equal(spokenText('للمزيد https://example.org/a islamqa.info'),'للمزيد')
assert.equal(spokenText('**ابدأ**\n- بهدوء، ثم استمر.'),'ابدأ. بهدوء، ثم استمر.')
const long='اقرأ بهدوء، ثم خذ وقتك في التدبّر. '.repeat(27)
const parts=speechParts(long)
assert.equal(parts.join(' '),spokenText(long))
assert.ok(parts.length>1&&parts.every(p=>p.length<=180&&p.endsWith('.')))
const voices=[{name:'US',lang:'en-US'},{name:'Default',lang:'ar-EG'},{name:'Enhanced',lang:'ar-SA'},{name:'Natural',lang:'ar_EG'}]
assert.deepEqual(rankedVoices(voices,true).map(v=>v.name),['Natural','Enhanced','Default'])
assert.deepEqual(rankedVoices(voices,false).map(v=>v.name),['US'])
assert.deepEqual(voices.filter(isEgyptianVoice).map(v=>v.name),['Default','Natural'])
assert.deepEqual(voicePreferences(null,true),{enabled:true,choice:'masri',speed:0.95,dialect:'egyptian'})
assert.equal(voicePreferences({enabled:false,speed:0.82},true).choice,'masri')
assert.equal(voicePreferences({choice:'unknown'},true).choice,'masri')
for(const choice of ['groq:fahad','groq:noura','groq:abdullah','masri','device:example','auto']){
  const saved={choice,speed:0.82,enabled:false,dialect:'standard'}
  assert.deepEqual(voicePreferences(saved,true),saved)
}
assert.equal(voicePreferences(null,false).choice,'auto')
assert.equal(voicePreferences({choice:'masri'},false).choice,'auto')
assert.equal(voicePreferences({choice:'groq:fahad'},false).choice,'auto')
console.log('Mentor speech text, Arabic voice choice and chunk boundaries passed')
