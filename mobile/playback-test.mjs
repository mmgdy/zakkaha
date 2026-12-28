import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'

const js=buildSync({entryPoints:['app/useVerseAudio.js'],bundle:true,format:'cjs',external:['react'],write:false}).outputFiles[0].text
function setup(key,single=false){
  const mod={exports:{}},state=[],players=[]
  let cleanup
  const hooks={
    useRef:current=>({current}),
    useState:value=>{
      const i=state.push(typeof value==='function'?value():value)-1
      return [state[i],next=>state[i]=next]
    },
    useEffect:cb=>{cleanup=cb()}
  }
  class Audio{
    constructor(){players.push(this)}
    play(){this.onplaying();return Promise.resolve()}
    pause(){this.paused=true}
    removeAttribute(){this.src=''}
    load(){}
  }
  const times={2:[3,6],3:[6,9],4:[9,12]}
  const fetch=async()=>({json:async()=>times})
  Function('module','require','window','localStorage','Audio','fetch',js)(mod,()=>hooks,{},{getItem:()=>single?'single':null},Audio,fetch)
  const hook=mod.exports.useVerseAudio(key,'reader')
  return {hook,state,players,cleanup}
}
for(const reciter of ['mishary','dosari','maher']){
  const {hook,state,players}=setup(reciter)
  hook.play(112,2,2)
  const a=players[0]
  for(const n of [2,3,4]){
    assert.equal(a.src,'/api/ayah-audio?s=112&a='+n+'&reciter='+reciter)
    a.onended()
    assert.equal(state[0],'112:'+n)
    a.onended()
  }
  assert.equal(state[0],null)
  assert.ok(a.paused)
}
{
  const {hook,state,players}=setup('hatem')
  hook.play(112,2)
  await new Promise(resolve=>setImmediate(resolve))
  const a=players[0]
  assert.equal(a.currentTime,3)
  for(const [time,verse] of [[6,3],[9,4]]){
    a.currentTime=time
    a.ontimeupdate()
    assert.equal(state[0],'112:'+verse)
  }
  a.onended()
  assert.equal(state[0],null)
}
{
  const {hook,state,players}=setup('mishary',true)
  hook.play(2,4)
  players[0].onended()
  assert.equal(state[0],null)
  hook.play(2,8)
  const stale=players[1].onended
  hook.play(2,42)
  stale()
  assert.equal(state[0],'2:42')
  hook.stop()
  assert.equal(state[0],null)
}
{
  const {hook,players,cleanup}=setup('hasan')
  hook.play(112,3)
  cleanup()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(players[0].src,'')
}
console.log('Continuous verses, repeats, timing, single mode, switching and stop passed')
