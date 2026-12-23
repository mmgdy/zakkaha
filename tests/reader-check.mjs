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
  const keys=["dosari","mishary","lahuni","hatem","hasan","ramadan","sibaei","atiya","barbari","salem","siofi","minshawi","minshawi_m","banna","imran"]
  const play=async path=>page.evaluate(async path=>{
    const a=window.testAudio??=new Audio()
    a.pause();a.src=path
    try{
      await Promise.race([a.play(),new Promise((_,reject)=>setTimeout(reject,16000))])
      const ctx=window.ctx??=new AudioContext()
      await ctx.resume()
      if(!window.an){
        const node=ctx.createMediaElementSource(a)
        window.an=ctx.createAnalyser()
        node.connect(window.an);window.an.connect(ctx.destination)
      }
      const samples=new Float32Array(window.an.fftSize)
      for(let i=0;i<35;i++){
        await new Promise(r=>setTimeout(r,120))
        window.an.getFloatTimeDomainData(samples)
        if(a.currentTime>0.25&&!a.error&&samples.some(x=>Math.abs(x)>0.001))return true
      }
      return false
    }catch{return false}finally{a.pause();a.removeAttribute('src');a.load()}
  },path)
  for(const key of keys){
    const path='/api/audio/1?reciter='+key
    check(path,await play(path))
    check(path+' retry',await play(path+'&retry=1'))
    for(const n of [2,114])check(key+' surah '+n,await play('/api/audio/'+n+'?reciter='+key))
  }
  for(const path of ['/api/audio/2?reciter=mishary','/api/audio/114?reciter=hatem','/api/ayah-audio?s=1&a=1','/api/ayah-audio?s=2&a=255','/api/ayah-audio?s=114&a=6'])check(path,await play(path))
  await page.evaluate(()=>localStorage.setItem('zk:user',JSON.stringify({name:'Test',focusArea:'prayer',joinDate:'2026-12-01',streak:0,xp:10,totalCheckIns:0})))
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>console.log('UI ERROR',e.message))
  await page.reload({waitUntil:'domcontentloaded'})
  await page.locator('[data-tab=quran]:visible').first().click()
  await page.locator('[data-surah="1"]').click()
  for(const key of keys){
    const btn=page.locator('[data-reciter="'+key+'"]')
    try{
      if(await btn.isDisabled()){check('UI unavailable '+key,false);continue}
      await btn.click()
      const route=u=>u.pathname==='/api/audio/1'&&u.searchParams.get('reciter')===key&&u.searchParams.get('retry')==='0'
      await page.route(route,r=>{console.log('INJECT',r.request().url());return r.fulfill({status:503,contentType:'text/plain',body:'test outage'})},{times:1})
      await page.locator('[data-play-surah]').click()
      const retry=page.locator('button').filter({hasText:/^(Retry|إعادة المحاولة)$/}).first()
      await retry.click({timeout:4500})
      await page.waitForFunction(k=>{
        const a=document.querySelector('audio')
        return a&&!a.paused&&!a.error&&a.currentTime>.4&&new URL(a.src).searchParams.get('reciter')===k&&a.src.includes('retry=1')
      },key,{timeout:18000})
      check('UI switch + forced retry '+key,true)
    }catch(e){check('UI switch + forced retry '+key,false);console.log(e.message.slice(0,240),await page.locator('audio').first().evaluate(a=>[a.src,a.error?.code,a.currentTime]))}
  }
}finally{await browser.close();server.kill()}
