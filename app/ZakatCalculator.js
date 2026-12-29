'use client'
import React,{useState} from 'react'
import {calculateZakat,decimalInput,NISAB_METHODS} from '../lib/zakat.mjs'
const references=[
  {url:'https://www.dar-alifta.org/ar/Fatwa/Details/18349/نصاب-زكاة-المال-والمقدار-الواجب-في-إخراجها',ar:'دار الإفتاء المصرية — نصاب زكاة المال (فتوى 7506)',en:'Egypt’s Dar Al-Ifta — nisab and rate (Fatwa 7506)'},
  {url:'https://dar-alifta.org/ar/fatwa/details/16529/حكم-الزكاة-على-المال-المودع-في-البنك',ar:'دار الإفتاء — نصاب الذهب والفضة الخالصين (فتوى 5961)',en:'Dar Al-Ifta — pure gold and silver benchmarks (Fatwa 5961)'},
  {url:'https://www.dar-alifta.org/ar/Fatwa/Details/19754/حكم-ضم-الأموال-النقدية-إلى-عروض-التجارة-في-الزكاة',ar:'دار الإفتاء — ضم النقد وعروض التجارة',en:'Dar Al-Ifta — combining money and trade goods'},
  {url:'https://dar-alifta.org/en/fatwa/details/7733/paying-zakat-on-jewelry',ar:'دار الإفتاء — زكاة الحلي للاستخدام الشخصي',en:'Dar Al-Ifta — jewellery and personal use'},
]
const initial={cash:'',gold:'',silver:'',trade:'',deductions:'',price:'',method:'egypt',hawl:'unsure',currency:'EGP'}
export default function ZakatCalculator({lang}){
  const rtl=lang==='ar', tr=(ar,en)=>rtl?ar:en
  const [form,change]=useState(initial)
  const [goldHelper,setGoldHelper]=useState({weight:'',purity:'21',price:''})
  const [silverHelper,setSilverHelper]=useState({weight:'',purity:'925',price:''})
  const update=(key,value)=>change(prev=>({...prev,[key]:value}))
  const result=calculateZakat(form)
  const locale=rtl?'ar-EG':'en-EG'
  const money=n=>new Intl.NumberFormat(locale,{style:'currency',currency:form.currency,maximumFractionDigits:2}).format(n)
  const input=(key,label,hint)=>(
    <label className="zakat-field" key={key}>
      <span>{label}</span>
      <input dir="ltr" inputMode="decimal" value={form[key]} onChange={e=>update(key,e.target.value)} placeholder="0" aria-invalid={form[key]!==''&&!Number.isFinite(decimalInput(form[key]))}/>
      {hint&&<small>{hint}</small>}
    </label>
  )
  const metalHelper=(type,values,setValues)=>{
    const isGold=type==='gold'
    const weight=decimalInput(values.weight),purity=decimalInput(values.purity),price=decimalInput(values.price)
    const scale=isGold?24:1000
    const value=weight*purity/scale*price
    const valid=weight>0&&purity>0&&purity<=scale&&price>0&&Number.isFinite(value)&&value<=1e12
    const field=(key,label)=> <label className="zakat-field" key={key}><span>{label}</span><input dir="ltr" inputMode="decimal" value={values[key]} onChange={e=>setValues(prev=>({...prev,[key]:e.target.value}))}/></label>
    return <details className="zakat-helper">
      <summary>{isGold?tr('حساب قيمة الذهب بالوزن','Calculate gold value from weight'):tr('حساب قيمة الفضة بالوزن','Calculate silver value from weight')}</summary>
      <div className="zakat-fields">
        {field('weight',tr('الوزن بالجرام (بدون الأحجار)','Weight in grams (without stones)'))}
        {field('purity',isGold?tr('العيار (من ٢٤)','Karat (out of 24)'):tr('النقاوة (من ١٠٠٠)','Fineness (out of 1000)'))}
        {field('price',isGold?tr('سعر جرام الذهب الخالص عيار ٢٤','Pure 24K gold price per gram'):tr('سعر جرام الفضة الخالصة','Pure silver price per gram'))}
      </div>
      {valid&&<p>{tr('القيمة التقريبية:','Approximate value:')} <b>{money(value)}</b></p>}
      <button className="zakat-button" type="button" disabled={!valid} onClick={()=>update(type,String(Math.round(value*100)/100))}>{tr('استخدم هذه القيمة (تستبدل القيمة الحالية)','Use this value (replaces current value)')}</button>
      <small>{tr('لدرجات نقاوة متعددة، اجمع القيم أو أدخل القيمة الإجمالية مباشرة. هذه الأداة لا تضيف القيمة تلقائياً.','For mixed purities, add the values or enter the combined value directly. This helper does not add the value automatically.')}</small>
    </details>
  }
  const priceLabel={
    egypt:tr('سعر جرام الذهب عيار ٢١ اليوم','Current 21K gold price per gram'),
    pureGold:tr('سعر جرام الذهب الخالص عيار ٢٤','Current pure 24K gold price per gram'),
    silver:tr('سعر جرام الفضة الخالصة','Current pure silver price per gram'),
  }[form.method]
  return <section className="zk-page zakat-page" dir={rtl?'rtl':'ltr'} lang={lang}>
    <h1>{tr('حاسبة الزكاة','Zakat calculator')}</h1>
    <p className="zakat-lead">{tr('تقدير زكاة المال والذهب والفضة وعروض التجارة على أساس ربع العشر (٢٫٥٪) عن عام هجري كامل.','Estimate zakat on money, gold, silver and trade goods at 2.5% for a complete lunar year.')}</p>
    <div className="zakat-notice">{tr('هذه حاسبة تقديرية وليست فتوى. تحقق من انطباق النصاب والحول ومذهبك مع عالم مؤهل. لا تُحفظ أو تُرسل القيم المالية التي تدخلها.','This estimate is not a fatwa. Confirm your nisab, holding period and scholarly method with a qualified scholar. Values entered here are not saved or transmitted.')}</div>
    <div className="zakat-grid">
      <div className="zakat-panel">
        <h2>{tr('١. الأموال الخاضعة للزكاة','1. Zakatable assets')}</h2>
        <label className="zakat-field">{tr('العملة — استخدم نفس العملة لكل القيم','Currency — use the same currency for every amount')}
          <select value={form.currency} onChange={e=>update('currency',e.target.value)}>{['EGP','USD','SAR','AED','EUR','GBP','KWD','QAR','JOD','CAD','AUD','TRY'].map(c=><option key={c} value={c}>{c}</option>)}</select>
        </label>
        <div className="zakat-fields">
          {input('cash',tr('النقد والمدخرات','Cash and savings'))}
          {input('trade',tr('عروض التجارة','Trade goods'),tr('القيمة السوقية الحالية للبضائع المعدّة للبيع؛ لا تشمل أصول الاستخدام.','Current market value of stock held for resale; exclude assets used in operations.'))}
          {input('gold',tr('قيمة الذهب الخاضع للزكاة','Zakatable gold value'))}
          {input('silver',tr('قيمة الفضة الخاضعة للزكاة','Zakatable silver value'))}
          {input('deductions',tr('الخصومات الجائزة (اختياري)','Eligible deductions (optional)'),tr('أدخل فقط ما أكد عالم مؤهل جواز خصمه.','Only enter deductions a qualified scholar confirms are eligible.'))}
        </div>
        {metalHelper('gold',goldHelper,setGoldHelper)}
        {metalHelper('silver',silverHelper,setSilverHelper)}
      </div>
      <div className="zakat-panel">
        <h2>{tr('٢. النصاب والحول','2. Nisab and lunar year')}</h2>
        <label className="zakat-field">{tr('طريقة النصاب','Nisab method')}
          <select value={form.method} onChange={e=>change(prev=>({...prev,method:e.target.value,price:''}))}>
            <option value="egypt">{tr('٨٥ جم ذهب عيار ٢١ — دار الإفتاء المصرية','85 g 21K gold — Egyptian Dar Al-Ifta')}</option>
            <option value="pureGold">{tr('٨٥ جم ذهب خالص عيار ٢٤','85 g pure 24K gold')}</option>
            <option value="silver">{tr('٥٩٥ جم فضة خالصة','595 g pure silver')}</option>
          </select>
        </label>
        {input('price',priceLabel,tr('أدخل السعر السوقي لكل جرام بالعملة المحددة؛ لا توجد أسعار مباشرة في الحاسبة.','Enter the market price per gram in the selected currency; the calculator does not fetch live prices.'))}
        <label className="zakat-field">{tr('هل اكتمل الحول الهجري على المال وفق الطريقة المعتمدة؟','Has the required lunar year (hawl) completed under your chosen method?')}
          <select value={form.hawl} onChange={e=>update('hawl',e.target.value)}>
            <option value="unsure">{tr('غير متأكد','Not sure')}</option>
            <option value="yes">{tr('نعم','Yes')}</option>
            <option value="no">{tr('لا','No')}</option>
          </select>
        </label>
        <div className="zakat-result" aria-live="polite">
          <h2>{tr('النتيجة التقديرية','Estimated result')}</h2>
          {!result.valid?<p>{tr('أدخل سعراً موجباً للنصاب وقِيماً رقمية غير سالبة.','Enter a positive nisab price and valid non-negative amounts.')}</p>:<>
            <dl>
              <div><dt>{tr('إجمالي الأصول','Total assets')}</dt><dd>{money(result.gross)}</dd></div>
              <div><dt>{tr('صافي المال','Net amount')}</dt><dd>{money(result.net)}</dd></div>
              <div><dt>{tr('قيمة النصاب','Nisab threshold')}</dt><dd>{money(result.nisab)}</dd></div>
            </dl>
            <p>{result.meets?tr('بلغ المال النصاب المختار.','Net amount meets the selected nisab.'):tr('صافي المال أقل من النصاب المختار.','Net amount is below the selected nisab.')}</p>
            {result.due===null?<p>{tr('حدد ما إذا كان الحول قد اكتمل قبل إظهار تقدير الزكاة.','Confirm whether the lunar year has completed before showing an amount.')}</p>:<>
              <strong data-testid="zakat-amount">{money(result.due)}</strong>
              <p>{form.hawl==='no'?tr('لم يكتمل الحول وفق إجابتك؛ تحقق من حالتك الخاصة.','You indicated that the lunar year is incomplete; verify your individual situation.'):tr('٢٫٥٪ من كامل صافي المبلغ عند تحقق الشروط، وليس من الجزء الزائد عن النصاب فقط.','2.5% of the full net amount when conditions are met, not just the excess above nisab.')}</p>
            </>}
          </>}
        </div>
        <button className="zakat-button" type="button" onClick={()=>{change(initial);setGoldHelper({weight:'',purity:'21',price:''});setSilverHelper({weight:'',purity:'925',price:''})}}>{tr('مسح الحاسبة','Reset calculator')}</button>
      </div>
    </div>
    <section className="zakat-panel zakat-notes">
      <h2>{tr('الافتراضات والمراجع','Assumptions and references')}</h2>
      <ul>
        <li>{tr('هذه حاسبة مبسطة تجمع الأصول الزكوية وفق قيمة نقدية واحدة، مع افتراض الملك التام وأن الأموال زائدة عن الحاجات الأصلية. لا تشمل الزروع أو الأنعام أو زكاة الفطر أو الحالات الخاصة.','This simplified estimate combines zakatable assets in one currency, assuming full ownership and surplus beyond essential needs. It excludes crops, livestock, zakat al-fitr and special cases.')}</li>
        <li>{tr('الحلي الملبوس للزينة محل خلاف فقهي؛ اختر ما يدخل في الزكاة حسب فتوى أهل الاختصاص. لا تكرر إدخال نفس المال أو البضاعة في أكثر من حقل.','Personal-use jewellery is subject to scholarly disagreement. Include only what is zakatable under your guidance. Do not count the same asset more than once.')}</li>
        <li>{tr('طريقة ٨٥ جراماً عيار ٢١ هي اختيار دار الإفتاء المصرية المعاصر. توجد طرق أخرى للذهب والفضة وأوزان مختلفة؛ تحقق من الطريقة المناسبة لك.','The 85 g 21K method follows contemporary Egyptian Dar Al-Ifta guidance. Other gold/silver standards and weight conventions exist; confirm the appropriate method for you.')}</li>
        <li>{tr('تختلف أحكام الديون وضم الأصول والحول حسب الظروف والمذهب؛ الحاسبة لا تقرر أهلية الخصومات أو استحقاق الزكاة شرعاً.','Debt deductions, combining assets and hawl rules vary by circumstances and school. The calculator cannot determine religious eligibility or liability.')}</li>
      </ul>
      {references.map(ref=><a key={ref.url} href={ref.url} target="_blank" rel="noopener noreferrer">{rtl?ref.ar:ref.en} ↗</a>)}
    </section>
  </section>
}
