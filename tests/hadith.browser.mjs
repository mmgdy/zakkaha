// Optional browser regression suite for a local production build or a deployed origin.
import assert from 'node:assert/strict'
import {entry,source,answerIndex,storageKey} from '../lib/hadith.mjs'
const {chromium}=await import(process.env.ZK_PLAYWRIGHT_MODULE||'playwright')
const base=process.env.ZK_BASE||'http://127.0.0.1:3180'
const browser=await chromium.launch({headless:true,
  ...(process.env.ZK_CHROMIUM?{executablePath:process.env.ZK_CHROMIUM}:{}),
  ...(base.startsWith('https:')&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})
})
async function run(lang,mobile,profile){
  const view=mobile?{width:390,height:844}:{width:1440,height:900}
  const context=await browser.newContext({viewport:view,isMobile:mobile,hasTouch:mobile,timezoneId:'Africa/Cairo',permissions:['clipboard-read','clipboard-write']})
  try{
    await context.addInitScript(({lang,profile})=>{
      if(location.protocol==='about:')return
      if(localStorage.getItem('zk:lang')===null){
        localStorage.setItem('zk:lang',JSON.stringify(lang))
        localStorage.setItem('zk:light',JSON.stringify(lang==='en'))
        if(profile)localStorage.setItem('zk:user',JSON.stringify({name:'QA',focusArea:'mindfulness',streak:0,totalCheckIns:0,adhkarSessions:0}))
      }
    },{lang,profile})
    const p=await context.newPage(),errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(18000)
    const visit=async url=>assert.equal((await p.goto(url,{waitUntil:'domcontentloaded',timeout:50000})).status(),200)
    await visit(base+'/')
    const card=p.locator('.hd-card')
    await card.waitFor()
    assert.equal(await card.getAttribute('href'),'/hadith')
    const day=await p.evaluate(()=>{const t=new Date();return Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())/86400000})
    const h=entry(day),yesterday=entry(day-1)
    assert.ok((await card.innerText()).includes(String(h.id)))
    await p.locator('.zakat-home-link').waitFor()
    await card.click()
    await p.locator('.hd-quiz').waitFor()
    assert.equal(new URL(p.url()).pathname,'/hadith')
    const article=p.locator('.hd-reading')
    const ref=p.locator('.hd-cite a')
    assert.equal(await ref.getAttribute('href'),source(h))
    assert.equal(await p.locator('.hd-reading blockquote').textContent(),h.arabic)
    assert.ok((await article.innerText()).includes(h.narrator[lang]))
    assert.equal(await p.locator('.hd-page').getAttribute('dir'),lang==='ar'?'rtl':'ltr')
    if(profile){
      assert.equal(await p.locator('.zk-bottom-nav').isVisible(),mobile)
      assert.equal(await p.locator('.zk-sidebar').isVisible(),!mobile)
    }else{
      const theme=p.locator('.public-info-header button').last()
      await theme.click()
      await p.locator('html[data-theme='+(lang==='en'?'night':'day')+']').waitFor()
      await theme.click()
    }
    const options=p.locator('.hd-options button')
    const chosen=profile?1-answerIndex(h):answerIndex(h)
    await options.nth(chosen).click()
    await p.locator('.hd-options .right').waitFor()
    assert.equal(await p.locator('.hd-options button:disabled').count(),2)
    const result=()=>p.locator('.hd-score').innerText()
    assert.match(await result(),profile?/^0 /:/^10 /)
    await p.reload({waitUntil:'domcontentloaded',timeout:50000})
    await p.locator('.hd-options .right').waitFor()
    assert.match(await result(),profile?/^0 /:/^10 /)
    assert.equal(await p.evaluate(k=>Object.keys(JSON.parse(localStorage.getItem(k))).length,storageKey),1)
    if(!profile){
      await p.locator('.public-info-header button').first().click()
      await p.locator('html[lang='+(lang==='en'?'ar':'en')+']').waitFor()
      assert.equal(await p.locator('.hd-options button:disabled').count(),2)
      await p.locator('.public-info-header button').first().click()
    }
    await p.locator('.hd-tools button').first().click()
    await p.waitForFunction(()=>document.querySelector('.hd-reading [role=status]')?.textContent)
    const clip=await p.evaluate(()=>navigator.clipboard.readText())
    assert.ok(clip.includes(h.arabic)&&clip.includes(source(h))&&clip.includes('#bukhari-'+h.id))
    // Exercise the share payload without sending it to another person.
    await p.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.testShare=data}}))
    await p.locator('.hd-tools button').last().click()
    const share=await p.evaluate(()=>window.testShare)
    assert.equal(share.url,'https://zakkaha.baytzaki.com/hadith#bukhari-'+h.id)
    assert.ok(share.text.includes(h.arabic)&&share.text.includes(source(h)))
    assert.equal(await p.locator('.hd-list button').count(),39)
    await p.locator('.hd-page header button').click()
    const search=p.locator('.hd-filters input')
    await search.fill('zzzzzzz');assert.equal(await p.locator('.hd-list button').count(),0)
    await search.fill(String(yesterday.id))
    await p.locator('.hd-filters select').selectOption(yesterday.topic)
    await p.locator('.hd-list button').first().click()
    await p.locator('.hd-return').waitFor()
    assert.equal(await ref.getAttribute('href'),source(yesterday))
    assert.equal(await p.locator('.hd-quiz').count(),0)
    assert.ok(p.url().endsWith('#bukhari-'+yesterday.id))
    const saved=p.url()
    await p.locator('.hd-return').click()
    await p.locator('.hd-options .right').waitFor()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.hd-page').scrollWidth<=document.querySelector('.hd-page').clientWidth+1))
    await p.goto("about:blank")
    await visit(saved)
    await p.locator('.hd-return').waitFor()
    assert.equal(await ref.getAttribute('href'),source(yesterday))
    assert.deepEqual(errors,[])
    console.log('PASS',base,lang,view.width,profile?'local profile':'guest',h.id,'archive',yesterday.id)
  }finally{await context.close()}
}
try{
  for(const profile of [false,true])for(const lang of ['ar','en']){
    await Promise.all([false,true].map(m=>run(lang,m,profile)))
  }
}finally{await browser.close()}
