'use client'
import React,{useEffect,useRef,useState} from 'react'
import {archive,answerIndex,collection,dayLabel,dayNumber,entry,grade,matches,parseAnswers,score,source,storageKey,topics} from '../lib/hadith.mjs'
import {SITE_ORIGIN} from '../lib/siteInfo.mjs'

function useDay(){
  const [day,setDay]=useState(()=>dayNumber())
  useEffect(()=>{
    const sync=()=>setDay(dayNumber())
    const timer=setInterval(sync,15000)
    window.addEventListener('focus',sync)
    document.addEventListener('visibilitychange',sync)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync)}
  },[])
  return day
}
function Icon({name}){
  const paths={
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    copy:'M9 9h12v12H9zM5 15H3V3h12v2',
    share:'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
    star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
    calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 11h18m-14 5h3'
  }
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
export function HadithCard({lang,onNavigate}){
  const h=entry(useDay()), ar=lang==='ar'
  return <a href="/hadith" className="hd-card" onClick={e=>{
    if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onNavigate()}
  }}>
    <span><Icon name="book"/>{ar?'حديث اليوم':'Hadith of the Day'}<b>{ar?'←':'→'}</b></span>
    <strong>{ar?h.arabic:h.meaning}</strong>
    <small>{collection[lang]} · {h.id} · {ar?'شرح وسؤال':'Reflection & quiz'}</small>
  </a>
}

