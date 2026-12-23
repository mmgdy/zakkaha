import { chromium } from 'playwright'
import {spawn} from 'node:child_process'
const server=spawn('node',['node_modules/next/dist/bin/next','start','-p','3245'],{stdio:'inherit'})
const base='http://localhost:3245'
const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']})
try{
  const page=await browser.newPage()
  await new Promise(r=>setTimeout(r,3000))
  await page.goto(base,{waitUntil:'domcontentloaded'})
  const check=(name,ok)=>{console.log(name,ok?'PASS':'FAIL');if(!ok)process.exitCode=1}
  check('home',(await page.locator('body').innerText()).trim().length>10)
  for(const path of ['/api/quran/1','/api/quran/2','/api/quran/114','/api/reader-index','/api/tafsir?s=1&a=1&ed=ar.jalalayn']){
    const d=await fetch(base+path).then(r=>r.json()).catch(()=>null)
    check(path,!!(d?.text||d?.length===6236||d?.ayahs?.length))
  }
  for(const path of ['/api/mentor','/api/payment'])check(path,(await fetch(base+path,{method:'POST',body:'{}'})).status===400)
  const play=async path=>page.evaluate(async path=>{
    const a=window.testAudio??=new Audio()
    a.pause();a.src=path
    try{
      await Promise.race([a.play(),new Promise((_,reject)=>setTimeout(reject,16000))])
      await new Promise(r=>setTimeout(r,850))
      return a.currentTime>0.2&&!a.error
    }catch{return false}finally{a.pause();a.removeAttribute('src');a.load()}
  },path)
  for(const key of ["dosari","mishary","lahuni","hatem","hasan","ramadan","sibaei","atiya","barbari","salem","siofi","minshawi","minshawi_m","banna","imran"]){
    const path='/api/audio/1?reciter='+key
    check(path,await play(path))
    check(path+' retry',await play(path+'&retry=1'))
  }
  for(const path of ['/api/audio/2?reciter=mishary','/api/audio/114?reciter=hatem','/api/ayah-audio?s=1&a=1','/api/ayah-audio?s=2&a=255','/api/ayah-audio?s=114&a=6'])check(path,await play(path))
}finally{await browser.close();server.kill()}
