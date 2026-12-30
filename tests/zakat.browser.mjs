// Run against a built local preview or deployed site. Playwright is an optional
// QA tool, not a production dependency. Install it separately if necessary.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.ZK_PLAYWRIGHT_MODULE||'playwright')
const base=(process.env.ZK_BASE||'http://127.0.0.1:3100').replace(/\/$/,'')
const live=base.startsWith('https:')
const baseline=process.env.ZK_OBSERVE_BASELINE==='1'
const browser=await chromium.launch({
  headless:true,args:['--no-sandbox'],
  ...(process.env.ZK_CHROMIUM?{executablePath:process.env.ZK_CHROMIUM}:{}),
  ...(live&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{})
})
const scenarios=['ar','en'].flatMap(lang=>[false,true].map(mobile=>({lang,mobile})))
async function test({lang,mobile}){
  const context=await browser.newContext({
    viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'
  })
  await context.addInitScript(lang=>{localStorage.setItem('zk:lang',JSON.stringify(lang))},lang)
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const ar=lang==='ar',label=(a,e)=>ar?a:e
  const field=(a,e)=>page.getByLabel(label(a,e),{exact:false})
  const nisabField=(a,e)=>page.locator('.zakat-grid > .zakat-panel').nth(1).getByLabel(label(a,e),{exact:false})
  const cash=()=>field('النقد والمدخرات','Cash and savings')
  const price=()=>nisabField('سعر جرام الذهب عيار ٢١ اليوم','Current 21K gold price per gram')
  const hawl=()=>field('هل اكتمل الحول الهجري','Has the required lunar year')
  const method=()=>field('طريقة النصاب','Nisab method')
  const due=()=>page.getByTestId('zakat-amount')
  const summary=()=>page.locator('.zakat-result dl')
  const status=()=>page.locator('.zakat-result > p').first()
  const amount=async n=>{
    const expected=await page.evaluate(({n,lang})=>new Intl.NumberFormat(lang==='ar'?'ar-EG':'en-EG',{style:'currency',currency:'EGP',maximumFractionDigits:2}).format(n),{n,lang})
    await due().waitFor()
    assert.equal(await due().innerText(),expected)
    return expected
  }
  try{
    const response=await page.goto(base+'/zakat',{waitUntil:'domcontentloaded'})
    assert.equal(response.status(),200)
    await page.getByRole('heading',{name:label('حاسبة الزكاة','Zakat calculator'),exact:true}).waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'),lang)
    assert.equal(await page.locator('.zakat-page').getAttribute('dir'),ar?'rtl':'ltr')
    await price().fill('4000.01')
    await hawl().selectOption('yes')
    for(const [net,expected,meets] of [['340000.84',0,false],['340000.85',8500.02,true],['340000.86',8500.02,true]]){
      await cash().fill(net)
      const observed=await amount(baseline&&net==='340000.85'?0:expected)
      const expectedStatus=baseline&&net==='340000.85'?false:meets
      assert.equal(await status().innerText(),expectedStatus?label('بلغ المال النصاب المختار.','Net amount meets the selected nisab.'):label('صافي المال أقل من النصاب المختار.','Net amount is below the selected nisab.'))
      const formattedThreshold=await page.evaluate(lang=>new Intl.NumberFormat(lang==='ar'?'ar-EG':'en-EG',{style:'currency',currency:'EGP',maximumFractionDigits:2}).format(340000.85),lang)
      assert.equal(await summary().locator('dd').nth(2).innerText(),formattedThreshold)
      console.log(JSON.stringify({site:base,lang,viewport:mobile?'390x844':'1440x900',cash:net,threshold:formattedThreshold,due:observed,meets:expectedStatus}))
    }
    if(baseline)return
    // Alternate numeral systems, full precision, both gold standards and silver.
    await price().fill('٤٬٠٠٠٫٠١');await cash().fill('٣٤٠٬٠٠٠٫٨٥');await amount(8500.02)
    await cash().fill('۳۴۰٬۰۰۰٫۸۵');await amount(8500.02)
    await cash().fill('340000.84999999999999999999');await amount(0)
    assert.ok((await summary().locator('dd').nth(1).innerText()).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[٬,]/g,'').replace(/٫/g,'.').includes('340000.84999999999999999999'))
    await method().selectOption('pureGold')
    await nisabField('سعر جرام الذهب الخالص عيار ٢٤','Current pure 24K gold price per gram').fill('4000.01')
    await cash().fill('340000.85');await amount(8500.02)
    await method().selectOption('silver')
    await nisabField('سعر جرام الفضة الخالصة','Current pure silver price per gram').fill('50.01')
    await cash().fill('29755.94');await amount(0)
    await cash().fill('29755.95');await amount(743.90)
    await cash().fill('29755.96');await amount(743.90)
    await method().selectOption('egypt');await price().fill('4000.01')
    await cash().fill('340000.80')
    await field('قيمة الذهب الخاضع للزكاة','Zakatable gold value').fill('.03')
    await field('قيمة الفضة الخاضعة للزكاة','Zakatable silver value').fill('.04')
    await field('عروض التجارة','Trade goods').fill('.01')
    await field('الخصومات الجائزة','Eligible deductions').fill('.03')
    await amount(8500.02)
    await field('الخصومات الجائزة','Eligible deductions').fill('.04');await amount(0)
    await field('الخصومات الجائزة','Eligible deductions').fill('.03');await amount(8500.02)
    await hawl().selectOption('no');await amount(0)
    await hawl().selectOption('unsure');assert.equal(await due().count(),0)
    await hawl().selectOption('yes');await cash().fill('-1');assert.equal(await due().count(),0)
    assert.equal(await cash().getAttribute('aria-invalid'),'true')
    await page.getByRole('button',{name:label('مسح الحاسبة','Reset calculator'),exact:true}).click()
    await price().fill('4000.01');await hawl().selectOption('yes');await cash().fill('0');await amount(0)
    await price().fill('0');assert.equal(await due().count(),0)
    assert.equal(await page.locator('.zakat-notes a').count(),4)
    assert.equal(errors.length,0,errors.join('; '))
    console.log('PASS full browser matrix',lang,mobile?'mobile':'desktop')
  } finally{await context.close()}
}
try{for(let i=0;i<scenarios.length;i+=2)await Promise.all(scenarios.slice(i,i+2).map(test))}finally{await browser.close()}