function Quiz({day,h,lang}){
  const t=(a,e)=>lang==='ar'?a:e
  const [answers,setAnswers]=useState({})
  const [temporary,setTemporary]=useState(false)
  useEffect(()=>{
    function load(){
      try{setAnswers(parseAnswers(localStorage.getItem(storageKey)))}catch{setTemporary(true)}
    }
    load()
    const sync=e=>{if(!e.key||e.key===storageKey)load()}
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[])
  const index=answerIndex(h), choice=answers[day], done=choice!==undefined
  const {streak,points}=score(answers,day)
  function choose(i){
    if(done||dayNumber()!==day)return
    let latest=answers
    try{
      latest={...answers,...parseAnswers(localStorage.getItem(storageKey))}
      if(latest[day]===undefined){
        latest={...latest,[day]:i}
        localStorage.setItem(storageKey,JSON.stringify(latest))
      }
    }catch{latest={...latest,[day]:i};setTemporary(true)}
    setAnswers(latest)
  }
  return <section className="hd-box hd-quiz">
    <div className="hd-row"><h2>{t('سؤال اليوم','Daily quiz')}</h2>
      <span className="hd-score"><Icon name="star"/>{points} {t('نقطة','pts')} · {t('أيام متتالية','Streak')} {streak}</span>
    </div>
    <p>{h.question[lang]}</p>
    <div className="hd-options">{[0,1].map(i=>
      <button key={i} disabled={done} className={done?(i===index?'right':'wrong'):''} onClick={()=>choose(i)}>
        {done?(i===index?'✓ ':'× '):''}{(i===index?h.answer:h.foil)[lang]}
      </button>)}</div>
    <div role="status">{done&&<p>{choice===index?t('إجابة صحيحة! حصلت على ١٠ نقاط.','Correct! You earned 10 points.'):t('الإجابة الصحيحة هي ','Correct answer — ')+h.answer[lang]} {t('سؤال جديد غدًا.','Next question tomorrow.')}</p>}</div>
    <small>{temporary?t('تعذّر الحفظ في المتصفح. ستفقد النتيجة عند المغادرة.','Browser storage unavailable. Your result is temporary.'):t('محاولة واحدة يوميًا. كل إجابة صحيحة تضيف ١٠ نقاط وتواصل سلسلة الأيام. يُحفظ التقدم في هذا المتصفح.','One try per day. A correct answer adds 10 points and continues your streak. Progress stays in this browser.')}</small>
  </section>
}

function Share({h,lang}){
  const ar=lang==='ar'
  const [status,setStatus]=useState('')
  const url=SITE_ORIGIN+'/hadith#bukhari-'+h.id
  const citation=collection[lang]+' '+h.id+' · '+h.section[lang]+' · '+grade[lang]+' · '+h.narrator[lang]
  const text=[ar?'من حديث النبي ﷺ':'Hadith excerpt · English meaning',h.arabic,ar?'':h.meaning,citation,source(h)].filter(Boolean).join('\n')
  const copy=async()=>{
    try{await navigator.clipboard.writeText(text+'\n'+url);setStatus('copied')}
    catch{setStatus('manual')}
  }
  async function share(){
    if(navigator.share){
      try{await navigator.share({title:citation,text,url});return}
      catch(e){if(e.name==='AbortError')return}
    }
    await copy()
  }
  return <>
    <div className="hd-tools"><button onClick={copy}><Icon name="copy"/>{ar?'نسخ':'Copy'}</button>
      <button onClick={share}><Icon name="share"/>{ar?'مشاركة':'Share'}</button></div>
    <div role="status">{status==='copied'&&(ar?'تم النسخ مع المصدر':'Copied with source')}</div>
    {status==='manual'&&<label>{ar?'انسخ النص التالي يدويًا':'Copy this text manually'}<textarea onFocus={e=>e.currentTarget.select()} readOnly value={text+'\n'+url}/></label>}
  </>
}

export default function Hadith({lang}){
  const ar=lang==='ar',t=(a,e)=>ar?a:e
  const today=useDay(),days=archive(today)
  const [selected,select]=useState(null)
  const [query,search]=useState(''),[filter,setFilter]=useState('')
  const top=useRef(null),list=useRef(null)
  useEffect(()=>{
    function readHash(){
      const hash=location.hash
      select(archive(today).find(d=>hash==='#bukhari-'+entry(d).id)??null)
    }
    readHash()
    window.addEventListener('hashchange',readHash)
    return ()=>window.removeEventListener('hashchange',readHash)
  },[today])
  const day=selected??today,h=entry(day)
  const results=days.filter(d=>matches(entry(d),query,filter))
  function go(d){
    select(d)
    if(location.pathname==='/hadith')history.replaceState(history.state,'',location.pathname+location.search+(d===null?'':'#bukhari-'+entry(d).id))
    top.current?.focus({preventScroll:true})
    top.current?.scrollIntoView({block:'start'})
  }
  return <div className="hd-page" dir={ar?'rtl':'ltr'} lang={lang}>
    <header className="hd-row">
      <div><div className="hd-date">{dayLabel(day,lang)}</div>
        <h1 ref={top} tabIndex={-1}>{day===today?t('حديث اليوم','Hadith of the Day'):t('من الأرشيف','From the archive')}</h1></div>
      <button onClick={()=>day===today?list.current?.focus():go(null)}><Icon name="calendar"/>{day===today?t('الأرشيف','Archive'):t('حديث اليوم','Today')}</button>
    </header>
    <div className="hd-layout">
      <article className="hd-reading">
        <div className="hd-topic">{topics[h.topic][lang]}</div>
        <div className="hd-by">{t('من حديث النبي ﷺ برواية ','Prophetic hadith narrated by ')}{h.narrator[lang]}</div>
        <blockquote lang="ar" dir="rtl">{h.arabic}</blockquote>
        {!ar&&<p className="hd-meaning"><small>English meaning</small>{h.meaning}</p>}
        <div className="hd-cite"><a href={source(h)} target="_blank" rel="noopener noreferrer">{collection[lang]} {h.id} ↗</a>
          <div>{h.section[lang]} · {t('كتاب','Book')} {h.book} · {t('الدرجة','Grade')} {grade[lang]}</div>
        </div>
        <Share key={h.id+lang} h={h} lang={lang}/>
      </article>
      <div className="hd-side">
        <section className="hd-box hd-reflect">
          <h2>{t('المعنى ببساطة','In simple words')}</h2><p>{h.note[lang]}</p>
          <h2>{t('خطوة عملية','Put it into practice')}</h2><p>{h.action[lang]}</p>
        </section>
        {day===today?<Quiz day={day} h={h} lang={lang}/>:<button className="hd-return" onClick={()=>go(null)}>{t('العودة لسؤال اليوم','Back to today’s quiz')}</button>}
      </div>
    </div>
    <p className="hd-disclaimer">{t('مختارات من صحيح البخاري، بعضها مقتطف من رواية أطول. الدرجة بحسب الكتاب. يفتح رقم الحديث الرواية على Sunnah.com. الترجمة والشرح والتطبيق للتعلّم وليست فتوى.','Selections from Sahih al-Bukhari include excerpts. The grade follows the collection. Open the number for the full narration on Sunnah.com. English meanings, notes and activities are for learning, not a fatwa.')}</p>
    <section className="hd-archive">
      <h2 ref={list} tabIndex={-1}>{t('أرشيف الأحاديث','Hadith archive')}</h2>
      <div className="hd-filters">
        <label><Icon name="search"/><input type="search" aria-label={t('بحث في الأرشيف','Search archive')} placeholder={t('ابحث بكلمة أو راوٍ أو رقم','Keyword, narrator or number')} value={query} onChange={e=>search(e.target.value)}/></label>
        <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label={t('الموضوع','Topic')}>
          <option value="">{t('كل الموضوعات','All topics')}</option>
          {Object.entries(topics).map(([key,value])=><option key={key} value={key}>{value[lang]}</option>)}
        </select>
      </div>
      <small aria-live="polite">{t('النتائج من آخر ٣٩ يومًا','Results from the previous 39 days')} · {results.length}</small>
      {!results.length&&<p>{t('لا توجد نتائج. جرّب كلمة أخرى.','No matches. Try another keyword.')}</p>}
      <div className="hd-list">{results.map(d=>{
        const item=entry(d)
        return <button key={d} aria-current={d===day?'true':undefined} onClick={()=>go(d)}>
          <small>{dayLabel(d,lang)} · {topics[item.topic][lang]}</small>
          <span>{ar?item.arabic:item.meaning}</span>
          <b>{collection[lang]} {item.id} {ar?'←':'→'}</b>
        </button>
      })}</div>
    </section>
  </div>
}
