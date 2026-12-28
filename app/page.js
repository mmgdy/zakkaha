'use client'
import {usePrayerAlerts} from './PrayerAlerts'
import {RECITERS,surahStream} from '../lib/reciters'
import React, { useState, useEffect, useRef } from 'react'
import { t } from '../lib/i18n'
import { FOCUS_AREAS, CHALLENGES_DATA, BADGES_DATA, JOURNAL_PROMPTS, getLevelInfo, todayStr, yesterdayStr, fmtDate, SITE_URL } from '../lib/constants'
import { ADHKAR_CATEGORIES, ADHKAR, DAILY_VERSES } from '../lib/adhkar'
import { JUZZ, KHATMA_GOALS } from '../lib/quran'
import { SURAHS, audioUrl, textUrl } from '../lib/surahs'

// The mobile entry point supplies an offline reader and a restricted HTTPS client.
const mobileDevice=()=>typeof window==='undefined'?null:window.zkDevice
function appFetch(path,options){
  const device=mobileDevice()
  return device?device.api(path,options):fetch(path,options)
}

// ── STORAGE ──────────────────────────────────────────────────────────────────
const S = {
  get: k => { try { const v=localStorage.getItem(k); return v?JSON.parse(v):null } catch{ return null } },
  set: (k,v) => { try { localStorage.setItem(k,JSON.stringify(v)) } catch{} },
}

// ── ISLAMIC CALENDAR ENGINE ────────────────────────────────────────────────
const IslamicCal = {
  // Gregorian to Julian Day Number
  toJD: (y,m,d) => {
    if (m<=2){y--;m+=12}
    const A=Math.floor(y/100), B=2-A+Math.floor(A/4)
    return Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+B-1524.5
  },
  // Julian Day to Islamic date
  jdToHijri: jd => {
    jd=Math.floor(jd)+0.5
    const z=jd-1948439.5
    const a=Math.floor((z-0.25)/10631)
    const b=z-0.25-10631*a
    const c=Math.floor((b+0.5166)/354.3671)
    const d=Math.floor(b+0.5166-354.3671*c)
    const j=Math.floor((d+0.5)/29.5)+1
    const day=Math.floor(d+0.5-29.5*Math.floor((d+0.5)/29.5))+1
    const month=j>12?j-12:j
    const year=30*a+(j>12?c+1:c)+(j>12?0:0)
    return { year, month, day }
  },
  // Get current Hijri date
  today: () => {
    const now=new Date()
    const jd=IslamicCal.toJD(now.getFullYear(),now.getMonth()+1,now.getDate())
    return IslamicCal.jdToHijri(jd)
  },
  // Days until next Ramadan (month 9)
  daysUntilRamadan: () => {
    const h=IslamicCal.today()
    let months
    if (h.month < 9) months=9-h.month
    else if (h.month===9) return 0
    else months=12-h.month+9
    return months*29+(29-h.day) // approximate
  },
  // Is today Monday (1) or Thursday (4)?
  isFastingDay: () => { const d=new Date().getDay(); return d===1||d===4 },
  // Day name
  dayName: (lang) => {
    const days=lang==='ar'
      ?['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت']
      :['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
    return days[new Date().getDay()]
  },
  HIJRI_MONTHS_AR: ['محرم','صفر','ربيع الأول','ربيع الثاني','جمادى الأولى','جمادى الثانية','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'],
  HIJRI_MONTHS_EN: ['Muharram','Safar','Rabi al-Awwal','Rabi al-Thani','Jumada al-Awwal','Jumada al-Thani','Rajab','Shaban','Ramadan','Shawwal','Dhu al-Qidah','Dhu al-Hijjah'],
}

// ── SERVICE WORKER + PWA ───────────────────────────────────────────────────
function speakReminder(preview = false, onError = () => {}) {
  if (!preview && S.get('zk:spokenReminder') === false) return
  try {
    const synth = window.speechSynthesis
    if (!synth || !window.SpeechSynthesisUtterance) return onError()
    if (synth.speaking || synth.pending) return
    const voices = synth.getVoices()
    const arabic = voices.filter(v => /^ar([-_]|$)/i.test(v.lang))
    if (voices.length && !arabic.length) return onError()
    const phrase = new SpeechSynthesisUtterance('صَلِّ عَلَى مُحَمَّد')
    const voice = arabic.find(v => v.lang === 'ar-EG') || arabic[0]
    if (voice) phrase.voice = voice
    phrase.lang = voice?.lang || 'ar-EG'
    phrase.rate = 0.9
    phrase.onerror = onError
    synth.speak(phrase)
  } catch { onError() }
}

const PWA = {
  registerSW: async () => {
    if (typeof window==='undefined'||!('serviceWorker' in navigator)) return null
    try {
      const reg = await navigator.serviceWorker.register('/sw.js',{scope:'/'})
      return reg
    } catch(e) { console.warn('SW register failed',e); return null }
  },
  requestNotifications: async () => {
    if (typeof window==='undefined'||!('Notification' in window)) return 'unsupported'
    if (Notification.permission==='granted') return 'granted'
    if (Notification.permission==='denied') return 'denied'
    return await Notification.requestPermission()
  },
  // Prefetch all 114 surahs for offline use
  prefetchQuran: async (onProgress) => {
    const reg = await navigator.serviceWorker.ready
    if (!reg?.active) return
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data?.type==='QURAN_PROGRESS' && onProgress) onProgress(e.data.done, e.data.total)
    }, { once: false })
    reg.active.postMessage({ type: 'PREFETCH_QURAN' })
  },
  // Show a notification immediately via SW (works on iOS PWA + Android)
  showNotif: async (title, body, tag, url) => {
    if (typeof window === 'undefined') return
    if (tag !== "enable" && !tag?.endsWith("-adhan")) speakReminder()
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, rej) => setTimeout(() => rej(), 3000))
      ])
      if (reg?.showNotification) {
        await reg.showNotification(title, {
          body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
          tag: tag || 'zakkaha', vibrate: [200,100,200],
          data: { url: url || '/' }, requireInteraction: false,
          silent: false, renotify: true,
        })
        return true
      }
    } catch {}
    // Fallback: direct Notification API (desktop browsers)
    try { new Notification(title, { body, icon:'/icons/icon-192.png', tag:tag||'zakkaha', silent:false, renotify:true }) } catch {}
    return false
  },
  // Schedule a local notification — timers live in page thread
  scheduleNotif: async (id, delayMs, title, body, tag, url) => {
    if (typeof window === 'undefined' || Notification.permission !== 'granted') return
    if (!PWA._timers) PWA._timers = {}
    if (PWA._timers[id]) clearTimeout(PWA._timers[id])
    PWA._timers[id] = setTimeout(() => PWA.showNotif(title, body, tag, url), delayMs)
  },
}

// ── NOTIFICATION SCHEDULER ────────────────────────────────────────────────
// Fetches AI-generated messages, then schedules via service worker

async function fetchNotifMsg(type, lang, userName, streak, extra='') {
  try {
    const res = await appFetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, lang, userName, streak, extra }),
    })
    const d = await res.json()
    return d.message || null
  } catch { return null }
}

const NOTIF_FALLBACKS = {
  ar: {
    fajr:    n=>`${n}، الفجر ينادي 🌅 الصلاة خير من النوم — أجب النداء`,
    dhuhr:   n=>`الدنيا تصمت لحظة يا ${n} 🤲 صلِّ ظهرك الآن`,
    asr:     n=>`${n}، العصر يمر كالبرق ⏰ لا تفوّت شهادة الملائكة`,
    maghrib: n=>`${n}، الشمس تودّع بطاعة 🌅 ماذا ستقول لربك الآن؟`,
    isha:    n=>`${n}، لا تنم قبل أن تختم يومك مع الله 🌙 صلِّ عشاءك`,
    adhkar_m:n=>`${n}، لسانك الرطب بذكر الله حصنك اليوم 📿 الأذكار الآن`,
    adhkar_e:n=>`${n}، المساء يطوي النهار 🌙 اختمه بذكر الله`,
    streak:  (n,s)=>`${n}، ${s} يوم من الثبات 🔥 لا تُعطِ الشيطان ما يريد`,
    jummah:  n=>`${n}، غداً الجمعة 🕌 فيها ساعة لا تُرد الدعوة — استعد`,
    general: n=>`${n}، كل خطوة في طريق الله تُكتب ولا تضيع 🌿 استمر`,
  },
  en: {
    fajr:    n=>`${n}, Fajr calls 🌅 Prayer is better than sleep — answer it`,
    dhuhr:   n=>`The world can wait, ${n} 🤲 Pray your Dhuhr now`,
    asr:     n=>`${n}, Asr passes like lightning ⏰ Don't miss the angels' testimony`,
    maghrib: n=>`${n}, the sun bows to its Lord 🌅 What will you say to Allah?`,
    isha:    n=>`${n}, don't sleep before sealing this day with Allah 🌙 Pray Isha`,
    adhkar_m:n=>`${n}, your morning adhkar is your shield today 📿 Do it now`,
    adhkar_e:n=>`Evening ${n} — seal the day with dhikr 🌙`,
    streak:  (n,s)=>`${n}, ${s} days strong 🔥 Don't let Shaytan win today`,
    jummah:  n=>`Tomorrow is Jummah ${n} 🕌 An hour where no dua is rejected`,
    general: n=>`${n}, every step toward Allah is written and never wasted 🌿`,
  }
}

async function getNotifMsg(type, lang, name, streak) {
  // Try AI-generated message first (non-blocking, 4s timeout)
  try {
    const ctrl = new AbortController()
    const tid  = setTimeout(() => ctrl.abort(), 4000)
    const res  = await appFetch('/api/notify', {
      method: 'POST', signal: ctrl.signal,
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({type, lang, userName: name, streak}),
    })
    clearTimeout(tid)
    const d = await res.json()
    if (d.message) return d.message
  } catch {}
  // Fallback to built-in messages (always works)
  const msgs = NOTIF_FALLBACKS[lang] || NOTIF_FALLBACKS.en
  const fn   = msgs[type] || msgs.general
  return fn(name, streak)
}

function scheduleAllNotifications(lang, user) {
  if (typeof window === 'undefined') return
  if (Notification.permission !== 'granted') return

  const now    = new Date()
  const ar     = lang === 'ar'
  const name   = user?.name || (ar ? 'أخي' : 'friend')
  const streak = user?.streak || 0

  function msUntilHour(h) {
    const t = new Date(now)
    t.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0)
    let diff = t - now
    if (diff <= 0) { t.setDate(t.getDate() + 1); diff = t - now }
    return Math.max(diff, 5000)
  }

  const day = now.getDay()

  // ── Show INSTANT notification on enable / page load ──────────────────────
  // (so user knows notifications work immediately)
  const INSTANT_MSG = ar
    ? `أهلاً ${name} 🌿 الإشعارات مفعّلة — ستصلك تذكيرات الصلاة والأذكار في وقتها`
    : `Welcome ${name} 🌿 Notifications enabled — you'll receive prayer & adhkar reminders`
  PWA.showNotif(
    ar ? '✓ زكّاها — الإشعارات مفعّلة' : '✓ Zakkaha — Notifications enabled',
    INSTANT_MSG, 'enable', '/?tab=adhkar'
  )

  const msgs = NOTIF_FALLBACKS[lang] || NOTIF_FALLBACKS.en


  // Adhkar reminders
  PWA.scheduleNotif('adhkar_m', msUntilHour(6.5),  ar?'📿 أذكار الصباح':'📿 Morning Adhkar', msgs.adhkar_m(name), 'adhkar_m', '/?tab=adhkar')
  PWA.scheduleNotif('adhkar_e', msUntilHour(17.5), ar?'🌙 أذكار المساء':'🌙 Evening Adhkar', msgs.adhkar_e(name), 'adhkar_e', '/?tab=adhkar')

  // Streak reminder at 9 PM if not checked in
  if (!S.get('zk:checkin-' + now.toDateString())) {
    PWA.scheduleNotif('streak', msUntilHour(21), ar?'🔥 لا تكسر سلسلتك':'🔥 Protect Your Streak', msgs.streak(name, streak), 'streak', '/?tab=home')
  }

  // Jummah reminder Thursday evening
  if (day === 4) PWA.scheduleNotif('jummah', msUntilHour(21), ar?'🕌 تذكير الجمعة':'🕌 Jummah Tomorrow', msgs.jummah(name), 'jummah', '/?tab=adhkar')

  // ── Salawat every 15 min for next 2 hours (8 notifications — they survive page reload window) ──
  const salawatPhrases = [
    ar?'اللهم صلِّ على محمد وعلى آل محمد 🌿':'O Allah, send blessings upon Muhammad ﷺ 🌿',
    ar?'صلوا على النبي ﷺ — صلاة تُنير قلبك 💚':'Salawat upon the Prophet ﷺ — it illuminates your heart 💚',
    ar?'اللهم صلِّ وسلِّم وبارك على نبينا محمد ✨':'Peace and blessings upon our Prophet Muhammad ✨',
    ar?'من صلّى عليّ مرةً صلى الله عليه عشراً 🤍':'Whoever prays upon me once, Allah prays upon him ten times 🤍',
    ar?'صلى الله على محمد — ردّدها الآن 🌙':'Allah sends blessings upon Muhammad — say it now 🌙',
    ar?'اللهم صلِّ على محمد وأنعم علينا بحبّه 💫':'O Allah, bless Muhammad and grant us his love 💫',
    ar?'دقيقة من وقتك للصلاة على خير الخلق ﷺ 🌿':'One minute for blessings upon the best of creation ﷺ 🌿',
    ar?'الصلاة على النبي نور في الدنيا وشفاعة في الآخرة 🕌':'Salawat is light in this world and intercession in the next 🕌',
  ]
  for (let i = 1; i <= 8; i++) {
    PWA.scheduleNotif(
      `salawat-${i}`, i * 15 * 60 * 1000,
      ar?'💚 الصلاة على النبي ﷺ':'💚 Salawat upon the Prophet ﷺ',
      salawatPhrases[(i-1) % salawatPhrases.length],
      'salawat', '/?tab=adhkar'
    )
  }

  S.set('zk:notif-scheduled', new Date().toDateString())


}

// ── ICONS ─────────────────────────────────────────────────────────────────────
const Ic = ({d,s=22,fill='none',sw=1.75}) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <path d={d}/>
  </svg>
)
const IcHome  = ({s=22}) => <Ic s={s} d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10"/>
const IcBook  = ({s=22}) => <Ic s={s} d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z"/>
const IcStar  = ({s=22}) => <Ic s={s} d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="currentColor" sw={0}/>
const IcZap   = ({s=22}) => <Ic s={s} d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
const IcMsg   = ({s=22}) => <Ic s={s} d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
const IcUser  = ({s=22}) => <Ic s={s} d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/>
const IcSend  = ({s=18}) => <Ic s={s} d="M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z"/>
const IcCheck = ({s=20}) => <Ic s={s} d="M20 6L9 17l-5-5"/>
const IcChev  = ({s=16,left}) => <Ic s={s} d={left?"M15 18l-6-6 6-6":"M9 18l6-6-6-6"}/>
const IcGlobe = ({s=18}) => <Ic s={s} d="M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2z M2 12h20 M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
const IcHeart = ({s=18}) => <Ic s={s} d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="currentColor" sw={0}/>
const IcShare = ({s=18}) => <Ic s={s} d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8 M16 6l-4-4-4 4 M12 2v13"/>
const IcCopy  = ({s=16}) => <Ic s={s} d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2 M9 2h6v4H9z"/>
const IcArrow = ({s=20,left}) => <Ic s={s} d={left?"M19 12H5 M12 19l-7-7 7-7":"M5 12h14 M12 5l7 7-7 7"}/>
const IcReset = ({s=16}) => <Ic s={s} d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5"/>

// ── DECORATIVE ────────────────────────────────────────────────────────────────
const GeomBg = () => (
  <svg style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',opacity:.055}} viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice">
    <defs>
      <pattern id="gp" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M20 0L40 20L20 40L0 20Z" fill="none" stroke="var(--accent)" strokeWidth=".5"/>
        <circle cx="20" cy="20" r="2.5" fill="none" stroke="var(--accent)" strokeWidth=".5"/>
        <line x1="0" y1="0" x2="40" y2="40" stroke="var(--accent)" strokeWidth=".3"/>
        <line x1="40" y1="0" x2="0" y2="40" stroke="var(--accent)" strokeWidth=".3"/>
      </pattern>
    </defs>
    <rect width="400" height="200" fill="url(#gp)"/>
  </svg>
)

// ── TOAST ─────────────────────────────────────────────────────────────────────
const Toast = ({msg}) => (
  <div style={{position:'fixed',top:20,left:'50%',transform:'translateX(-50%)',background:'var(--surface)',border:'1px solid var(--accent)',borderRadius:8,padding:'11px 22px',color:'var(--ink)',fontSize:14,zIndex:9999,whiteSpace:'nowrap',boxShadow:'0 8px 32px rgba(0,0,0,.6)',fontFamily:'var(--ui)',animation:'toastIn .35s ease forwards'}}>
    {msg}
  </div>
)

// ── OVERLAY ───────────────────────────────────────────────────────────────────
const Overlay = ({children,onClose}) => (
  <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.88)',zIndex:900,display:'flex',alignItems:'flex-end',padding:'0 12px'}} onClick={onClose}>
    <div style={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:'16px 16px 0 0',padding:'26px 22px 38px',width:'100%',maxWidth:520,margin:'0 auto',maxHeight:'92vh',overflowY:'auto'}}
      onClick={e=>e.stopPropagation()}>
      {children}
    </div>
  </div>
)

// ── PROGRESS BAR ──────────────────────────────────────────────────────────────
const ProgBar = ({pct,color='var(--accent)',h=6}) => (
  <div style={{background:'var(--line)',borderRadius:4,height:h,overflow:'hidden'}}>
    <div style={{height:'100%',borderRadius:4,background:color,width:`${Math.min(pct,100)}%`,transition:'width .5s ease'}}/>
  </div>
)

// ── CARD ──────────────────────────────────────────────────────────────────────
const Card = ({children,style={},onClick}) => (
  <div className="zk-card" onClick={onClick} role={onClick?'button':undefined} tabIndex={onClick?0:undefined}
    onKeyDown={onClick?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onClick()}}:undefined} style={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:12,padding:18,...style}}>
    {children}
  </div>
)

// ── ONBOARDING ────────────────────────────────────────────────────────────────
function Onboarding({lang,setLang,onComplete}) {
  const [step,setStep] = useState(0)
  const [name,setName] = useState('')
  const [focus,setFocus] = useState(null)
  const rtl = lang==='ar'
  const canGo = step===0||(step===1&&name.trim().length>1)||(step===2&&!!focus)

  return (
    <div className="zk-shell welcome" dir={rtl?'rtl':'ltr'} style={{alignItems:'center',justifyContent:'center',padding:'20px 16px'}}>
      <style>{`
        .ob-inp{background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--ink);padding:14px 18px;border-radius:6px;font-size:17px;width:100%;font-family:Georgia,serif;outline:none;transition:border .2s}
        .ob-inp:focus{border-color:var(--accent)}
        .ob-inp::placeholder{color:var(--muted)}
        .ob-fb{border:1px solid var(--line);background:var(--surface);border-radius:8px;padding:14px;cursor:pointer;transition:all .2s;width:100%;text-align:${rtl?'right':'left'}}
        .ob-fb:hover{border-color:rgba(var(--tint),.5)}
        .ob-sel{border-color:var(--accent)!important;background:rgba(var(--tint),.08)!important}
      `}</style>

      <div className="welcome-box" style={{width:'100%',maxWidth:460,background:'var(--base)',borderRadius:16,border:'1px solid var(--line)',overflow:'hidden',boxShadow:'0 32px 80px rgba(0,0,0,.6)'}}>
        {/* Lang toggle */}
        <div style={{padding:'16px 20px 0',display:'flex',justifyContent:rtl?'flex-start':'flex-end'}}>
          <button onClick={()=>setLang(lang==='en'?'ar':'en')} style={{background:'rgba(var(--tint),.1)',border:'1px solid rgba(var(--tint),.25)',color:'var(--accent)',borderRadius:20,padding:'5px 12px',fontSize:11,cursor:'pointer',fontFamily:'var(--ui)',display:'flex',alignItems:'center',gap:5}}>
            <IcGlobe s={12}/> {t(lang,'lang_btn')}
          </button>
        </div>

        <div className="welcome-art"><b>زكّاها</b><span>ZAKKAHA</span></div>
        {/* Steps */}
        <div style={{display:'flex',justifyContent:'center',gap:8,padding:'6px 0'}}>
          {[0,1,2].map(i=><div key={i} style={{width:i===step?22:7,height:7,borderRadius:4,background:i<=step?'var(--accent)':'var(--line)',transition:'all .3s'}}/>)}
        </div>

        {/* Content */}
        <div style={{padding:'22px 28px',minHeight:280}} key={step} className="zu">
          {step===0&&(
            <div className="intro">
              <h1>{rtl?'وقتٌ لك، كل يوم':'A moment for you, every day'}</h1>
              <p>{rtl?'تابع صلاتك، وارجع لآخر آية قرأتها، وخُد لحظة مع أذكارك. ابدأ باللي يناسب يومك.':'Find your next prayer, pick up your Quran reading, or take a quiet moment for dhikr.'}</p>
              <blockquote lang="ar" dir="rtl">قَدْ أَفْلَحَ مَن زَكَّىٰهَا</blockquote>
              <small>{rtl?'الشمس · ٩':'Ash-Shams · 91:9'}</small>
            </div>
          )}
          {step===1&&(
            <>
              <div style={{color:'var(--accent)',fontSize:11,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:10}}>{t(lang,'ob_step1')}</div>
              <h2 style={{color:'var(--ink)',fontSize:24,marginBottom:8}}>{t(lang,'ob_name_title')}</h2>
              <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',marginBottom:22}}>{t(lang,'ob_name_sub')}</p>
              <input className="ob-inp" maxLength={36} value={name} onChange={e=>setName(e.target.value)} placeholder={t(lang,'ob_name_ph')} autoFocus
                onKeyDown={e=>e.key==='Enter'&&name.trim().length>1&&setStep(2)} dir={rtl?'rtl':'ltr'}/>
            </>
          )}
          {step===2&&(
            <>
              <div style={{color:'var(--accent)',fontSize:11,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:10}}>{t(lang,'ob_step2')}</div>
              <h2 style={{color:'var(--ink)',fontSize:24,marginBottom:8}}>{t(lang,'ob_focus_title')}</h2>
              <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',marginBottom:16}}>{t(lang,'ob_focus_sub')}</p>
              <div style={{display:'flex',flexDirection:'column',gap:9}}>
                {FOCUS_AREAS.map(f=>(
                  <button key={f.id} className={`ob-fb ${focus===f.id?'ob-sel':''}`} onClick={()=>setFocus(f.id)}>
                    <div style={{display:'flex',alignItems:'center',gap:12}}>
                      <span style={{fontSize:22}}>{f.emoji}</span>
                      <div>
                        <div style={{color:'var(--ink)',fontSize:14,marginBottom:1}}>{f.label}</div>
                        <div style={{color:'var(--muted)',fontSize:12}}>{f.arabic}</div>
                      </div>
                      {focus===f.id&&<span style={{marginLeft:'auto',color:'var(--accent)',fontSize:16}}>✓</span>}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="welcome-actions" style={{padding:'0 28px 32px'}}>
          <button onClick={()=>step<2?setStep(s=>s+1):onComplete(name.trim(),focus)}
            disabled={!canGo}
            style={{width:'100%',padding:17,background:canGo?'var(--accent)':'var(--line)',color:canGo?'var(--base)':'var(--muted)',border:'none',borderRadius:8,fontSize:15,fontFamily:'Georgia,serif',cursor:canGo?'pointer':'not-allowed',transition:'all .3s',fontWeight:600}}>
            {step===0?(rtl?'ابدأ الآن':'Get started'):step===1?t(lang,'ob_btn1'):t(lang,'ob_btn2')}
          </button>
          <button className="quiet" onClick={()=>step?setStep(step-1):onComplete(rtl?'صديقي':'friend','mindfulness')}>{step?(rtl?'رجوع':'Back'):(rtl?'تصفّح كضيف':'Explore as a guest')}</button>
        </div>
      </div>
    </div>
  )
}

// ── HOME TAB ──────────────────────────────────────────────────────────────────

async function fetchDorar(keyword, limit = 10) {
  try {
    const res = await appFetch('/api/hadith?search=1&q='+encodeURIComponent(keyword))
    if (res.ok) return (await res.json()).slice(0,limit)
  } catch {}
  if(mobileDevice())return null
  // Older public endpoint for installations without a token.

  return new Promise((resolve) => {
    if (!keyword || typeof window === 'undefined') { resolve(null); return }
    const cbName = 'dorarCb_' + Date.now()
    const script = document.createElement('script')
    const cleanup = () => { try { document.head.removeChild(script) } catch {} delete window[cbName] }
    const timer = setTimeout(() => { cleanup(); resolve(null) }, 7000)
    window[cbName] = (data) => {
      clearTimeout(timer); cleanup()
      if (!Array.isArray(data?.ahadith)) return resolve(null)
      const raw = data.ahadith.slice(0, limit)
      resolve(raw.map(h => ({
        id:       h.id       || '',
        text:     (h.th || h.matn || '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim(),
        narrator: h.rawi     || '',
        grade:    h.shor     || '',
        source:   h.referance || h.takhrij || '',
        dorarUrl: `https://dorar.net/hadith/search?skey=${encodeURIComponent(keyword)}`,
      })).filter(h => h.text.length > 15))
    }
    script.src = `https://dorar.net/dorar_api.json?skey=${encodeURIComponent(keyword)}&callback=${cbName}`
    script.onerror = () => { clearTimeout(timer); cleanup(); resolve(null) }
    document.head.appendChild(script)
  })
}

function HomeTab({prayerPanel,upcoming,resume,user,lang,logs,journals,challenges,badges,checkInDone,doCheckIn,setTab,setJournalView,setJournalPrompt,khatma,hijriToday}) {
  const lv=getLevelInfo(user.xp), rtl=lang==='ar'
  const xpPct=Math.min((user.xp/lv.next)*100,100)
  const fa=FOCUS_AREAS.find(f=>f.id===user.focusArea)||FOCUS_AREAS[0]
  const verse=DAILY_VERSES[new Date().getDay()%DAILY_VERSES.length]

  // ── Daily Hadith from Dorar — called client-side directly ───────────────
  const [dailyHadith,  setDailyHadith]  = useState(null)
  const [hadithCheckerOpen, setHadithCheckerOpen] = useState(false)
  const [verifyText,   setVerifyText]   = useState('')
  const [verifyResult, setVerifyResult] = useState(null)
  const [verifyLoading,setVerifyLoading]= useState(false)

  const FOCUS_KW = {patience:'الصبر',discipline:'المداومة',gratitude:'الشكر',anger:'كظم الغيظ',mindfulness:'التفكر'}

  useEffect(() => {
    const cacheKey = `zk:dailyhadith-${user.focusArea}-${new Date().toDateString()}`
    const cached = S.get(cacheKey)
    if (cached) { setDailyHadith(cached); return }
    const kw = FOCUS_KW[user.focusArea] || 'الإخلاص'
    fetchDorar(kw, 3).then(list => {
      if (list?.length) {
        const h = list[new Date().getDay() % list.length]
        setDailyHadith(h); S.set(cacheKey, h)
      }
    })
  }, [user.focusArea])

  async function verifyHadith() {
    if (!verifyText.trim()) return
    setVerifyLoading(true)
    setVerifyResult(null)
    setVerifyResult((await fetchDorar(verifyText.trim())) ?? false)
    setVerifyLoading(false)
  }

  const last=S.get('zk:lastread')
  const lastN=S.get('zk:lastayah')?.[last?.n]
  const morning=new Date().getHours()<12
  const date=new Date().toLocaleDateString(rtl?'ar-EG':'en',{weekday:'long',month:'long',day:'numeric'})
  const openPrayers=()=>{
    const box=document.getElementById('prayer-panel')
    if(box){box.open=true;box.scrollIntoView({block:'start'})}
  }
  return (
    <div className="zk-page dashboard" dir={rtl?'rtl':'ltr'}>
      <header className="day-heading">
        <div>
          <p>{date}{hijriToday&&<span> · {hijriToday.day} {rtl?IslamicCal.HIJRI_MONTHS_AR[hijriToday.month-1]:IslamicCal.HIJRI_MONTHS_EN[hijriToday.month-1]}</span>}</p>
          <h1>{rtl?(morning?'صباح الخير، ':'مساء الخير، '):(morning?'Good morning, ':'Good evening, ')}{user.name}</h1>
        </div>
        <button className="avatar" aria-label={t(lang,'profile')} onClick={()=>setTab('profile')}>{Array.from(user.name)[0]}</button>
      </header>
      <section className="horizon">
        <div className="horizon-art"/>
        <div className="prayer-info">
          <span>{!upcoming?(rtl?"الصلاة والقبلة":"Prayer & Qibla"):rtl?'الصلاة القادمة':'Next prayer'}</span>
          <h2>{upcoming?upcoming.label:(rtl?'مواقيت الصلاة':'Prayer times')}</h2>
          <p>{upcoming?<><b>{upcoming.time}</b> · {upcoming.remaining}</>:(rtl?'حدّد موقعك لمعرفة المواقيت والقبلة':'Set your location for times and Qibla')}</p>
          <button onClick={openPrayers}>{upcoming?(rtl?'المواقيت والأذان':'Times & adhan'):(rtl?'ضبط المواقيت':'Set up prayer times')} <IcArrow s={17} left={rtl}/></button>
        </div>
      </section>
      {prayerPanel}
      <div className="section-heading"><h2>{rtl?'وِرد اليوم':'Today’s practice'}</h2>
        {IslamicCal.isFastingDay()&&<small>{rtl?'يوم صيام سنّة':'Sunnah fasting day'}</small>}
      </div>
      <div className="practice">
        <button onClick={()=>resume(last?.n||1)}>
          <i><IcBook s={24}/></i>
          <span>{rtl?'القرآن الكريم':'Quran'}<small>{last?(rtl?'سورة '+last.ar:last.en)+(lastN?(rtl?' · آية ':' · Verse ')+lastN:''):(rtl?'ابدأ بسورة الفاتحة':'Start Al-Fatiha')}</small></span>
          <IcArrow left={rtl} s={18}/>
        </button>
        <button onClick={()=>setTab('adhkar')}>
          <i><IcStar s={24}/></i><span>{rtl?'الأذكار':'Adhkar'}<small>{rtl?'الصباح والمساء':'Morning & evening'}</small></span>
          <IcArrow left={rtl} s={18}/>
        </button>
        <button onClick={()=>setTab('mentor')}>
          <i><IcMsg s={24}/></i><span>{rtl?'رفيقي':'Companion'}<small>{rtl?'تحدّث عن يومك':'Talk about your day'}</small></span>
          <IcArrow left={rtl} s={18}/>
        </button>
      </div>
      <div className="daily-pair">
        <section className="reflection">
          <h3>{rtl?'آية اليوم':'Verse of the day'}</h3>
          <blockquote dir="rtl" lang="ar">{verse.arabic}</blockquote>
          <small>{rtl?['الشرح ٦','الطلاق ٢','الأحزاب ٣','البقرة ١٨٦','البقرة ١٥٢','البقرة ١٥٣','آل عمران ١٣٩'][new Date().getDay()]:verse.en+' · '+verse.ref}</small>
        </section>
        <section className="progress-card">
          <div><h3>{rtl?'خطواتك':'Your progress'}</h3><small>{rtl?fa.arabic:fa.label}</small></div>
          <strong>{user.streak} {t(lang,'days')}</strong>
          <div><span>{rtl?lv.arabic:lv.name}</span><span dir="ltr">{user.xp} / {lv.next} XP</span></div>
          <ProgBar pct={xpPct} color="var(--mint)"/>
          <button disabled={checkInDone} onClick={doCheckIn}>{checkInDone?(rtl?'✓ سجّلت حضورك':'✓ Checked in'):(rtl?'تسجيل حضور اليوم':'Check in today')}</button>
        </section>
      </div>
      <div>
        {khatma&&<button className="khatma-link" onClick={()=>setTab('quran')}><IcBook/> {rtl?'تقدّم الختمة':'Khatma progress'} <b>{(khatma.completedSurahs||[]).length} / 114</b></button>}
        {/* Active challenges mini */}
        {challenges.length>0&&(
          <div style={{marginBottom:11}}>
            <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:8}}>{t(lang,'active_ch')}</div>
            {challenges.slice(0,2).map(c=>{
              const ch=CHALLENGES_DATA.find(x=>x.id===c.id); if(!ch) return null
              const pct=Math.min((c.daysDone/ch.days)*100,100), done=c.daysDone>=ch.days
              return (
                <Card key={c.id} style={{marginBottom:8,borderColor:done?'rgba(45,155,111,.25)':'var(--line)'}}>
                  <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
                    <span style={{fontSize:20}}>{ch.emoji}</span>
                    <div style={{flex:1}}>
                      <div style={{color:done?'var(--mint)':'var(--ink)',fontSize:13,marginBottom:1}}>{lang==='ar'?ch.nameAr:ch.name}</div>
                      <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)'}}>{done?t(lang,'done_badge'):t(lang,'day_of',{d:c.daysDone,t:ch.days})}</div>
                    </div>
                    {done&&<IcCheck s={16} />}
                  </div>
                  <ProgBar pct={pct} color={done?'var(--mint)':`linear-gradient(90deg,var(--mint),var(--accent))`}/>
                </Card>
              )
            })}
          </div>
        )}

        {/* Stats */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:9,marginBottom:11}} className="g3">
          {[
            {l:t(lang,'checkins'),v:user.totalCheckIns,e:'📅'},
            {l:t(lang,'journals'),v:journals.length,e:'📜'},
            {l:t(lang,'badges_s'),v:badges.length,e:'🏅'},
          ].map(s=>(
            <Card key={s.l} style={{textAlign:'center',padding:13}}>
              <div style={{fontSize:18,marginBottom:4}}>{s.e}</div>
              <div style={{color:'var(--accent)',fontSize:18,fontFamily:'Georgia,serif'}}>{s.v}</div>
              <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{s.l}</div>
            </Card>
          ))}
        </div>

        <div className="section-heading"><h2>{rtl?'من السُّنّة':'Hadith'}</h2></div>
        {/* ── حديث اليوم — Dorar Daily Hadith ── */}
        {dailyHadith && (
          <Card style={{marginBottom:11,border:'1px solid rgba(45,155,111,.2)',position:'relative',overflow:'hidden'}}>
            <div style={{position:'absolute',top:0,right:0,background:'rgba(45,155,111,.08)',padding:'3px 10px',borderRadius:'0 0 0 8px'}}>
              <span style={{color:'var(--mint)',fontSize:9,letterSpacing:2,fontFamily:'var(--ui)'}}>📿 الدرر السنية</span>
            </div>
            <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:10,marginTop:6}}>
              {rtl?`حديث اليوم — ${fa.arabic}`:`Today's Hadith — ${fa.label}`}
            </div>
            <div style={{color:'var(--ink)',fontSize:16,lineHeight:2,fontFamily:"'Amiri',Georgia,serif",direction:'rtl',textAlign:'right',marginBottom:10}}>
              {dailyHadith.text}
            </div>
            <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'flex-end',marginBottom:8}}>
              {dailyHadith.narrator&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>رواه: {dailyHadith.narrator}</span>}
              {dailyHadith.grade&&(
                <span style={{
                  color: dailyHadith.grade.includes('صحيح')?'var(--mint)':dailyHadith.grade.includes('ضعيف')?'var(--error)':'var(--accent)',
                  background: dailyHadith.grade.includes('صحيح')?'rgba(45,155,111,.12)':dailyHadith.grade.includes('ضعيف')?'rgba(224,112,80,.1)':'rgba(var(--tint),.1)',
                  fontSize:10,fontFamily:'var(--ui)',padding:'2px 8px',borderRadius:4,fontWeight:600
                }}>{dailyHadith.grade}</span>
              )}
              {dailyHadith.source&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{dailyHadith.source}</span>}
            </div>
            <a href={dailyHadith.dorarUrl||'https://dorar.net'} target="_blank" rel="noreferrer"
              style={{display:'flex',alignItems:'center',gap:5,color:'var(--mint)',fontSize:11,fontFamily:'var(--ui)',textDecoration:'none'}}>
              <IcGlobe s={12}/> {rtl?'اقرأ المزيد على الدرر السنية ←':'Read more on Dorar.net →'}
            </a>
          </Card>
        )}

        {/* ── تحقق من الحديث — Hadith Checker ── */}
        <Card style={{marginBottom:11,border:'1px solid rgba(var(--tint),.12)'}}>
          <button onClick={()=>{setHadithCheckerOpen(p=>!p);setVerifyResult(null);setVerifyText('')}}
            style={{width:'100%',background:'none',border:'none',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'space-between',padding:0}}>
            <div style={{display:'flex',alignItems:'center',gap:10}}>
              <span style={{fontSize:20}}>🔍</span>
              <div style={{textAlign:'right',direction:'rtl'}}>
                <div style={{color:'var(--ink)',fontSize:13}}>{rtl?'تحقق من صحة الحديث':'Verify Hadith Authenticity'}</div>
                <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{rtl?'الدرر السنية — محدثون موثوقون':'Dorar.net — trusted scholars'}</div>
              </div>
            </div>
            <span style={{color:'var(--muted)',fontSize:14}}>{hadithCheckerOpen?'▲':'▼'}</span>
          </button>

          {hadithCheckerOpen && (
            <div style={{marginTop:12,direction:'rtl'}}>
              <textarea
                disabled={verifyLoading} value={verifyText} onChange={e=>setVerifyText(e.target.value)}
                placeholder={rtl?'الصق نص الحديث هنا...':'Paste hadith text here...'}
                rows={3} dir="rtl"
                style={{width:'100%',background:'rgba(255,255,255,.04)',border:'1px solid var(--line)',color:'var(--ink)',padding:'10px 12px',borderRadius:8,fontSize:13,fontFamily:"'Amiri',Georgia,serif",resize:'none',outline:'none',boxSizing:'border-box',lineHeight:1.8}}
              />
              <button onClick={verifyHadith} disabled={!verifyText.trim()||verifyLoading}
                style={{width:'100%',marginTop:8,padding:'10px',background:verifyText.trim()?'var(--accent)':'var(--line)',color:verifyText.trim()?'var(--base)':'var(--muted)',border:'none',borderRadius:8,fontSize:13,fontFamily:'var(--ui)',cursor:verifyText.trim()?'pointer':'default',fontWeight:600,transition:'all .2s'}}>
                {verifyLoading?(rtl?'...جارٍ التحقق':'Checking...'):(rtl?'تحقق من الحديث 🔍':'Verify Hadith 🔍')}
              </button>

              {verifyResult !== null && (
                <div style={{marginTop:10}}>
                  {verifyResult === false ? (
                    <div style={{color:'var(--accent)'}}>{rtl?'تعذّر الاتصال. افتح البحث الكامل أدناه.':'Search unavailable. Open the full search below.'}</div>
                  ) : verifyResult.length === 0 ? (

                    <div style={{color:'var(--error)',fontSize:12,fontFamily:'var(--ui)',padding:'8px 0'}}>
                      {rtl?'لا توجد نتائج مطابقة. جرّب كلمات أقل.':'No matches. Try fewer words.'}
                    </div>
                  ) : verifyResult.map((h,i) => (
                    <div key={i} style={{background:'rgba(45,155,111,.05)',border:'1px solid var(--line)',borderRadius:8,padding:'10px 12px',marginBottom:6}}>
                      <div style={{color:'var(--ink)',fontSize:13,lineHeight:1.8,fontFamily:"'Amiri',Georgia,serif",marginBottom:6,direction:'rtl',textAlign:'right'}}>
                        {h.text}
                      </div>
                      <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'flex-end'}}>
                        {h.grade&&(
                          <span style={{
                            color: h.grade.includes('صحيح')?'var(--mint)':h.grade.includes('ضعيف')?'var(--error)':'var(--accent)',
                            background: h.grade.includes('صحيح')?'rgba(45,155,111,.15)':h.grade.includes('ضعيف')?'rgba(224,112,80,.1)':'rgba(var(--tint),.1)',
                            fontSize:11,fontFamily:'var(--ui)',padding:'3px 10px',borderRadius:4,fontWeight:700,
                          }}>{h.grade.includes('صحيح')?'✓ '+h.grade:h.grade.includes('ضعيف')?'⚠ '+h.grade:h.grade}</span>
                        )}
                        {h.source&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{h.source}</span>}
                      </div>
                      <div style={{display:'flex',gap:12,flexWrap:'wrap',fontSize:13,color:'var(--accent)'}}>
                        {h.narrator}
                        {[[h.dorarUrl,rtl?'المصدر':'Source'],[h.services?.sharh,rtl?'الشرح':'Explanation'],[h.services?.similar,rtl?'أحاديث مشابهة':'Similar'],[h.services?.osoul,rtl?'الأصول':'Origins']].map(([url,label]) =>
                          url?.startsWith('https://dorar.net/') && <a key={label} style={{color:'inherit'}} href={url} target="_blank" rel="noreferrer">{label}</a>)}
                      </div>
                    </div>
                  ))}
                  <a href={`https://dorar.net/hadith/search?skey=${encodeURIComponent(verifyText.trim())}`} target="_blank" rel="noreferrer"
                    style={{display:'flex',alignItems:'center',gap:5,color:'var(--mint)',fontSize:11,fontFamily:'var(--ui)',textDecoration:'none',marginTop:6}}>
                    <IcGlobe s={12}/> {rtl?'تفصيل أكثر على الدرر السنية':'Full results on Dorar.net'}
                  </a>
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Action buttons */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}} className="g2">
          <button onClick={()=>{const p=JOURNAL_PROMPTS[lang]||JOURNAL_PROMPTS.en;setJournalPrompt(p[Math.floor(Math.random()*p.length)]);setJournalView('write');setTab('journal')}}
            style={{background:'rgba(var(--tint),.08)',border:'1px solid rgba(var(--tint),.18)',color:'var(--accent)',borderRadius:8,padding:14,fontSize:14,fontFamily:'Georgia,serif',cursor:'pointer'}}>
            {t(lang,'write_j')}
          </button>
          <button onClick={()=>setTab('challenges')}
            style={{background:'rgba(45,155,111,.09)',border:'1px solid rgba(45,155,111,.22)',color:'var(--mint)',borderRadius:8,padding:14,fontSize:14,fontFamily:'Georgia,serif',cursor:'pointer'}}>
            {t(lang,'challenges_btn')}
          </button>
        </div>
      </div>
    </div>
  )
}


// ── AYAH ROW ─────────────────────────────────────────────────────────────────
// Supports: normal | learn mode (tafsir) | kids mode (interactive)
function normalizeVerse(value) {
  return value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[\u064b-\u065f\u0670\u06d6-\u06edـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/\s+/g,' ').trim()
}

let readerIndex
function QuranFinder({rtl, go}) {
  const [mode,modeSet]=useState(5)
  const [query,change]=useState('')
  const [rows,show]=useState([])
  const [status,update]=useState('')
  const [limit,more]=useState(15)
  const labels=rtl?['','','الصفحة','الجزء','الحزب','نص الآية']:['','','Page','Juz','Hizb','Verse text']
  const max=[0,0,604,30,60][mode]
  const style={border:'1px solid var(--line)',borderRadius:9,padding:10,background:'var(--surface)',color:'var(--ink)',fontSize:15}
  async function submit(e){
    e.preventDefault()
    const q=normalizeVerse(query)
    show([]);more(15)
    if(mode===5?q.length<2:(!/^\d+$/.test(q)||+q<1||+q>max)){
      update(mode===5?(rtl?'اكتب حرفين على الأقل':'Enter at least two characters'):'1 – '+max)
      return
    }
    update('busy')
    try{
      if(!readerIndex){
        const res=await appFetch('/api/reader-index')
        if(!res.ok) throw Error()
        const list=await res.json()
        if(!Array.isArray(list)||list.length!==6236) throw Error()
        readerIndex=list.map(r=>[...r,normalizeVerse(r[5])])
      }
      const hits=mode===5?readerIndex.filter(r=>r[6].includes(q)):readerIndex.filter(r=>r[mode]===+q).slice(0,1)
      show(hits)
      update(hits.length?'':rtl?'لا توجد نتائج':'No results')
    }catch{update(rtl?'تعذر تحميل الفهرس. حاول مرة أخرى.':'Index unavailable. Try again.')}
  }
  return <section dir={rtl?'rtl':'ltr'} style={{...style,background:'var(--base)',padding:14,marginBottom:14}}>
    <strong style={{color:'var(--accent)'}}>{rtl?'البحث في القرآن والانتقال':'Search and navigate the Quran'}</strong>
    <form onSubmit={submit} style={{display:'flex',gap:6,marginTop:10,flexWrap:'wrap'}}>
      <select disabled={status==='busy'} aria-label={rtl?'نوع البحث':'Search by'} style={style} value={mode} onChange={e=>{modeSet(+e.target.value);change('');show([]);update('')}}>
        {[5,2,3,4].map(i=><option key={i} value={i}>{labels[i]}</option>)}
      </select>
      <input style={{...style,minWidth:80,flex:'1 1 100px'}} disabled={status==='busy'} aria-label={labels[mode]} inputMode={max?'numeric':'text'} placeholder={max?'1 – '+max:rtl?'مثال: الصبر':'Arabic text'} value={query} onChange={e=>{change(e.target.value);show([]);update('')}}/>
      <button disabled={status==='busy'} style={{...style,background:'var(--accent)',color:'var(--base)'}}>{rtl?'بحث':'Find'}</button>
    </form>
    <div role="status">{status==='busy'?(rtl?'جارٍ البحث…':'Searching…'):status|| (rows.length?rows.length+' '+(rtl?'نتيجة':'results'):'')}</div>
    {rows.slice(0,limit).map(([s,n,page,j,h,verse])=><button key={s+'-'+n} style={{...style,width:'100%',marginTop:6,textAlign:'start'}} onClick={()=>go(SURAHS.find(x=>x.n===s),n)}>
      <span style={{color:'var(--accent)'}}>{SURAHS.find(x=>x.n===s)?.ar} · {n} · {labels[2]} {page} · {labels[3]} {j} · {labels[4]} {h}</span>
      <div dir="rtl" style={{lineHeight:1.9,fontSize:18}}>{verse}</div>
    </button>)}
    {rows.length>limit&&<button style={style} onClick={()=>more(limit+15)}>{rtl?'المزيد':'More'}</button>}
  </section>
}

const AyahRow = React.forwardRef(function AyahRow(
  { a, surahN, edition, playVerse, failed, active, learnMode, kidsMode, lang, isLastRead, onRead }, ref
) {
  const [tafsir,    setTafsir]    = useState(null)
  const [tafsirLoad,setTafsirLoad]= useState(false)
  const [translation, setTrans]   = useState(null)
  const [transLoad,   setTransLoad] = useState(false)
  const [kidsRead,  setKidsRead]  = useState(false)
  
  const rtl = lang === 'ar'

  // ── Tafsir (learn mode) — via server proxy ──────────────────────────────
  async function fetchTafsir() {
    if (tafsir !== null || tafsirLoad) return
    setTafsirLoad(true)
    try {
      const ed = edition
      const res = await appFetch(`/api/tafsir?s=${surahN}&a=${a.n}&ed=${ed}`)
      const d   = await res.json()
      setTafsir(d.text || null)
    } catch { setTafsir(null) }
    setTafsirLoad(false)
  }
  const tafsirBox=useRef(null)
  useEffect(()=>{
    if(!learnMode || !tafsirBox.current)return
    if(typeof IntersectionObserver==='undefined'){fetchTafsir();return}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer.disconnect();fetchTafsir()}
    },{rootMargin:'200px'})
    observer.observe(tafsirBox.current)
    return ()=>observer.disconnect()
  },[learnMode,kidsMode])

  // ── Translation (kids mode) — via server proxy ────────────────────────
  async function fetchTranslation() {
    if (translation !== null || transLoad) return
    setTransLoad(true)
    try {
      const res = await appFetch(`/api/tafsir?s=${surahN}&a=${a.n}&ed=en.sahih`)
      const d   = await res.json()
      setTrans(d.text || null)
    } catch { setTrans(null) }
    setTransLoad(false)
  }
  useEffect(() => { if (kidsMode) fetchTranslation() }, [kidsMode])

  // ── Kids audio — via server proxy (everyayah.com blocked by browser CSP) ─
  function playAyahAudio(){playVerse(a.n)}

  // ── Kids mode: mark ayah read ─────────────────────────────────────────
  function markKidsRead() {
    setKidsRead(true)
    onRead()
  }

  // ── KIDS MODE RENDER ──────────────────────────────────────────────────
  if (kidsMode) {
    return (
      <div ref={ref} style={{
        marginBottom: 20, borderRadius: 16,
        background: kidsRead ? 'rgba(45,155,111,.12)' : isLastRead ? 'rgba(var(--tint),.1)' : 'var(--surface)',
        border: `2px solid ${kidsRead ? 'rgba(45,155,111,.4)' : isLastRead ? 'rgba(var(--tint),.4)' : 'var(--line)'}`,
        padding: '18px 16px', transition: 'all .3s',
        boxShadow: isLastRead ? '0 0 20px rgba(var(--tint),.12)' : 'none',
      }}>
        {/* Ayah number + bookmark */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(var(--tint),.15)', border: '2px solid rgba(var(--tint),.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontSize: 14, fontWeight: 700 }}>{a.n}</div>
            {isLastRead && <span style={{ background: 'rgba(var(--tint),.2)', color: 'var(--accent)', fontSize: 10, borderRadius: 6, padding: '2px 8px', fontFamily: 'var(--ui)' }}>📍 {rtl ? 'توقفت هنا' : 'You stopped here'}</span>}
          </div>
          {kidsRead && <span style={{ fontSize: 22 }}>⭐</span>}
        </div>

        {/* Big Arabic text */}
        <div style={{ fontSize: 30, lineHeight: 2.4, color: 'var(--ink)', direction: 'rtl', textAlign: 'right', fontFamily: "'Amiri Quran', 'Amiri', Georgia, serif", marginBottom: 14 }}>
          {a.text}
        </div>

        {/* Translation */}
        {transLoad && <div style={{ color: 'var(--muted)', fontSize: 12, fontFamily: 'var(--ui)', marginBottom: 10 }}>⏳</div>}
        {!transLoad && translation && (
          <div style={{ color: 'var(--muted)', fontSize: 14, lineHeight: 1.8, fontFamily: 'var(--ui)', direction: 'ltr', textAlign: 'left', marginBottom: 14, fontStyle: 'italic', paddingRight: 8, borderRight: '3px solid rgba(45,155,111,.3)' }}>
            "{translation}"
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 10 }}>
          {failed && <span role="alert" style={{color:"var(--error)"}}>{rtl?"تعذّر تشغيل الآية بصوت القارئ المحدد":"Verse unavailable for this reciter"}</span>}
          <button onClick={playAyahAudio}
            style={{ flex: 1, background: 'rgba(var(--tint),.12)', border: '1px solid rgba(var(--tint),.3)', color: 'var(--accent)', borderRadius: 10, padding: '11px 0', fontSize: 13, fontFamily: 'var(--ui)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontWeight: 600 }}>
            🔊 {rtl ? 'استمع' : 'Listen'}
          </button>
          <button onClick={markKidsRead} disabled={kidsRead}
            style={{ flex: 1, background: kidsRead ? 'rgba(45,155,111,.15)' : 'var(--mint)', border: 'none', color: kidsRead ? 'var(--mint)' : '#fff', borderRadius: 10, padding: '11px 0', fontSize: 13, fontFamily: 'var(--ui)', cursor: kidsRead ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontWeight: 600, transition: 'all .2s' }}>
            {kidsRead ? '⭐ ' + (rtl ? 'أحسنت!' : 'Done!') : '✓ ' + (rtl ? 'حفظت الآية' : 'Got it!')}
          </button>
        </div>
      </div>
    )
  }

  // ── NORMAL / LEARN MODE RENDER ────────────────────────────────────────
  return (
    <div ref={ref} style={{
      marginBottom: 18, paddingBottom: 18,
      borderBottom: '1px solid rgba(26,46,31,.5)',
      background: isLastRead ? 'rgba(var(--tint),.05)' : 'transparent',
      borderRadius: isLastRead ? 8 : 0,
      padding: isLastRead ? '12px 10px' : undefined,
      border: isLastRead ? '1px solid rgba(var(--tint),.2)' : undefined,
      margin: isLastRead ? '0 0 18px' : undefined,
    }}>
      {/* Bookmark badge */}
      {isLastRead && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <span style={{ fontSize: 14 }}>📍</span>
          <span style={{ color: 'var(--accent)', fontSize: 10, letterSpacing: 2, fontFamily: 'var(--ui)' }}>{rtl ? 'توقفت هنا' : 'YOU STOPPED HERE'}</span>
        </div>
      )}

      {failed && <span role="alert" style={{color:"var(--error)"}}>{rtl?"تعذّر تشغيل الآية بصوت القارئ المحدد":"Verse unavailable for this reciter"}</span>}
      <button type="button" onClick={playAyahAudio} style={{background:'transparent',color:'var(--accent)',border:'1px solid var(--line)',padding:'6px 12px',borderRadius:16}}>{active?(rtl?'■ إيقاف':'■ Stop'):(rtl?'▶ استمع للآية':'▶ Play verse')}</button>
      {/* Ayah text */}
      <div style={{ fontSize: 23, lineHeight: 2.3, color: 'var(--ink)', direction: 'rtl', textAlign: 'right', fontFamily: "'Amiri Quran', 'Amiri', 'Scheherazade New', Georgia, serif" }}
        onClick={onRead}>
        {a.text}
        {' '}
        <span style={{ display: 'inline-block', width: 32, height: 32, borderRadius: '50%', border: '1px solid rgba(var(--tint),.3)', textAlign: 'center', lineHeight: '30px', color: 'var(--accent)', fontSize: 12, fontFamily: 'var(--ui)', verticalAlign: 'middle', flexShrink: 0, cursor: 'pointer' }}>
          {a.n}
        </span>
      </div>

      {/* Learn mode: tafsir */}
      {learnMode && (
        <div ref={tafsirBox} style={{ marginTop: 10, background: 'rgba(45,155,111,.05)', border: '1px solid rgba(45,155,111,.15)', borderRadius: 8, padding: '10px 12px' }}>
          <div style={{ color: 'var(--mint)', fontSize: 9, letterSpacing: 2, fontFamily: 'var(--ui)', marginBottom: 6 }}>
            📚 {{'ar.jalalayn':'تفسير الجلالين','ar.muyassar':'التفسير الميسر','en.sahih':'Saheeh International','en.asad':'Muhammad Asad'}[edition]}
          </div>
          {tafsirLoad && <div style={{ color: 'var(--muted)', fontSize: 12, fontFamily: 'var(--ui)' }}>{rtl ? 'جارٍ التحميل...' : 'Loading...'}</div>}
          {!tafsirLoad && tafsir && (
            <div style={{ color: 'var(--ink)', fontSize: 14, lineHeight: 1.9, fontFamily: rtl ? "'Amiri', Georgia, serif" : 'system-ui', direction: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' }}>
              {tafsir}
            </div>
          )}
          {!tafsirLoad && tafsir === null && (
            <div style={{ color: 'var(--muted)', fontSize: 12, fontFamily: 'var(--ui)' }}>
              {rtl ? 'التفسير غير متاح الآن' : 'Translation unavailable'}
            </div>
          )}
        </div>
      )}
    </div>
  )
})

// ── QURAN TAB — Full Reader + Surah Khatma ──────────────────────────────────
function MushafText({ayahs,rtl,activeVerse,playVerse,verseError,ayahRefs,saved,mark}){
  const pages={}
  for(const a of ayahs)(pages[a.page] ||= []).push(a)
  return <>
    <div style={{textAlign:'center',color:'var(--muted)',fontSize:13,marginBottom:12}}>
      {rtl?'اضغط على الآية للاستماع أو الإيقاف، وعلى رقمها لحفظ موضعك':'Tap a verse to play or stop. Tap its number to bookmark.'}
    </div>
    {Object.entries(pages).map(([page,list])=><section className="mushaf-sheet" dir="rtl" key={page}>
      <header>
        <span>الجزء {list[0].juz.toLocaleString('ar-EG')}</span>
        <a href={'https://www.mp3quran.net/api/quran_pages_svg/'+page.padStart(3,'0')+'.svg'} target="_blank" rel="noreferrer">
          صفحة {Number(page).toLocaleString('ar-EG')} ↗
        </a>
      </header>
      {list.map(a=><React.Fragment key={a.n}>
        <span lang="ar" role="button" tabIndex={0} aria-pressed={activeVerse===a.n}
          ref={el=>{if(el)ayahRefs.current[a.n]=el}}
          onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();playVerse(a.n)}}}
          onClick={()=>playVerse(a.n)}>{a.text}</span>
        <button type="button" aria-label={'حفظ موضع الآية '+a.n} aria-pressed={saved===a.n} onClick={()=>mark(a.n)}>
          {a.n.toLocaleString('ar-EG')}
        </button>{' '}
        {verseError===a.n && <small role="alert">{rtl?'تعذر تشغيل الآية':'Audio unavailable'}</small>}
      </React.Fragment>)}
    </section>)}
  </>
}

function QuranTab({ initialSurah,lang, khatma, setKhatma, setUser, showNotif }) {
  const rtl = lang === 'ar'

  // ── view: 'list' | 'reader' | 'khatma' ──
  const [view,       setView]        = useState('list')
  const [surah,      setSurah]       = useState(null)
  const [ayahs,      setAyahs]       = useState([])
  const [loadText,   setLoadText]    = useState(false)
  const [retryText, setRetryText] = useState(0)
  const [textErr,    setTextErr]     = useState(false)
  const [search,     setSearch]      = useState('')
  const [lastRead,   setLastRead]    = useState(() => S.get('zk:lastread') || null)
  const [audioPos,   setAudioPos]    = useState(() => S.get('zk:audiopos') || null)
  const [showKhatmaPrompt, setShowKhatmaPrompt] = useState(false)

  // ── Reciter + modes ──────────────────────────────────────────────────────
  const [reciter,    setReciter]     = useState(() => Object.hasOwn(RECITERS,S.get('zk:reciter')) ? S.get('zk:reciter') : 'dosari')
  const [continuous,setContinuous]=useState(()=>S.get('zk:continuous')!==false)
  const [learnMode,  setLearnMode]   = useState(false)
  const [kidsMode,   setKidsMode]    = useState(false)
  const mushaf=continuous && !kidsMode && !learnMode
  const [lastAyah,   setLastAyah]    = useState(() => S.get('zk:lastayah') || {})
  const ayahRefs   = useRef({})  // ref map: ayahNum → DOM node for scroll-to

  // Persist reciter choice
  useEffect(() => { S.set('zk:reciter', reciter) }, [reciter])

  // ── Audio ─────────────────────────────────────────────────────────────────
  const audioRef      = useRef(null)
  const seekOnLoadRef = useRef(null)  // seconds to seek once audio canplay fires
  const [playing,   setPlaying]      = useState(false)
  const [buffering, setBuffering]    = useState(false)
  const [audioErr,  setAudioErr]     = useState(false)
  const [progress,  setProgress]     = useState(0)
  const [duration,  setDuration]     = useState(0)

  // Khatma: completedSurahs is array of surah numbers (1–114)
  const completedSurahs = khatma?.completedSurahs || []
  const khatmaPct = Math.round((completedSurahs.length / 114) * 100)
  const isKhatmaComplete = completedSurahs.length >= 114

  // ── Persist last read + last ayah ────────────────────────────────────────
  useEffect(() => { if (lastRead) S.set('zk:lastread', lastRead) }, [lastRead])
  useEffect(() => { S.set('zk:lastayah', lastAyah) }, [lastAyah])

  // ── Load surah text ───────────────────────────────────────────────────────
  useEffect(() => {
    if (view !== 'reader' || !surah) return
    setLoadText(true); setTextErr(false); setAyahs([]); ayahRefs.current = {}
    const controller = new AbortController()
    appFetch(`/api/quran/${surah.n}?v=2`, {signal: controller.signal})
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(d => {
        if (controller.signal.aborted) return
        const list = d.ayahs || d.data?.ayahs || []
        if (!list.length) throw new Error('empty')
        setAyahs(list); setLoadText(false)
      })
      .catch(err => { if (controller.signal.aborted) return; console.error('[Quran text]', err); setTextErr(true); setLoadText(false) })
    return () => controller.abort()
  }, [view, surah?.n, retryText])

  // ── Scroll to last read ayah after text loads ─────────────────────────────
  useEffect(() => {
    if (!ayahs.length || !surah) return
    const saved = jumpTarget.current ?? lastAyah[surah.n]
    if (saved && (saved > 1 || jumpTarget.current)) {
      const timer = setTimeout(() => {
        jumpTarget.current=null
        const node = ayahRefs.current[saved]
        if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 400)
      return () => clearTimeout(timer)
    }
  }, [ayahs, view, surah?.n])

  // ── Audio event wiring ────────────────────────────────────────────────────
  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    const handlers = {
      timeupdate:     () => setProgress(a.currentTime),
      durationchange: () => setDuration(a.duration || 0),
      ended:          () => {
        setPlaying(false); setProgress(0)
        // Surah finished — clear saved position
        S.set('zk:audiopos', null)
        setAudioPos(null)
      },
      playing:        () => { setPlaying(true);  setBuffering(false) },
      pause:          () => {
        setPlaying(false)
        // Save exact position so user can resume next session
        if (surah && a.currentTime > 3) {
          const pos = { n: surah.n, reciter, time: a.currentTime }
          S.set('zk:audiopos', pos)
          setAudioPos(pos)
        }
      },
      waiting:        () => setBuffering(true),
      canplay:        () => {
        setBuffering(false)
        // Restore saved position if one was queued for this surah
        if (seekOnLoadRef.current != null) {
          a.currentTime = seekOnLoadRef.current
          setProgress(seekOnLoadRef.current)
          seekOnLoadRef.current = null
        }
      },
      error:          () => {
        if(!a.getAttribute('src'))return
        setAudioErr(true); setBuffering(false); setPlaying(false)
      },
    }
    Object.entries(handlers).forEach(([e, fn]) => a.addEventListener(e, fn))
    return () => Object.entries(handlers).forEach(([e, fn]) => a.removeEventListener(e, fn))
  }, [surah?.n, playing, reciter])

  // ── Stop audio on unmount ─────────────────────────────────────────────────
  useEffect(() => () => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = '' }
  }, [])

  // ── Actions ───────────────────────────────────────────────────────────────
  const jumpTarget = useRef(null)
  const [edition,setEdition] = useState('')
  const [repeatCount,setRepeatCount] = useState(1)
  const [verseError,setVerseError]=useState(null)
  const versePlayer = useRef(null)
  const [activeVerse,activate] = useState(null)
  function stopVerse(){
    const audio=versePlayer.current
    if(audio){audio.ontimeupdate=null;audio.onended=null;audio.onerror=null;audio.pause();versePlayer.current=null}
    activate(null);setVerseError(null)
  }
  useEffect(()=>{stopVerse();return ()=>stopVerse()},[view,surah?.n,kidsMode,reciter])
  const timing=useRef(null)
  useEffect(()=>{
    timing.current=null
    if(view!=='reader'||!surah || RECITERS[reciter].folder)return
    timing.current=appFetch('/api/verse-times?s='+surah.n+'&reciter='+reciter)
      .then(r=>r.ok?r.json():null).catch(()=>null)
  },[view,surah?.n,reciter])
  async function playVerse(n){
    stopVerse()
    if(activeVerse===n)return
    audioRef.current?.pause()
    const audio=new Audio()
    versePlayer.current=audio
    activate(n)
    let left=repeatCount
    const fail=()=>{if(versePlayer.current===audio){stopVerse();setVerseError(n)}}
    let start=0, end=Infinity
    if(RECITERS[reciter].folder){
      audio.src=(mobileDevice()?'https://zakkaha.baytzaki.com':'')+'/api/ayah-audio?s='+surah.n+'&a='+n+'&reciter='+reciter
    }else{
      const times=await timing.current
      if(versePlayer.current!==audio)return
      if(!times?.[n])return fail()
      ;[start,end]=times[n]
      audio.src=surahStream(reciter,surah.n)+'#t='+start
      audio.currentTime=start
    }
    audio.onerror=fail
    function finish(){
      if(versePlayer.current!==audio)return
      if(--left<=0)return stopVerse()
      audio.currentTime=start
      audio.play().catch(fail)
    }
    audio.onended=finish
    audio.ontimeupdate=()=>{if(!audio.ended && audio.currentTime>=end-0.05)finish()}
    audio.play().catch(fail)
  }
  useEffect(()=>{
    if(initialSurah && SURAHS[initialSurah-1])openSurah(SURAHS[initialSurah-1])
  },[])
  function openSurah(s,target=null) {
    jumpTarget.current=target
    setAyahs([])
    const a = audioRef.current
    if (a) { a.pause(); a.removeAttribute('src'); a.load() }
    setPlaying(false); setBuffering(false); setAudioErr(false)
    setProgress(0); setDuration(0)
    // Queue a seek if there's a saved audio position for this surah
    const savedPos = S.get('zk:audiopos')
    if (savedPos?.reciter === reciter && savedPos.n === s.n && savedPos.time > 3) {
      seekOnLoadRef.current = savedPos.time
    } else {
      seekOnLoadRef.current = null
    }
    setSurah(s); setView('reader')
    setLastRead({ n: s.n, ar: s.ar, en: s.en })
  }

  function togglePlay() {
    const a = audioRef.current
    if (!a) return
    if (playing) {
      a.pause()
    } else {
      stopVerse()
      if (!a.getAttribute('src') || audioErr) {
        setAudioErr(false)
        a.dataset.triedBackup = ''
        a.src = surahStream(reciter,surah.n)
        a.load()
      }
      setBuffering(true)
      a.play().catch(e => { if(e.name!=='AbortError'){setAudioErr(true); setBuffering(false)} })
    }
  }

  function seek(e) {
    const a = audioRef.current
    if (!a || !duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const pct  = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    a.currentTime = pct * duration
    setProgress(pct * duration)
  }

  function prevSurah() { if (surah?.n > 1)   openSurah(SURAHS[surah.n - 2]) }
  function nextSurah() { if (surah?.n < 114)  openSurah(SURAHS[surah.n]) }

  function markSurahRead(n) {
    if (completedSurahs.includes(n)) return
    const newList = [...completedSurahs, n]
    const complete = newList.length >= 114
    const updated = {
      ...(khatma || { startDate: todayStr() }),
      completedSurahs: newList,
      completedAt: complete ? todayStr() : null,
    }
    setKhatma(updated)
    setUser(u => ({ ...u, xp: u.xp + (complete ? 1000 : 20) }))
    if (complete) showNotif(rtl ? '🎉 أتممت الختمة! تقبل الله منك.' : '🎉 Khatma complete! May Allah accept it.')
    else showNotif(rtl ? `✓ ${SURAHS.find(s=>s.n===n)?.ar} — تمت` : `✓ ${SURAHS.find(s=>s.n===n)?.en} marked as read`)
  }

  function unmarkSurah(n) {
    if (!completedSurahs.includes(n)) return
    setKhatma(prev => ({
      ...prev,
      completedSurahs: completedSurahs.filter(x => x !== n),
      completedAt: null,
    }))
  }

  function startKhatma() {
    setKhatma({ startDate: todayStr(), completedSurahs: [], completedAt: null })
    setShowKhatmaPrompt(false)
    showNotif(rtl ? 'بدأت ختمتك 📖 بارك الله فيك' : 'Khatma started! 📖 May Allah bless your journey')
  }

  function resetKhatma() {
    setKhatma(null)
    showNotif(rtl ? 'تمت إعادة الختمة' : 'Khatma reset')
  }

  const fmtTime = s => {
    if (!s || isNaN(s)) return '0:00'
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  }

  const filtered = SURAHS.filter(s => {
    const q = search.trim().toLowerCase()
    return !q || s.en.toLowerCase().includes(q) || s.ar.includes(search.trim()) || String(s.n) === q
  })

  // ══════════════════════════════════════════════════════════════════════════
  // ── READER VIEW ──────────────────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════
  if (view === 'reader' && surah) {
    const isDone = completedSurahs.includes(surah.n)
    const progPct = duration ? (progress / duration) * 100 : 0

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 70px)' }} className="zk-mentor-h" dir="rtl">
        <audio ref={audioRef} preload="none" />

        {/* ── Top bar ── */}
        <div style={{ background: 'var(--base)', borderBottom: '1px solid var(--line)', padding: '50px 16px 12px', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
          <GeomBg />
          <div style={{ position: 'relative' }}>

            {/* Nav row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, direction: 'ltr' }}>
              <button onClick={() => { if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = '' }; setPlaying(false); setView('list') }}
                style={{ background: 'rgba(var(--tint),.1)', border: '1px solid rgba(var(--tint),.22)', color: 'var(--accent)', borderRadius: 8, padding: '7px 12px', fontSize: 13, cursor: 'pointer', fontFamily: 'var(--ui)', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
                ← {rtl ? 'القائمة' : 'List'}
              </button>

              <div style={{ flex: 1, textAlign: 'center' }}>
                <div style={{ color: 'var(--ink)', fontSize: 19, direction: 'rtl' }}>{surah.ar}</div>
                <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)' }}>
                  {surah.en} · {surah.ayahs} {rtl ? 'آية' : 'ayahs'} · {rtl ? (surah.type === 'Meccan' ? 'مكية' : 'مدنية') : surah.type} · {rtl ? `ج${surah.juz}` : `Juz ${surah.juz}`}
                </div>
              </div>

              {/* Prev / Next */}
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <button onClick={prevSurah} disabled={surah.n <= 1}
                  style={{ background: surah.n <= 1 ? 'transparent' : 'rgba(255,255,255,.05)', border: '1px solid var(--line)', color: surah.n <= 1 ? 'var(--muted)' : 'var(--muted)', borderRadius: 7, padding: '7px 11px', fontSize: 14, cursor: surah.n <= 1 ? 'default' : 'pointer' }}>‹</button>
                <button onClick={nextSurah} disabled={surah.n >= 114}
                  style={{ background: surah.n >= 114 ? 'transparent' : 'rgba(255,255,255,.05)', border: '1px solid var(--line)', color: surah.n >= 114 ? 'var(--muted)' : 'var(--muted)', borderRadius: 7, padding: '7px 11px', fontSize: 14, cursor: surah.n >= 114 ? 'default' : 'pointer' }}>›</button>
              </div>
            </div>

            {/* ── Audio player ── */}
            <div style={{ background: 'rgba(var(--tint),.06)', border: '1px solid rgba(var(--tint),.15)', borderRadius: 10, padding: '11px 14px', direction: 'ltr' }}>
              {/* ── Reciter groups + mode buttons ── */}
              {/* Kids mode prominent button — always visible */}
              <div style={{display:'flex',gap:8,marginBottom:8}}>
                <button onClick={()=>setKidsMode(p=>!p)}
                  style={{flex:1,background:kidsMode?'linear-gradient(135deg,rgba(var(--tint),.25),rgba(45,155,111,.2))':'rgba(var(--tint),.08)',border:`2px solid ${kidsMode?'var(--accent)':'rgba(var(--tint),.3)'}`,color:kidsMode?'var(--accent)':'var(--muted)',borderRadius:10,padding:'10px 8px',fontSize:13,fontFamily:'var(--ui)',cursor:'pointer',transition:'all .2s',fontWeight:600,display:'flex',alignItems:'center',justifyContent:'center',gap:6}}>
                  🌟 {rtl?(kidsMode?'⬅ وضع القرآن التعليمي — اضغط للخروج':'القرآن التعليمي للأطفال'):(kidsMode?'⬅ Kids Mode ON — tap to exit':'Kids Learning Mode')}
                </button>
                <button onClick={()=>setLearnMode(p=>!p)}
                  style={{background:learnMode?'rgba(45,155,111,.15)':'transparent',border:`1px solid ${learnMode?'rgba(45,155,111,.4)':'var(--line)'}`,color:learnMode?'var(--mint)':'var(--muted)',borderRadius:8,padding:'8px 10px',fontSize:11,fontFamily:'var(--ui)',cursor:'pointer',transition:'all .2s',flexShrink:0}}>
                  📚 {rtl?'التفسير':'Tafsir'}
                </button>
              </div>
              {/* Reciter selector — scrollable rows by group */}
              {(()=>{
                const hafs    = Object.entries(RECITERS).filter(([,r])=>r.group==='hafs')
                const tajweed = Object.entries(RECITERS).filter(([,r])=>r.group==='tajweed')
                const changeReciter = key=>{stopVerse();setReciter(key);setBuffering(false);const a=audioRef.current;if(a){a.pause();a.removeAttribute('src');a.load();seekOnLoadRef.current=null;setPlaying(false);setProgress(0);setDuration(0);setAudioErr(false)}}
                const BtnRow = ({label, items}) => (
                  <div style={{marginBottom:6}}>
                    <div style={{color:'var(--muted)',fontSize:8,letterSpacing:2,fontFamily:'var(--ui)',marginBottom:3}}>{label}</div>
                    <div style={{display:'flex',gap:5,overflowX:'auto',WebkitOverflowScrolling:'touch',paddingBottom:2}}>
                      {items.map(([key,r])=>(
                        <button key={key} onClick={()=>changeReciter(key)}
                          style={{flexShrink:0,background:reciter===key?'rgba(var(--tint),.15)':'transparent',border:`1px solid ${reciter===key?'rgba(var(--tint),.4)':'var(--line)'}`,color:reciter===key?'var(--accent)':'var(--muted)',borderRadius:6,padding:'5px 9px',fontSize:10,fontFamily:'var(--ui)',cursor:'pointer',transition:'all .2s',whiteSpace:'nowrap'}}>
                          🎙️ {rtl?r.label:r.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>
                )
                return (<><BtnRow label={rtl?'حفص':'HAFS'} items={hafs}/><BtnRow label={rtl?'تجويد':'TAJWEED'} items={tajweed}/></>)
              })()}
              <div style={{ color: 'var(--muted)', fontSize: 10, letterSpacing: 1, fontFamily: 'var(--ui)', marginBottom: 8, textAlign: 'center' }}>
                {buffering && !audioErr && <span style={{ color: 'var(--accent)' }}>● {rtl?'جارٍ التحميل...':'buffering...'}</span>}
                {audioErr && <span style={{ color: 'var(--error)' }}>⚠ {rtl ? 'الصوت غير متاح' : 'audio unavailable'}</span>}
                {!buffering && !audioErr && audioPos?.reciter === reciter && audioPos.n === surah.n && progress > 3 && (
                  <span style={{ color: 'var(--mint)' }}>⏱ {rtl ? 'استؤنف من '+fmtTime(audioPos.time) : 'resumed from '+fmtTime(audioPos.time)}</span>
                )}
              </div>

              {/* Progress bar — clickable */}
              <div onClick={seek} style={{ background: 'var(--line)', borderRadius: 4, height: 6, cursor: 'pointer', marginBottom: 8, overflow: 'hidden', position: 'relative' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, height: '100%', borderRadius: 4, background: 'linear-gradient(90deg,var(--mint),var(--accent))', width: `${progPct}%`, transition: 'width .2s linear' }} />
              </div>

              {/* Controls row */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--ui)', minWidth: 32 }}>{fmtTime(progress)}</span>

                {/* Skip back 10s */}
                <button onClick={() => { if (audioRef.current) audioRef.current.currentTime = Math.max(0, progress - 10) }}
                  style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 15, padding: '2px 6px' }} title="-10s">⏪</button>

                {/* Play/Pause */}
                <button onClick={togglePlay}
                  style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: playing ? 'rgba(var(--tint),.15)' : 'var(--accent)', color: playing ? 'var(--accent)' : 'var(--base)', cursor: 'pointer', fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all .2s', flexShrink: 0 }}>
                  {buffering && !audioErr ? '⏳' : playing ? '⏸' : '▶'}
                </button>

                {/* Skip forward 10s */}
                <button onClick={() => { if (audioRef.current) audioRef.current.currentTime = Math.min(duration, progress + 10) }}
                  style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 15, padding: '2px 6px' }} title="+10s">⏩</button>

                <span style={{ color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--ui)', minWidth: 32, textAlign: 'right' }}>{fmtTime(duration)}</span>

                {/* Mark as read button */}
                <button onClick={() => isDone ? unmarkSurah(surah.n) : markSurahRead(surah.n)}
                  style={{ marginLeft: 'auto', background: isDone ? 'rgba(45,155,111,.15)' : 'rgba(45,155,111,.08)', border: `1px solid ${isDone ? 'rgba(45,155,111,.45)' : 'rgba(45,155,111,.22)'}`, color: isDone ? 'var(--mint)' : 'var(--muted)', borderRadius: 8, padding: '6px 12px', fontSize: 11, fontFamily: 'var(--ui)', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all .2s', display: 'flex', alignItems: 'center', gap: 5 }}>
                  {isDone ? '✓ ' : '+ '}{rtl ? (isDone ? 'تمت القراءة' : 'علّم قُرئت') : (isDone ? 'Read ✓' : 'Mark Read')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Ayah text ── */}
        <div className="scrl" style={{ flex: 1, overflowY: 'auto', padding: '20px 16px' }}>
          {/* Kids mode banner */}
          {kidsMode && !loadText && (
            <div style={{ background: 'linear-gradient(135deg,rgba(var(--tint),.15),rgba(45,155,111,.15))', border: '1px solid rgba(var(--tint),.3)', borderRadius: 14, padding: '14px 16px', marginBottom: 16, textAlign: 'center' }}>
              <div style={{ fontSize: 28, marginBottom: 6 }}>🌟</div>
              <div style={{ color: 'var(--accent)', fontSize: 16, fontFamily: 'Georgia,serif', marginBottom: 4 }}>{rtl ? 'وضع القرآن التعليمي' : 'Kids Learning Mode'}</div>
              <div style={{ color: 'var(--muted)', fontSize: 12, fontFamily: 'var(--ui)', lineHeight: 1.6 }}>
                {rtl ? 'استمع لكل آية ✓ واضغط "حفظت الآية" لتجميع النجوم ⭐ واضغط على رقم الآية لحفظ مكانك 📍' : 'Listen to each ayah ✓ tap "Got it!" to earn stars ⭐ tap the ayah number to bookmark your place 📍'}
              </div>
            </div>
          )}

          {!kidsMode && !learnMode && <button type="button" style={{background:'var(--surface)',color:'var(--accent)',padding:10,borderRadius:12,border:'1px solid var(--line)',width:'100%',marginBottom:14}}
            onClick={()=>{setContinuous(!continuous);S.set('zk:continuous',!continuous)}}>
            {mushaf?(rtl?'عرض آية آية':'Verse by verse'):(rtl?'عرض المصحف':'Mushaf view')}
          </button>}
          {/* Bismillah — all surahs except At-Tawbah (9) */}
          {!loadText && ayahs.length > 0 && surah.n !== 9 && surah.n !== 1 && (
            <div style={{ textAlign: 'center', color: 'var(--accent)', fontSize: 26, lineHeight: 2.2, marginBottom: 16, fontFamily: "'Amiri Quran', 'Amiri', Georgia, serif", direction: 'rtl' }}>
              بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
            </div>
          )}

          {loadText && (
            <div style={{ textAlign: 'center', padding: 48 }}>
              <div style={{ width: 30, height: 30, border: '2px solid var(--line)', borderTopColor: 'var(--accent)', borderRadius: '50%', margin: '0 auto 14px', animation: 'spin 1s linear infinite' }} />
              <div style={{ color: 'var(--muted)', fontSize: 13, fontFamily: 'var(--ui)' }}>{rtl ? 'جارٍ تحميل النص...' : 'Loading text...'}</div>
            </div>
          )}

          {!loadText && ayahs.length > 0 && (
            <label dir={rtl?'rtl':'ltr'} style={{display:'block',textAlign:'center',padding:12}}>
              {rtl?'انتقل إلى آية ':'Jump to verse '}
              <select key={surah.n} defaultValue="" onChange={e=>{
                const target = ayahRefs.current[e.target.value]
                if (!target) return
                target.tabIndex = -1
                target.focus({preventScroll:true})
                target.scrollIntoView({block:'center'})
              }}>
                <option value="" disabled>—</option>
                {ayahs.map(a=><option key={a.n} value={a.n}>{a.n}</option>)}
              </select>
            </label>
          )}
          {!loadText && ayahs.length>0 && <div style={{display:'flex',justifyContent:'center',gap:12,flexWrap:'wrap',color:'var(--accent)',marginBottom:18}}>
            <label>{rtl?'تكرار الآية ':'Verse repeats '}<select value={repeatCount} onChange={e=>{stopVerse();setRepeatCount(+e.target.value)}}>{[1,2,3,5,10].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
            {learnMode && <label>{rtl?'التفسير ':'Translation '}<select value={edition.startsWith(rtl?'ar.':'en.')?edition:rtl?'ar.jalalayn':'en.sahih'} onChange={e=>setEdition(e.target.value)}>
              {rtl?<><option value="ar.jalalayn">الجلالين</option><option value="ar.muyassar">الميسر</option></>:<><option value="en.sahih">Saheeh International</option><option value="en.asad">Muhammad Asad</option></>}
            </select></label>}
          </div>}
          {textErr && (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 14, fontFamily: 'var(--ui)', lineHeight: 1.7 }}>
              ⚠️ {rtl ? 'تعذّر تحميل النص. تحقق من الاتصال بالإنترنت.' : 'Could not load text. Check your internet connection.'}
              <br/><button type="button" onClick={()=>setRetryText(n=>n+1)}>{rtl?'إعادة المحاولة':'Retry'}</button>
            </div>
          )}

          {!loadText && mushaf && <MushafText {...{ayahs,rtl,activeVerse,playVerse,verseError,ayahRefs}}
            saved={lastAyah[surah.n]} mark={n=>setLastAyah(p=>({...p,[surah.n]:n}))}/>}
          {!loadText && !mushaf && ayahs.map(a => (
            <AyahRow failed={verseError===a.n}
              key={[surah.n,a.n,edition,lang].join('-')} a={a} surahN={surah.n}
              playVerse={playVerse} active={activeVerse===a.n} edition={edition.startsWith(rtl?'ar.':'en.')?edition:rtl?'ar.jalalayn':'en.sahih'}
              learnMode={learnMode} kidsMode={kidsMode} lang={lang}
              isLastRead={lastAyah[surah.n] === a.n}
              onRead={() => setLastAyah(p => ({...p, [surah.n]: a.n}))}
              ref={el => { if (el) ayahRefs.current[a.n] = el }}
            />
          ))}

          {/* Mark as read at bottom */}
          {!loadText && !textErr && ayahs.length > 0 && (
            <div style={{ textAlign: 'center', padding: '16px 0 32px' }}>
              <button onClick={() => isDone ? unmarkSurah(surah.n) : markSurahRead(surah.n)}
                style={{ background: isDone ? 'rgba(45,155,111,.1)' : 'var(--accent)', color: isDone ? 'var(--mint)' : 'var(--base)', border: isDone ? '1px solid rgba(45,155,111,.3)' : 'none', borderRadius: 10, padding: '14px 32px', fontSize: 15, fontFamily: 'Georgia, serif', cursor: 'pointer', fontWeight: 600, transition: 'all .3s' }}>
                {isDone ? (rtl ? '✓ تمت القراءة — إلغاء؟' : '✓ Marked as read — Undo?') : (rtl ? 'علّم هذه السورة مقروءة ✓' : 'Mark this surah as read ✓')}
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ── KHATMA VIEW ──────────────────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════
  if (view === 'khatma') return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="zk-page" style={{ paddingTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <button onClick={() => setView('list')}
          style={{ background: 'rgba(var(--tint),.1)', border: '1px solid rgba(var(--tint),.2)', color: 'var(--accent)', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer', fontFamily: 'var(--ui)' }}>
          ← {rtl ? 'رجوع' : 'Back'}
        </button>
        <div style={{ flex: 1 }}>
          <h2 style={{ color: 'var(--ink)', fontSize: 20 }}>{rtl ? 'ختمة القرآن' : 'Quran Khatma'}</h2>
          <div style={{ color: 'var(--muted)', fontSize: 12, fontFamily: 'var(--ui)' }}>
            {rtl ? 'ضع علامة على كل سورة بعد قراءتها' : 'Mark each surah after you finish reading it'}
          </div>
        </div>
        <button onClick={resetKhatma}
          style={{ background: 'rgba(181,69,27,.08)', border: '1px solid rgba(181,69,27,.2)', color: 'var(--error)', borderRadius: 8, padding: '7px 12px', fontSize: 12, fontFamily: 'var(--ui)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
          <IcReset s={13} /> {rtl ? 'إعادة' : 'Reset'}
        </button>
      </div>

      {isKhatmaComplete && (
        <Card style={{ textAlign: 'center', border: '1px solid rgba(45,155,111,.4)', marginBottom: 16, padding: 24 }}>
          <div style={{ fontSize: 44, marginBottom: 10 }}>🎉</div>
          <div style={{ color: 'var(--mint)', fontSize: 20, marginBottom: 4 }}>{rtl ? 'أتممت الختمة!' : 'Khatma Complete!'}</div>
          <div style={{ color: 'var(--muted)', fontSize: 13, fontFamily: 'var(--ui)' }}>{rtl ? 'تقبل الله منك. قراءة بركة.' : 'May Allah accept it from you. +1000 XP'}</div>
        </Card>
      )}

      {/* Progress summary */}
      <Card style={{ marginBottom: 14, border: '1px solid rgba(45,155,111,.2)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 10 }}>
          {[
            { v: completedSurahs.length, l: rtl ? 'سورة مقروءة' : 'Surahs Read',     c: 'var(--mint)' },
            { v: `${khatmaPct}%`,        l: rtl ? 'مكتمل' : 'Complete',              c: 'var(--accent)' },
            { v: 114 - completedSurahs.length, l: rtl ? 'متبقٍ' : 'Remaining',      c: 'var(--ink)' },
          ].map(s => (
            <div key={s.l} style={{ textAlign: 'center' }}>
              <div style={{ color: s.c, fontSize: 24, fontFamily: 'Georgia, serif' }}>{s.v}</div>
              <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)' }}>{s.l}</div>
            </div>
          ))}
        </div>
        <ProgBar pct={khatmaPct} color="linear-gradient(90deg,var(--mint),var(--accent))" h={8} />
      </Card>

      <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)', marginBottom: 12 }}>
        {rtl ? 'اضغط على السورة للقراءة · اضغط ✓ لتعليمها مقروءة' : 'Tap surah name to read · Tap ✓ to mark as read'}
      </div>

      {/* 114 surahs grid - compact */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {SURAHS.map(s => {
          const done = completedSurahs.includes(s.n)
          return (
            <div key={s.n} style={{ display: 'flex', alignItems: 'center', gap: 8, background: done ? 'rgba(45,155,111,.07)' : 'var(--surface)', border: `1px solid ${done ? 'rgba(45,155,111,.25)' : 'var(--line)'}`, borderRadius: 8, padding: '8px 12px', transition: 'all .2s' }}>
              {/* Number */}
              <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)', minWidth: 22, textAlign: 'center' }}>{s.n}</div>
              {/* Name — tap to open reader */}
              <button onClick={() => openSurah(s)} style={{ flex: 1, background: 'none', border: 'none', cursor: 'pointer', textAlign: rtl ? 'right' : 'left', padding: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ color: done ? 'rgba(240,232,216,.55)' : 'var(--ink)', fontSize: 14, fontFamily: 'Georgia, serif' }}>{s.ar}</span>
                <span style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)' }}>{s.en}</span>
              </button>
              {/* Juz badge */}
              <div style={{ color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--ui)', flexShrink: 0 }}>{rtl ? `ج${s.juz}` : `J${s.juz}`}</div>
              {/* Mark button */}
              <button onClick={() => done ? unmarkSurah(s.n) : markSurahRead(s.n)}
                style={{ width: 30, height: 30, borderRadius: '50%', border: `1px solid ${done ? 'rgba(45,155,111,.4)' : 'var(--line)'}`, background: done ? 'rgba(45,155,111,.15)' : 'transparent', color: done ? 'var(--mint)' : 'var(--muted)', cursor: 'pointer', fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all .2s', flexShrink: 0 }}>
                {done ? '✓' : '+'}
              </button>
            </div>
          )
        })}
      </div>
      <div style={{ height: 24 }} />
    </div>
  )

  // ══════════════════════════════════════════════════════════════════════════
  // ── LIST VIEW (default) ───────────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="zk-page" style={{ paddingTop: 52 }}>
      <div style={{ color: 'var(--accent)', fontSize: 10, letterSpacing: 4, fontFamily: 'var(--ui)', marginBottom: 4 }}>
        {(rtl ? 'القرآن الكريم' : 'HOLY QURAN').toUpperCase()}
      </div>
      <h2 style={{ color: 'var(--ink)', fontSize: 24, marginBottom: 16 }}>
        {rtl ? '١١٤ سورة' : '114 Surahs'}
      </h2>

      {/* ── Resume Audio Banner ── shows when there's a paused position saved */}
      {audioPos?.reciter === reciter && audioPos.time > 3 && (() => {
        const rs = SURAHS.find(s => s.n === audioPos.n)
        return rs ? (
          <button onClick={() => openSurah(rs)}
            style={{ width: '100%', background: 'rgba(45,155,111,.08)', border: '1px solid rgba(45,155,111,.28)', borderRadius: 11, padding: '12px 16px', cursor: 'pointer', textAlign: 'left', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, transition: 'all .2s' }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--mint)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, color: '#fff', flexShrink: 0 }}>▶</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: 'var(--mint)', fontSize: 9, letterSpacing: 2, fontFamily: 'var(--ui)', marginBottom: 3 }}>
                {rtl ? '⏱ استأنف من حيث توقفت' : '⏱ RESUME WHERE YOU LEFT OFF'}
              </div>
              <div style={{ color: 'var(--ink)', fontSize: 15 }}>{rs.ar}</div>
              <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)' }}>
                {rs.en} · {rtl ? `من الدقيقة ${fmtTime(audioPos.time)}` : `from ${fmtTime(audioPos.time)}`}
              </div>
            </div>
            <div style={{ color: 'var(--mint)', fontSize: 22, flexShrink: 0 }}>›</div>
          </button>
        ) : null
      })()}

      {/* Top cards — last read + khatma */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }} className="g2">
        {/* Last Read */}
        {lastRead ? (
          <button onClick={() => openSurah(SURAHS.find(s => s.n === lastRead.n) || SURAHS[0])}
            style={{ background: 'rgba(var(--tint),.07)', border: '1px solid rgba(var(--tint),.22)', borderRadius: 10, padding: 14, cursor: 'pointer', textAlign: rtl ? 'right' : 'left' }}>
            <div style={{ color: 'var(--accent)', fontSize: 9, letterSpacing: 2, fontFamily: 'var(--ui)', marginBottom: 5 }}>{rtl ? '📖 آخر قراءة' : '📖 LAST READ'}</div>
            <div style={{ color: 'var(--ink)', fontSize: 15 }}>{lastRead.ar}</div>
            <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)' }}>{lastRead.en}</div>
            {audioPos?.reciter === reciter && audioPos.n === lastRead.n && audioPos.time > 3 && (
              <div style={{ color: 'var(--mint)', fontSize: 10, fontFamily: 'var(--ui)', marginTop: 5, display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>⏱</span>
                <span>{rtl ? `يستأنف عند ${fmtTime(audioPos.time)}` : `Resumes at ${fmtTime(audioPos.time)}`}</span>
              </div>
            )}
          </button>
        ) : (
          <div style={{ background: 'rgba(var(--tint),.04)', border: '1px solid var(--line)', borderRadius: 10, padding: 14, textAlign: rtl ? 'right' : 'left' }}>
            <div style={{ color: 'var(--accent)', fontSize: 9, letterSpacing: 2, fontFamily: 'var(--ui)', marginBottom: 5 }}>{rtl ? '📖 آخر قراءة' : '📖 LAST READ'}</div>
            <div style={{ color: 'var(--muted)', fontSize: 13, fontFamily: 'var(--ui)' }}>{rtl ? 'ابدأ القراءة الآن' : 'Start reading below'}</div>
          </div>
        )}

        {/* Khatma progress or start */}
        <button onClick={() => khatma ? setView('khatma') : setShowKhatmaPrompt(p => !p)}
          style={{ background: 'rgba(45,155,111,.07)', border: '1px solid rgba(45,155,111,.22)', borderRadius: 10, padding: 14, cursor: 'pointer', textAlign: rtl ? 'right' : 'left' }}>
          <div style={{ color: 'var(--mint)', fontSize: 9, letterSpacing: 2, fontFamily: 'var(--ui)', marginBottom: 5 }}>{rtl ? '📿 الختمة' : '📿 KHATMA'}</div>
          {khatma ? (
            <>
              <div style={{ color: 'var(--ink)', fontSize: 15 }}>{completedSurahs.length}/114 {rtl ? 'سورة' : 'surahs'}</div>
              <div style={{ marginTop: 6 }}><ProgBar pct={khatmaPct} color="var(--mint)" h={4} /></div>
            </>
          ) : (
            <>
              <div style={{ color: 'var(--ink)', fontSize: 14 }}>{rtl ? 'ابدأ ختمة' : 'Start Khatma'}</div>
              <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)', marginTop: 2 }}>{rtl ? 'تتبع قراءتك سورة بسورة' : 'Track surah by surah'}</div>
            </>
          )}
        </button>
      </div>

      {/* Khatma start prompt */}
      {showKhatmaPrompt && !khatma && (
        <div style={{ background: 'rgba(45,155,111,.07)', border: '1px solid rgba(45,155,111,.25)', borderRadius: 10, padding: 16, marginBottom: 14 }}>
          <div style={{ color: 'var(--ink)', fontSize: 14, marginBottom: 8 }}>{rtl ? 'هل تريد بدء ختمة جديدة؟' : 'Start a new Khatma?'}</div>
          <div style={{ color: 'var(--muted)', fontSize: 12, fontFamily: 'var(--ui)', marginBottom: 14 }}>
            {rtl ? 'ستتتبع قراءتك سورة بسورة حتى تتم القرآن كاملاً.' : 'Track your reading surah by surah until you complete the full Quran.'}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={startKhatma} style={{ flex: 1, background: 'var(--mint)', color: '#fff', border: 'none', borderRadius: 8, padding: '11px', fontSize: 14, fontFamily: 'Georgia, serif', cursor: 'pointer', fontWeight: 600 }}>
              {rtl ? 'ابدأ الختمة ←' : 'Start Khatma →'}
            </button>
            <button onClick={() => setShowKhatmaPrompt(false)} style={{ background: 'transparent', border: '1px solid var(--line)', color: 'var(--muted)', borderRadius: 8, padding: '11px 16px', fontSize: 13, fontFamily: 'var(--ui)', cursor: 'pointer' }}>
              {rtl ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      <QuranFinder rtl={rtl} go={openSurah}/>
      <input value={search} onChange={e => setSearch(e.target.value)}
        placeholder={rtl ? 'ابحث باسم السورة أو رقمها...' : 'Search by name or number...'}
        dir={rtl ? 'rtl' : 'ltr'}
        style={{ width: '100%', background: 'rgba(255,255,255,.05)', border: '1px solid var(--line)', color: 'var(--ink)', padding: '11px 14px', borderRadius: 8, fontSize: 14, fontFamily: 'var(--ui)', outline: 'none', marginBottom: 12, transition: 'border .2s' }}
      />

      {/* Count */}
      <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)', marginBottom: 10 }}>
        {rtl ? `${filtered.length} سورة` : `${filtered.length} surahs`}
      </div>

      {/* Surah list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {filtered.map(s => {
          const done = completedSurahs.includes(s.n)
          const isLastRead = lastRead?.n === s.n
          return (
            <button key={s.n} onClick={() => openSurah(s)}
              style={{ background: isLastRead ? 'rgba(var(--tint),.08)' : done ? 'rgba(45,155,111,.05)' : 'var(--surface)', border: `1px solid ${isLastRead ? 'rgba(var(--tint),.28)' : done ? 'rgba(45,155,111,.2)' : 'var(--line)'}`, borderRadius: 9, padding: '12px 14px', cursor: 'pointer', textAlign: 'left', transition: 'all .2s', display: 'flex', alignItems: 'center', gap: 12, direction: 'ltr' }}>
              {/* Number */}
              <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(var(--tint),.07)', border: '1px solid rgba(var(--tint),.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontSize: 13, fontFamily: 'var(--ui)', fontWeight: 600, flexShrink: 0 }}>
                {s.n}
              </div>
              {/* Names */}
              <div style={{ flex: 1, minWidth: 0, textAlign: rtl ? 'right' : 'left' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ color: done ? 'rgba(240,232,216,.6)' : 'var(--ink)', fontSize: 15 }}>{s.ar}</span>
                  {isLastRead && <span style={{ background: 'rgba(var(--tint),.15)', color: 'var(--accent)', fontSize: 9, borderRadius: 4, padding: '2px 6px', fontFamily: 'var(--ui)', letterSpacing: 1, flexShrink: 0 }}>LAST READ</span>}
                  {audioPos?.reciter === reciter && audioPos.n === s.n && audioPos.time > 3 && (
                    <span style={{ background: 'rgba(45,155,111,.14)', color: 'var(--mint)', fontSize: 9, borderRadius: 4, padding: '2px 6px', fontFamily: 'var(--ui)', flexShrink: 0 }}>
                      ⏱ {fmtTime(audioPos.time)}
                    </span>
                  )}
                  {done && !isLastRead && <span style={{ color: 'var(--mint)', fontSize: 12 }}>✓</span>}
                </div>
                <div style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'var(--ui)', marginTop: 2 }}>
                  {s.en} · {s.ayahs} {rtl ? 'آية' : 'ayahs'} · {rtl ? (s.type === 'Meccan' ? 'مكية' : 'مدنية') : s.type}
                </div>
              </div>
              {/* Juz + play icon */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, flexShrink: 0 }}>
                <div style={{ color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--ui)' }}>{rtl ? `ج${s.juz}` : `J${s.juz}`}</div>
                <div style={{ color: 'var(--muted)', fontSize: 14 }}>▶</div>
              </div>
            </button>
          )
        })}
      </div>
      <div style={{ height: 24 }} />
    </div>
  )
}

// ── ADHKAR TAB ────────────────────────────────────────────────────────────────
function AdhkarTab({lang,user,setUser,showNotif}) {
  const rtl=lang==='ar'
  const [catId,setCatId]=useState(null)
  const [counts,setCounts]=useState({})
  const [doneSessions,setDoneSessions]=useState({})

  const todayKey=todayStr()

  function isCatDone(id) { return !!doneSessions[`${todayKey}_${id}`] }

  function tap(adhkarId, required) {
    const key=`${catId}_${adhkarId}`
    const cur=(counts[key]||0)+1
    setCounts(p=>({...p,[key]:cur}))
    if(cur>=required) {
      // XP for completing each dhikr
      setUser(u=>({...u,xp:u.xp+5}))
    }
  }

  function resetSession() { setCounts({}); }

  function markSessionDone(id) {
    setDoneSessions(p=>({...p,[`${todayKey}_${id}`]:true}))
    setUser(u=>({...u,xp:u.xp+40,adhkarSessions:(u.adhkarSessions||0)+1}))
    showNotif(t(lang,'a_done'))
    setCatId(null); setCounts({})
  }

  if(catId) {
    const list=ADHKAR[catId]||[]
    const cat=ADHKAR_CATEGORIES.find(c=>c.id===catId)
    const allDone=list.every(a=>(counts[`${catId}_${a.id}`]||0)>=a.count)

    return (
      <div dir={rtl?'rtl':'ltr'} style={{display:'flex',flexDirection:'column',height:'calc(100vh - 70px)'}}>
        {/* Header */}
        <div style={{background:'var(--surface)',borderBottom:'1px solid var(--line)',padding:'52px 20px 14px',flexShrink:0,position:'relative',overflow:'hidden'}}>
          <GeomBg/>
          <div style={{position:'relative',display:'flex',alignItems:'center',gap:12}}>
            <button onClick={()=>{setCatId(null);setCounts({})}} style={{background:'rgba(var(--tint),.1)',border:'1px solid rgba(var(--tint),.2)',color:'var(--accent)',borderRadius:8,padding:'8px 12px',fontSize:13,cursor:'pointer',fontFamily:'var(--ui)',display:'flex',alignItems:'center',gap:6,flexShrink:0}}>
              {rtl?<IcArrow s={16}/>:<IcArrow s={16} left/>}
            </button>
            <div>
              <div style={{color:'var(--accent)',fontSize:13}}>{cat?.emoji} {rtl?cat?.labelAr:cat?.label}</div>
              <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)'}}>{list.length} {rtl?'ذكر':'adhkar'}</div>
            </div>
            <button onClick={resetSession} style={{marginLeft:'auto',background:'none',border:'none',color:'var(--muted)',cursor:'pointer',display:'flex',alignItems:'center',gap:4,fontSize:12,fontFamily:'var(--ui)'}}>
              <IcReset s={14}/> {t(lang,'a_reset')}
            </button>
          </div>
          {/* Overall progress */}
          <div style={{marginTop:12,position:'relative'}}>
            <ProgBar pct={(list.filter(a=>(counts[`${catId}_${a.id}`]||0)>=a.count).length/list.length)*100} color={cat?.color||'var(--accent)'} h={4}/>
          </div>
        </div>

        {/* Adhkar list */}
        <div className="scrl" style={{flex:1,overflowY:'auto',padding:'12px 14px',display:'flex',flexDirection:'column',gap:12}}>
          {list.map((a,i)=>{
            const cur=counts[`${catId}_${a.id}`]||0
            const done=cur>=a.count
            return (
              <div key={a.id} style={{background:done?'rgba(45,155,111,.07)':'var(--surface)',border:`1px solid ${done?'rgba(45,155,111,.3)':'var(--line)'}`,borderRadius:12,padding:16,transition:'all .3s'}}>
                {/* Counter badge */}
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                  <div style={{background:'var(--line)',borderRadius:20,padding:'3px 10px',fontSize:11,fontFamily:'var(--ui)',color:'var(--muted)'}}>
                    {i+1}/{list.length}
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    {done?
                      <div style={{background:'rgba(45,155,111,.15)',color:'var(--mint)',borderRadius:20,padding:'4px 12px',fontSize:12,fontFamily:'var(--ui)'}}>✓</div>
                    :
                      <button onClick={()=>tap(a.id,a.count)} style={{
                        background: cur>0?'rgba(var(--tint),.12)':'rgba(var(--tint),.07)',
                        border:`1px solid ${cur>0?'rgba(var(--tint),.4)':'rgba(var(--tint),.15)'}`,
                        color:'var(--accent)',borderRadius:8,padding:'6px 14px',fontSize:13,fontFamily:'var(--ui)',cursor:'pointer',
                        transition:'all .15s',minWidth:64,textAlign:'center',
                      }}>
                        {a.count===1?t(lang,'a_tap'):`${cur}/${a.count}`}
                      </button>
                    }
                  </div>
                </div>

                {/* Arabic text */}
                <div style={{color:done?'rgba(240,232,216,.6)':'var(--ink)',fontSize:17,lineHeight:1.9,marginBottom:10,direction:'rtl',textAlign:'right',whiteSpace:'pre-line'}}>
                  {a.arabic}
                </div>

                {/* Translation */}
                <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)',lineHeight:1.6,marginBottom:8,fontStyle:'italic'}}>
                  {rtl?a.translationAr:a.translation}
                </div>

                {/* Benefit */}
                <div style={{background:'rgba(var(--tint),.06)',borderRadius:6,padding:'8px 10px',border:'1px solid rgba(var(--tint),.1)'}}>
                  <span style={{color:'var(--accent)',fontSize:10,letterSpacing:1,fontFamily:'var(--ui)'}}>{t(lang,'a_benefit')}: </span>
                  <span style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>{a.benefit}</span>
                </div>
                <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)',marginTop:6}}>
                  {t(lang,'a_source')}: {a.source}
                </div>
              </div>
            )
          })}
          <div style={{height:20}}/>
        </div>

        {/* Complete session button */}
        {allDone&&(
          <div style={{padding:'12px 14px',background:'var(--base)',borderTop:'1px solid var(--line)',flexShrink:0}}>
            <button onClick={()=>markSessionDone(catId)} style={{width:'100%',padding:16,background:'var(--solid)',color:'#fff',border:'none',borderRadius:10,fontSize:15,fontFamily:'Georgia,serif',cursor:'pointer',fontWeight:600}}>
              {t(lang,'a_done')} +40 XP
            </button>
          </div>
        )}
      </div>
    )
  }

  // Category list view
  return (
    <div dir={rtl?'rtl':'ltr'} className="zk-page" style={{paddingTop:52}}>
      <div style={{color:'var(--accent)',fontSize:10,letterSpacing:4,fontFamily:'var(--ui)',marginBottom:4}}>{t(lang,'a_title').toUpperCase()}</div>
      <h2 style={{color:'var(--ink)',fontSize:24,marginBottom:6}}>{t(lang,'a_title')}</h2>
      <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',lineHeight:1.65,marginBottom:22}}>{t(lang,'a_sub')}</p>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
        {ADHKAR_CATEGORIES.map(cat=>{
          const done=isCatDone(cat.id)
          const list=ADHKAR[cat.id]||[]
          return (
            <button key={cat.id} onClick={()=>setCatId(cat.id)}
              style={{background:done?'rgba(45,155,111,.08)':'var(--surface)',border:`2px solid ${done?'rgba(45,155,111,.4)':cat.color+'30'}`,borderRadius:14,padding:'16px 12px',cursor:'pointer',textAlign:'center',transition:'all .2s',display:'flex',flexDirection:'column',alignItems:'center',gap:8}}>
              <div style={{width:50,height:50,borderRadius:12,background:cat.color+'18',border:`1px solid ${cat.color}40`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:24,flexShrink:0}}>
                {cat.emoji}
              </div>
              <div style={{flex:1,width:'100%'}}>
                <div style={{color:done?'var(--mint)':'var(--ink)',fontSize:12,fontWeight:600,marginBottom:3,lineHeight:1.3}}>
                  {rtl?cat.labelAr:cat.label}
                  {done&&<span style={{marginRight:4}}> ✓</span>}
                </div>
                <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{list.length} {rtl?'ذكر':'adhkar'}</div>
              </div>
              {done&&<div style={{color:'var(--mint)',fontSize:10,fontFamily:'var(--ui)'}}>✓ {t(lang,'a_session_done')}</div>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── CHALLENGES TAB ────────────────────────────────────────────────────────────
function ChallengesTab({lang,challenges,setChallenge}) {
  const rtl=lang==='ar'
  return (
    <div dir={rtl?'rtl':'ltr'} className="zk-page" style={{paddingTop:52}}>
      <div style={{color:'var(--accent)',fontSize:10,letterSpacing:4,fontFamily:'var(--ui)',marginBottom:4}}>{t(lang,'ch_title').toUpperCase()}</div>
      <h2 style={{color:'var(--ink)',fontSize:24,marginBottom:6}}>{t(lang,'ch_sub')}</h2>
      <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',lineHeight:1.65,marginBottom:22}}>
        {rtl?'كل تحدٍّ هو عهد مع نفسك. تسجيل الدخول اليومي يُحسب في جميع التحديات النشطة.':'Each challenge is a covenant with yourself. Daily check-in counts toward every active challenge.'}
      </p>

      {challenges.length>0&&(
        <div style={{marginBottom:24}}>
          <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:12}}>{t(lang,'ch_your')}</div>
          {challenges.map(c=>{
            const ch=CHALLENGES_DATA.find(x=>x.id===c.id); if(!ch) return null
            const pct=Math.min((c.daysDone/ch.days)*100,100), done=c.daysDone>=ch.days
            return (
              <Card key={c.id} style={{marginBottom:10,borderColor:done?'rgba(45,155,111,.35)':'rgba(var(--tint),.15)'}}>
                <div style={{display:'flex',gap:12,alignItems:'center',marginBottom:10}}>
                  <span style={{fontSize:24}}>{ch.emoji}</span>
                  <div style={{flex:1}}>
                    <div style={{color:done?'var(--mint)':'var(--ink)',fontSize:14,marginBottom:2}}>{rtl?ch.nameAr:ch.name}</div>
                    <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)'}}>{done?t(lang,'done_badge'):t(lang,'day_of',{d:c.daysDone,t:ch.days})}</div>
                  </div>
                  <div style={{color:'var(--accent)',fontSize:12,fontFamily:'var(--ui)'}}>{Math.round(pct)}%</div>
                </div>
                <ProgBar pct={pct} color={done?'var(--mint)':'linear-gradient(90deg,var(--mint),var(--accent))'}/>
              </Card>
            )
          })}
        </div>
      )}

      <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:12}}>{t(lang,'ch_available')}</div>
      <div style={{display:'flex',flexDirection:'column',gap:10}}>
        {CHALLENGES_DATA.filter(ch=>!challenges.some(c=>c.id===ch.id)).map(ch=>(
          <button key={ch.id} onClick={()=>setChallenge(ch)} style={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:12,padding:16,cursor:'pointer',textAlign:rtl?'right':'left',transition:'all .2s'}}>
            <div style={{display:'flex',alignItems:'center',gap:12}}>
              <span style={{fontSize:24}}>{ch.emoji}</span>
              <div style={{flex:1}}>
                <div style={{color:'var(--ink)',fontSize:14,marginBottom:3}}>{rtl?ch.nameAr:ch.name}</div>
                <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)',marginBottom:4}}>{rtl?ch.descAr:ch.desc}</div>
                <div style={{color:'var(--accent)',fontSize:11,fontFamily:'var(--ui)'}}>{ch.days} {rtl?'يوماً':'days'} · {ch.xp} {t(lang,'xp')}</div>
              </div>
              {rtl?<IcChev s={16} left/>:<IcChev s={16}/>}
            </div>
          </button>
        ))}
        {!CHALLENGES_DATA.some(ch=>!challenges.some(c=>c.id===ch.id))&&(
          <div style={{textAlign:'center',color:'var(--muted)',fontSize:14,fontFamily:'var(--ui)',padding:24}}>{t(lang,'ch_all_done')}</div>
        )}
      </div>
    </div>
  )
}

// ── MENTOR TAB ────────────────────────────────────────────────────────────────
function MentorTab({user,lang,msgs,setMsgs,loading,setLoading,setMentorCount,setUser,showNotif}) {
  const [input,setInput]=useState('')
  const endRef=useRef(null)
  const rtl=lang==='ar'
  const fa=FOCUS_AREAS.find(f=>f.id===user.focusArea)||FOCUS_AREAS[0]
  const lv=getLevelInfo(user.xp)

  // ── Voice input (STT) ────────────────────────────────────────────────────
  const [listening,  setListening]  = useState(false)
  const [ttsOn,      setTtsOn]      = useState(true)   // auto-read AI replies
  const recognizerRef = useRef(null)

  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { showNotif(rtl ? '⚠ المتصفح لا يدعم التعرف على الصوت' : '⚠ Browser does not support voice input'); return }
    const rec = new SR()
    rec.lang = rtl ? 'ar-EG' : 'en-US'
    rec.continuous = false
    rec.interimResults = false
    rec.onstart  = () => setListening(true)
    rec.onend    = () => setListening(false)
    rec.onerror  = () => setListening(false)
    rec.onresult = e => {
      const transcript = e.results[0][0].transcript
      setInput(p => (p + ' ' + transcript).trim())
    }
    recognizerRef.current = rec
    rec.start()
  }

  function stopListening() {
    recognizerRef.current?.stop()
    setListening(false)
  }

  function speak(text) {
    if (!ttsOn || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utt = new SpeechSynthesisUtterance(text)
    utt.lang  = rtl ? 'ar-SA' : 'en-US'
    utt.rate  = 0.92
    utt.pitch = 1.0
    // prefer an Arabic voice if available
    if (rtl) {
      const voices = window.speechSynthesis.getVoices()
      const arVoice = voices.find(v => v.lang.startsWith('ar'))
      if (arVoice) utt.voice = arVoice
    }
    window.speechSynthesis.speak(utt)
  }

  useEffect(()=>{ endRef.current?.scrollIntoView({behavior:'smooth'}) },[msgs])

  async function send() {
    if(!input.trim()||loading) return
    const txt=input.trim(); setInput('')
    const updated=[...msgs,{role:'user',content:txt}]
    setMsgs(updated); setLoading(true)
    try {
      const sys=rtl
        ?`أنت الأستاذ زكّاها، مستشار إسلامي يلتزم المنهج العلمي الصارم.

المستخدم: ${user.name} | التركيز: ${fa.arabic} | الاستمرارية: ${user.streak} يوماً | المستوى: ${lv.name}

🔴 قواعد مطلقة لا استثناء:
١. لا تذكر حديثاً أو دعاءً إلا من: القرآن الكريم، أو الكتب الستة (البخاري، مسلم، أبو داود، الترمذي، النسائي، ابن ماجه)، أو ما صحّحه الألباني أو ابن باز أو ابن عثيمين.
٢. كل نص شرعي يجب أن يُذكر مصدره مباشرة بعده بين قوسين، مثال: (رواه البخاري برقم ٦٣١١) أو (سورة البقرة: ٢٨٦).
٣. الأدعية: لا تذكر إلا الأدعية الواردة في القرآن أو السنة الصحيحة مع مصدرها. إن لم تجد دعاءً موثقاً، قل صراحةً: "لا أعرف دعاءً مأثوراً خاصاً بهذا الموضوع، لكن يمكنك الدعاء بقلبك ولسانك فالدعاء المأثور غير مشترط في كل الأحوال."
٤. إن لم تتذكر المصدر الدقيق، لا تذكر النص مطلقاً. قل: "لا أستطيع التحقق من هذا المصدر الآن."
٥. للفتاوى: استند لـ islamqa.info أو اللجنة الدائمة للبحوث العلمية، واذكر ذلك صراحةً.
٦. لا تخترع أدعية أو صيغ ذكر ولو بنية حسنة.

أسلوبك: دافئ، عملي، اعترف بالمشاعر أولاً، خطوة عملية واحدة في الختام.`
        :`You are Ustadh Zakkaha, an Islamic advisor who strictly follows scholarly methodology.

User: ${user.name} | Focus: ${fa.label} (${fa.arabic}) | Streak: ${user.streak} days | Level: ${lv.name}

🔴 ABSOLUTE RULES — NO EXCEPTIONS:
1. Never quote a hadith, dua, or Quranic verse unless you cite its EXACT authenticated source: the Six Books (Bukhari, Muslim, Abu Dawud, Tirmidhi, Nasai, Ibn Majah), authenticated by Al-Albani, Ibn Baz, Ibn Uthaymin, or the Quran with surah:verse.
2. Every Islamic text MUST be followed by its full reference in parentheses, e.g.: (Bukhari #6311) or (Quran 2:286).
3. Duas: Only cite duas from the Quran or authenticated Sunnah with source. If no appropriate authenticated dua exists, say explicitly: "I don't know an authenticated dua for this specifically — but you may supplicate freely in your own words, as personal dua in any form is always valid and accepted."
4. If you cannot verify the exact source of a text, do NOT quote it. Say: "I cannot verify this source right now."
5. For rulings and fatwas: reference islamqa.info or the Permanent Committee (Al-Lajna Al-Da'ima) and state this.
6. NEVER compose or fabricate duas or dhikr formulas, even with good intention. This is impermissible.

Tone: warm as a father, wise as a scholar, practical as a coach. Acknowledge feelings first. End with ONE practical action only.`

      const res=await appFetch('/api/mentor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:updated.slice(-20),system:sys})})
      const data=await res.json()
      if(!res.ok||data.error) { setMsgs(p=>[...p,{role:'assistant',content:`⚠️ ${data.error||'Server error'}`}]); setLoading(false); return }
      const reply=data.content?.[0]?.text
      if(!reply) { setMsgs(p=>[...p,{role:'assistant',content:'⚠️ Empty response. Please try again.'}]); setLoading(false); return }
      setMsgs(p=>[...p,{role:'assistant',content:reply}])
      setMentorCount(p=>p+1)
      setUser(p=>({...p,xp:p.xp+10}))
      speak(reply)
    } catch(e) {
      setMsgs(p=>[...p,{role:'assistant',content:`⚠️ ${e.message||'Network error'}`}])
    }
    setLoading(false)
  }

  const starters=rtl
    ?['كيف أتغلب على الكسل وأبني روتيناً يومياً؟','أعاني من كثرة التفكير والقلق، كيف أتعامل مع ذلك؟','ما الخطوة العملية الأولى لتطوير أخلاقي؟']
    :['How do I build a consistent daily routine with ibadah?','I struggle with anxiety and overthinking. What does Islam say?','What is the first practical step to improve my character?']

  // ── Dorar Hadith search ──────────────────────────────────────────────────
  const [hadithQ,     setHadithQ]    = useState('')
  const [hadithRes,   setHadithRes]  = useState(null)
  const [hadithLoad,  setHadithLoad] = useState(false)

  async function searchHadith() {
    if (!hadithQ.trim()) return
    setHadithLoad(true); setHadithRes(null)
    const results = await fetchDorar(hadithQ, 5)
    setHadithRes(results || [])
    setHadithLoad(false)
  }

  function insertHadithToInput(h) {
    const cite = rtl
      ? `أريد نصيحة مرتبطة بهذا الحديث: "${h.text}" — ${h.source}`
      : `Please give advice related to this hadith: "${h.text}" — ${h.source}`
    setInput(cite)
    setHadithRes(null); setHadithQ('')
  }

  return (
    <div style={{display:'flex',flexDirection:'column',height:'calc(100vh - 70px)'}} className="zk-mentor-h" dir={rtl?'rtl':'ltr'}>
      <div style={{background:'var(--surface)',borderBottom:'1px solid var(--line)',padding:'52px 20px 10px',flexShrink:0,position:'relative',overflow:'hidden'}}>
        <GeomBg/>
        <div style={{position:'relative',display:'flex',alignItems:'center',gap:12,marginBottom:10}}>
          <div style={{width:44,height:44,borderRadius:'50%',background:'rgba(var(--tint),.1)',border:'1px solid rgba(var(--tint),.3)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,flexShrink:0}}>🔮</div>
          <div>
            <div style={{color:'var(--ink)',fontSize:15}}>{t(lang,'m_name')}</div>
            <div style={{color:'var(--accent)',fontSize:11,fontFamily:'var(--ui)'}}>{t(lang,'m_sub')}</div>
          </div>
        </div>
        {/* ── Permanent disclaimer ── */}
        <div style={{position:'relative',background:'rgba(224,112,80,.08)',border:'1px solid rgba(224,112,80,.25)',borderRadius:8,padding:'8px 12px',display:'flex',alignItems:'flex-start',gap:8}}>
          <span style={{color:'var(--error)',fontSize:14,flexShrink:0,marginTop:1}}>⚠️</span>
          <div style={{color:'var(--error)',fontSize:11,fontFamily:'var(--ui)',lineHeight:1.6}}>
            {rtl
              ?'تحقق دائماً من المصادر — هذا مساعد ذكي وليس عالم دين. كل نص شرعي يجب التثبت منه من مصادره الأصلية.'
              :'Always verify sources — this is an AI assistant, not a religious scholar. Every Islamic text must be checked against original sources.'}
          </div>
        </div>
      </div>

      <div className="scrl" style={{flex:1,overflowY:'auto',padding:'16px 14px',display:'flex',flexDirection:'column',gap:12}}>
        {msgs.length===0&&(
          <div style={{textAlign:'center',padding:'28px 14px'}}>
            <div style={{fontSize:36,marginBottom:12}}>🌿</div>
            <div style={{color:'var(--ink)',fontSize:16,marginBottom:6}}>{t(lang,'m_greeting')}, {user.name}</div>
            <div style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',lineHeight:1.7,marginBottom:20}}>{t(lang,'m_intro')}</div>
            {starters.map(q=>(
              <button key={q} onClick={()=>setInput(q)} style={{display:'block',width:'100%',background:'rgba(var(--tint),.06)',border:'1px solid rgba(var(--tint),.14)',borderRadius:8,padding:'11px 14px',color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',cursor:'pointer',marginBottom:8,textAlign:rtl?'right':'left',lineHeight:1.5,transition:'all .2s'}}>
                {q}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m,i)=>(
          <div key={i} style={{
            maxWidth:'86%',padding:'12px 15px',fontSize:14,lineHeight:1.8,
            fontFamily:m.role==='assistant'?'Georgia,serif':'system-ui',
            alignSelf:m.role==='user'?'flex-end':'flex-start',
            background:m.role==='user'?'rgba(var(--tint),.1)':'var(--surface)',
            border:`1px solid ${m.role==='user'?'rgba(var(--tint),.2)':'var(--line)'}`,
            borderRadius:m.role==='user'?'16px 16px 4px 16px':'16px 16px 16px 4px',
            color:m.role==='user'?'var(--ink)':'var(--ink)',
            whiteSpace:'pre-wrap',direction:rtl?'rtl':'ltr',
          }}>{m.content}</div>
        ))}
        {loading&&(
          <div style={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:'16px 16px 16px 4px',padding:'14px 16px',maxWidth:'55%',alignSelf:'flex-start',display:'flex',gap:6}}>
            {[0,.2,.4].map(d=><div key={d} style={{width:8,height:8,background:'var(--mint)',borderRadius:'50%',animation:`pulse 1.2s ease-in-out ${d}s infinite`}}/>)}
          </div>
        )}
        <div ref={endRef}/>
      </div>

      {/* ── Dorar Hadith Results Panel — sibling above input bar ── */}
      {hadithRes !== null && (
        <div style={{flexShrink:0,background:'var(--base)',borderTop:'1px solid rgba(var(--tint),.2)',maxHeight:220,overflowY:'auto',padding:'10px 12px'}}>
          <div style={{color:'var(--accent)',fontSize:10,letterSpacing:2,fontFamily:'var(--ui)',marginBottom:8}}>
            {rtl ? `📿 نتائج الدرر السنية (${hadithRes.length})` : `📿 Dorar results (${hadithRes.length})`}
          </div>
          {hadithLoad && <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)',padding:'8px 0'}}>{rtl?'جارٍ البحث...':'Searching...'}</div>}
          {!hadithLoad && hadithRes.length === 0 && (
            <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>{rtl?'لا نتائج — جرب كلمة أخرى':'No results — try another keyword'}</div>
          )}
          {hadithRes.map((h,i) => (
            <button key={i} onClick={()=>insertHadithToInput(h)}
              style={{display:'block',width:'100%',background:'rgba(var(--tint),.05)',border:'1px solid rgba(var(--tint),.12)',borderRadius:8,padding:'10px 12px',marginBottom:6,cursor:'pointer',textAlign:'right',direction:'rtl'}}>
              <div style={{color:'var(--ink)',fontSize:13,lineHeight:1.7,fontFamily:"'Amiri',Georgia,serif",marginBottom:4,whiteSpace:'pre-wrap',textAlign:'right'}}>
                {h.text?.replace(/<[^>]+>/g,'').slice(0,180)}{h.text?.length>180?'...':''}
              </div>
              <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                {h.narrator&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>رواه: {h.narrator}</span>}
                {h.grade&&<span style={{color:'var(--mint)',fontSize:10,fontFamily:'var(--ui)',background:'rgba(45,155,111,.1)',padding:'1px 6px',borderRadius:4}}>{h.grade}</span>}
                {h.source&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{h.source}</span>}
              </div>
              <div style={{color:'var(--accent)',fontSize:9,fontFamily:'var(--ui)',marginTop:4}}>{rtl?'اضغط لاستشارة المرشد ←':'Tap to ask mentor →'}</div>
            </button>
          ))}
          <button onClick={()=>{setHadithRes(null);setHadithQ('')}}
            style={{background:'none',border:'none',color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)',cursor:'pointer',padding:'4px 0'}}>
            {rtl?'✕ إغلاق':'✕ Close'}
          </button>
        </div>
      )}

      {/* ── Input bar ── */}
      <div style={{flexShrink:0,background:'var(--surface)',borderTop:'1px solid var(--line)',padding:'10px 12px',display:'flex',gap:9,alignItems:'flex-end'}}>
        {/* TTS toggle */}
        <button onClick={()=>{ setTtsOn(p=>!p); if(window.speechSynthesis) window.speechSynthesis.cancel() }}
          title={rtl?'تشغيل/إيقاف الصوت':'Toggle voice output'}
          style={{width:38,height:38,borderRadius:'50%',border:`1px solid ${ttsOn?'rgba(45,155,111,.4)':'var(--line)'}`,background:ttsOn?'rgba(45,155,111,.12)':'transparent',color:ttsOn?'var(--mint)':'var(--muted)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:15,transition:'all .2s'}}>
          {ttsOn ? '🔊' : '🔇'}
        </button>

        {/* Dorar hadith search toggle */}
        <button onClick={()=>{ if(hadithRes!==null){setHadithRes(null);setHadithQ('')}else{setHadithRes([])} }}
          title={rtl?'بحث في الحديث النبوي (الدرر السنية)':'Search Hadith (Dorar)'}
          style={{width:38,height:38,borderRadius:'50%',border:`1px solid ${hadithRes!==null?'rgba(var(--tint),.4)':'var(--line)'}`,background:hadithRes!==null?'rgba(var(--tint),.1)':'transparent',color:hadithRes!==null?'var(--accent)':'var(--muted)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:15,transition:'all .2s'}}>
          📿
        </button>

        {/* Hadith search input OR message input */}
        {hadithRes !== null ? (
          <div style={{flex:1,display:'flex',gap:6}}>
            <input value={hadithQ} onChange={e=>setHadithQ(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter')searchHadith()}}
              placeholder={rtl?'ابحث في الحديث النبوي...':'Search hadith...'}
              dir="rtl"
              style={{flex:1,background:'rgba(255,255,255,.05)',border:'1px solid rgba(var(--tint),.25)',color:'var(--ink)',padding:'10px 14px',borderRadius:22,fontSize:14,fontFamily:'var(--ui)',outline:'none'}}
            />
            <button onClick={searchHadith} disabled={!hadithQ.trim()||hadithLoad}
              style={{width:44,height:44,borderRadius:'50%',border:'none',background:hadithQ.trim()?'var(--accent)':'var(--line)',color:hadithQ.trim()?'var(--base)':'var(--muted)',cursor:hadithQ.trim()?'pointer':'default',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:16}}>
              {hadithLoad?'⏳':'🔍'}
            </button>
          </div>
        ) : (
          <textarea value={input} onChange={e=>setInput(e.target.value)} placeholder={t(lang,'m_ph')} rows={1}
            style={{flex:1,background:'rgba(255,255,255,.05)',border:'1px solid var(--line)',color:'var(--ink)',padding:'12px 14px',borderRadius:22,fontSize:14,fontFamily:'var(--ui)',resize:'none',outline:'none',minHeight:44,maxHeight:110,lineHeight:1.5,direction:rtl?'rtl':'ltr'}}
            onKeyDown={e=>{ if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()} }}
            onInput={e=>{e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,110)+'px'}}
          />
        )}

        {/* Mic button */}
        <button onClick={listening ? stopListening : startListening}
          title={rtl?'تحدث للمرشد':'Voice input'}
          style={{width:44,height:44,borderRadius:'50%',border:`1px solid ${listening?'rgba(var(--tint),.5)':'var(--line)'}`,background:listening?'rgba(var(--tint),.15)':'transparent',color:listening?'var(--accent)':'var(--muted)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:18,transition:'all .2s',animation:listening?'pulse 1s ease-in-out infinite':undefined}}>
          {listening ? '⏹' : '🎤'}
        </button>

        {hadithRes === null && (
          <button onClick={send} disabled={!input.trim()||loading} style={{width:44,height:44,borderRadius:'50%',border:'none',flexShrink:0,background:input.trim()&&!loading?'var(--accent)':'var(--line)',color:input.trim()&&!loading?'var(--base)':'var(--muted)',cursor:input.trim()&&!loading?'pointer':'default',display:'flex',alignItems:'center',justifyContent:'center',transition:'all .2s'}}>
            <IcSend s={17}/>
          </button>
        )}
      </div>
    </div>
  )
}

// ── JOURNAL TAB ───────────────────────────────────────────────────────────────
function JournalTab({lang,journals,view,setView,prompt,setPrompt,setJournals,setUser,showNotif}) {
  const [text,setText]=useState('')
  const [reading,setReading]=useState(null)
  const rtl=lang==='ar'

  function save() {
    if(!text.trim()) return
    setJournals(p=>[{id:Date.now(),date:todayStr(),prompt,content:text.trim()},...p])
    setUser(u=>({...u,xp:u.xp+30}))
    setText(''); setView('list'); setPrompt('')
    showNotif(rtl?'تم الحفظ ✨ +٣٠ نقطة':'Saved ✨ +30 XP')
  }

  if(reading) return (
    <div style={{padding:'24px',minHeight:'100vh'}} dir={rtl?'rtl':'ltr'}>
      <button onClick={()=>setReading(null)} style={{background:'none',border:'none',color:'var(--muted)',cursor:'pointer',display:'flex',alignItems:'center',gap:8,fontSize:14,fontFamily:'var(--ui)',marginBottom:22,padding:0}}>
        {rtl?<IcArrow s={16}/>:<IcArrow s={16} left/>} {t(lang,'j_back')}
      </button>
      <div style={{color:'var(--accent)',fontSize:10,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:6}}>{fmtDate(reading.date,lang)}</div>
      <div style={{color:'var(--muted)',fontSize:13,fontStyle:'italic',lineHeight:1.6,marginBottom:16,paddingBottom:14,borderBottom:'1px solid var(--line)'}}>{reading.prompt}</div>
      <div style={{color:'var(--ink)',fontSize:16,lineHeight:1.85,whiteSpace:'pre-wrap'}}>{reading.content}</div>
    </div>
  )

  if(view==='write') return (
    <div style={{padding:'24px',display:'flex',flexDirection:'column',minHeight:'100vh'}} dir={rtl?'rtl':'ltr'}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:22}}>
        <button onClick={()=>setView('list')} style={{background:'none',border:'none',color:'var(--muted)',cursor:'pointer',padding:0,display:'flex',alignItems:'center',gap:6,fontSize:14,fontFamily:'var(--ui)'}}>
          {rtl?<IcArrow s={16}/>:<IcArrow s={16} left/>} {t(lang,'j_cancel')}
        </button>
        <div style={{color:'var(--accent)',fontSize:10,letterSpacing:3,fontFamily:'var(--ui)'}}>{fmtDate(todayStr(),lang)}</div>
      </div>
      <div style={{background:'rgba(var(--tint),.06)',border:'1px solid rgba(var(--tint),.18)',borderRadius:8,padding:'13px 15px',marginBottom:18}}>
        <div style={{color:'var(--accent)',fontSize:9,letterSpacing:2,fontFamily:'var(--ui)',marginBottom:5}}>{t(lang,'j_prompt')}</div>
        <div style={{color:'var(--ink)',fontSize:15,fontStyle:'italic',lineHeight:1.65}}>{prompt}</div>
      </div>
      <textarea value={text} onChange={e=>setText(e.target.value)} placeholder={t(lang,'j_ph')} autoFocus
        style={{flex:1,minHeight:240,background:'rgba(255,255,255,.04)',border:'1px solid var(--line)',color:'var(--ink)',padding:14,borderRadius:8,fontSize:15,fontFamily:'Georgia,serif',resize:'none',outline:'none',lineHeight:1.75,direction:rtl?'rtl':'ltr'}}/>
      <div style={{marginTop:16,display:'grid',gridTemplateColumns:'1fr 2fr',gap:12}}>
        <button onClick={()=>{const p=JOURNAL_PROMPTS[lang]||JOURNAL_PROMPTS.en;setPrompt(p[Math.floor(Math.random()*p.length)])}}
          style={{background:'rgba(var(--tint),.08)',border:'1px solid rgba(var(--tint),.2)',color:'var(--accent)',borderRadius:8,padding:13,fontSize:13,fontFamily:'var(--ui)',cursor:'pointer'}}>
          {t(lang,'j_new_prompt')}
        </button>
        <button onClick={save} disabled={!text.trim()} style={{background:text.trim()?'var(--accent)':'var(--line)',color:text.trim()?'var(--base)':'var(--muted)',border:'none',borderRadius:8,padding:13,fontSize:14,fontFamily:'Georgia,serif',cursor:text.trim()?'pointer':'default',fontWeight:600}}>
          {t(lang,'j_save')}
        </button>
      </div>
    </div>
  )

  return (
    <div className="zk-page" style={{paddingTop:52}} dir={rtl?'rtl':'ltr'}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:20}}>
        <div>
          <div style={{color:'var(--accent)',fontSize:10,letterSpacing:4,fontFamily:'var(--ui)',marginBottom:4}}>{t(lang,'j_title').toUpperCase()}</div>
          <h2 style={{color:'var(--ink)',fontSize:24,marginBottom:4}}>{t(lang,'j_sub')}</h2>
          <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>{journals.length} {rtl?'مقالة':'entries'}</div>
        </div>
        <button onClick={()=>{const p=JOURNAL_PROMPTS[lang]||JOURNAL_PROMPTS.en;setPrompt(p[Math.floor(Math.random()*p.length)]);setView('write')}}
          style={{background:'var(--accent)',color:'var(--base)',border:'none',borderRadius:8,padding:'11px 16px',fontSize:13,fontFamily:'Georgia,serif',cursor:'pointer',fontWeight:600,whiteSpace:'nowrap'}}>
          {t(lang,'j_new')}
        </button>
      </div>

      {!journals.some(j=>j.date===todayStr())&&(
        <div onClick={()=>{const p=JOURNAL_PROMPTS[lang]||JOURNAL_PROMPTS.en;setPrompt(p[Math.floor(Math.random()*p.length)]);setView('write')}}
          style={{background:'rgba(var(--tint),.06)',border:'1px solid rgba(var(--tint),.2)',borderRadius:12,padding:16,marginBottom:16,cursor:'pointer'}}>
          <div style={{color:'var(--accent)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:6}}>{t(lang,'j_today_cta')}</div>
          <div style={{color:'var(--ink)',fontSize:14,fontStyle:'italic',lineHeight:1.6,marginBottom:8}}>{(JOURNAL_PROMPTS[lang]||JOURNAL_PROMPTS.en)[new Date().getDay()%10]}</div>
          <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>{t(lang,'j_tap')}</div>
        </div>
      )}

      {journals.length===0?(
        <div style={{textAlign:'center',padding:'44px 20px'}}>
          <div style={{fontSize:42,marginBottom:12}}>📜</div>
          <div style={{color:'var(--muted)',fontSize:14,fontFamily:'var(--ui)',lineHeight:1.7,whiteSpace:'pre-line'}}>{t(lang,'j_empty')}</div>
        </div>
      ):(
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          {journals.map(j=>(
            <button key={j.id} onClick={()=>setReading(j)} style={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:12,padding:16,cursor:'pointer',textAlign:rtl?'right':'left',transition:'all .2s'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:5}}>
                <div style={{color:'var(--accent)',fontSize:10,letterSpacing:2,fontFamily:'var(--ui)'}}>{fmtDate(j.date,lang)}</div>
                {rtl?<IcChev s={14} left/>:<IcChev s={14}/>}
              </div>
              <div style={{color:'var(--muted)',fontSize:12,fontStyle:'italic',marginBottom:6,lineHeight:1.4}}>{j.prompt}</div>
              <div style={{color:'var(--ink)',fontSize:13,lineHeight:1.6,overflow:'hidden',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>{j.content}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── REFERRAL MODAL ────────────────────────────────────────────────────────────
function ReferralModal({user,lang,onClose,showNotif}) {
  const rtl=lang==='ar'
  const code=(user.name?.slice(0,4).toUpperCase().replace(/\s/g,'')||'ZAKK')+(user.refCode||'1234')
  const link=`${SITE_URL}?ref=${code}`
  const [copied,setCopied]=useState(false)

  function copy() {
    navigator.clipboard.writeText(link).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2000)}).catch(()=>showNotif(link))
  }

  return (
    <Overlay onClose={onClose}>
      <div style={{textAlign:'center',marginBottom:22}} dir={rtl?'rtl':'ltr'}>
        <div style={{fontSize:38,marginBottom:10}}>🔗</div>
        <h3 style={{color:'var(--ink)',fontSize:21,marginBottom:6}}>{t(lang,'ref_title')}</h3>
        <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',lineHeight:1.65}}>{t(lang,'ref_desc')}</p>
      </div>
      <div style={{background:'rgba(var(--tint),.06)',border:'1px solid rgba(var(--tint),.18)',borderRadius:8,padding:14,marginBottom:14,textAlign:'center'}}>
        <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:6}}>{t(lang,'ref_code')}</div>
        <div style={{color:'var(--accent)',fontSize:20,fontFamily:'Georgia,serif',letterSpacing:4,marginBottom:6}}>{code}</div>
        <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)',wordBreak:'break-all'}}>{link}</div>
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:10}}>
        <button onClick={copy} style={{width:'100%',padding:15,background:copied?'var(--mint)':'var(--accent)',color:'var(--base)',border:'none',borderRadius:8,fontSize:14,fontFamily:'Georgia,serif',cursor:'pointer',fontWeight:600,display:'flex',alignItems:'center',justifyContent:'center',gap:8,transition:'all .2s'}}>
          {copied?<><IcCheck s={16}/> {t(lang,'ref_copied')}</>:<><IcCopy/> {t(lang,'ref_copy')}</>}
        </button>
        <button onClick={()=>window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(t(lang,'ref_msg',{link}))}`)+'_blank'}
          style={{width:'100%',padding:14,background:'rgba(37,211,102,.85)',color:'#fff',border:'none',borderRadius:8,fontSize:14,fontFamily:'var(--ui)',cursor:'pointer',fontWeight:600,display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
          <span style={{fontSize:16}}>📱</span> {t(lang,'ref_wa')}
        </button>
        <button onClick={onClose} style={{width:'100%',padding:12,background:'transparent',color:'var(--muted)',border:'1px solid var(--line)',borderRadius:8,fontSize:14,fontFamily:'var(--ui)',cursor:'pointer'}}>
          {t(lang,'ref_close')}
        </button>
      </div>
    </Overlay>
  )
}

// ── SUPPORT MODAL ─────────────────────────────────────────────────────────────
function SupportModal({lang,onClose}) {
  const rtl=lang==='ar'
  const [mode,setMode]=useState('once')
  const [amount,setAmount]=useState(10)
  const [paying,setPaying]=useState(false)
  const [err,setErr]=useState(null)
  const [payUrl,setPayUrl]=useState(null)   // generated URL ready to tap

  useEffect(()=>{
    if(mobileDevice())return
    // Production Lightbox JS — from Paysky docs: cube.paysky.io:6006/js/LightBox.js
    const lbUrl = 'https://cube.paysky.io:6006/js/LightBox.js'
    if(!document.querySelector(`script[src="${lbUrl}"]`)){
      const s=document.createElement('script'); s.src=lbUrl; s.async=true; document.head.appendChild(s)
    }
  },[])

  async function preparePayment() {
    setPaying(true); setErr(null); setPayUrl(null)
    try {
      const ref='ZK'+Date.now()
      // dateTime is now generated server-side in correct format (YYYYMMDDHHmm)
      const res=await appFetch('/api/payment',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({amount:amount*100, merchantReference:ref})})
      const data=await res.json()
      if(data.error) throw new Error(data.error)

      // Try Lightbox first (per Paysky docs: param names are MID, TID, AmountTrxn, TrxDateTime)
      const LB=window.Lightbox
      if(LB?.Checkout){
        // Per Paysky docs: configure is a property assignment, NOT a function call
        LB.Checkout.configure = {
          MID:               data.merchantId,
          TID:               data.terminalId,
          AmountTrxn:        data.amount,
          MerchantReference: ref,
          TrxDateTime:       data.dateTime,
          SecureHash:        data.secureHash,
          completeCallback:  ()=>{ onClose() },
          errorCallback:     ()=>{ setErr(rtl?'فشل الدفع. حاول مرة أخرى.':'Payment failed. Please try again.'); setPaying(false) },
          cancelCallback:    ()=>{ setPaying(false) },
        }
        LB.Checkout.showLightbox()
        setPaying(false)
      } else {
        // Fallback: direct payment page link — user taps it (no popup blocker risk)
        const url=`https://pgw.paysky.io/PaymentPage?MerchantId=${data.merchantId}&TerminalId=${data.terminalId}&Amount=${data.amount}&MerchantReference=${ref}&DateTimeLocalTrxn=${data.dateTime}&SecureHash=${data.secureHash}`
        setPayUrl(url)
        setPaying(false)
      }
    } catch(e){ setErr(e.message); setPaying(false) }
  }

  return (
    <Overlay onClose={onClose}>
      <div style={{textAlign:'center',marginBottom:18}} dir={rtl?'rtl':'ltr'}>
        <div style={{fontSize:36,marginBottom:8}}>❤️</div>
        <h3 style={{color:'var(--ink)',fontSize:20,marginBottom:4}}>{t(lang,'sup_title')}</h3>
        <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',lineHeight:1.6}}>{t(lang,'sup_sub')}</p>
      </div>

      <div style={{marginBottom:16}} dir={rtl?'rtl':'ltr'}>
        <div style={{color:'var(--muted)',fontSize:10,letterSpacing:2,fontFamily:'var(--ui)',marginBottom:10,textAlign:'center'}}>{t(lang,'sup_split')}</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
          <div style={{background:'rgba(var(--tint),.06)',border:'1px solid rgba(var(--tint),.2)',borderRadius:10,padding:14,textAlign:'center'}}>
            <div style={{fontSize:24,marginBottom:4}}>💻</div>
            <div style={{color:'var(--accent)',fontSize:26,fontFamily:'Georgia,serif',fontWeight:'bold'}}>20%</div>
            <div style={{color:'var(--ink)',fontSize:12,fontFamily:'var(--ui)',marginTop:4,marginBottom:4,fontWeight:600}}>{t(lang,'sup_dev')}</div>
            <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)',lineHeight:1.4}}>{t(lang,'sup_dev_d')}</div>
          </div>
          <div style={{background:'rgba(45,155,111,.06)',border:'1px solid rgba(45,155,111,.22)',borderRadius:10,padding:14,textAlign:'center'}}>
            <div style={{fontSize:24,marginBottom:4}}>🕌</div>
            <div style={{color:'var(--mint)',fontSize:26,fontFamily:'Georgia,serif',fontWeight:'bold'}}>80%</div>
            <div style={{color:'var(--ink)',fontSize:12,fontFamily:'var(--ui)',marginTop:4,marginBottom:4,fontWeight:600}}>{t(lang,'sup_charity')}</div>
            <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)',lineHeight:1.4}}>{t(lang,'sup_charity_d')}</div>
          </div>
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:14}} dir={rtl?'rtl':'ltr'}>
        {['once','monthly'].map(m=>(
          <button key={m} onClick={()=>setMode(m)} style={{padding:10,borderRadius:6,border:`1px solid ${mode===m?'var(--accent)':'var(--line)'}`,background:mode===m?'rgba(var(--tint),.1)':'transparent',color:mode===m?'var(--accent)':'var(--muted)',fontSize:13,fontFamily:'var(--ui)',cursor:'pointer',transition:'all .2s'}}>
            {t(lang,`sup_${m}`)}
          </button>
        ))}
      </div>

      {/* Free amount entry — no minimum */}
      <div style={{marginBottom:16}} dir={rtl?'rtl':'ltr'}>
        <div style={{color:'var(--muted)',fontSize:10,letterSpacing:2,fontFamily:'var(--ui)',marginBottom:8,textAlign:'center'}}>{rtl?'المبلغ بالجنيه المصري':'AMOUNT IN EGP'}</div>
        <div style={{display:'flex',alignItems:'center',background:'var(--surface)',border:'1px solid rgba(var(--tint),.3)',borderRadius:8,overflow:'hidden'}}>
          <span style={{color:'var(--accent)',fontSize:16,fontFamily:'Georgia,serif',padding:'0 12px',flexShrink:0}}>ج.م</span>
          <input type="number" min="1" step="1"
            value={amount===0?'':amount}
            onChange={e=>setAmount(Number(e.target.value)||0)}
            placeholder={rtl?'أدخل المبلغ':'Enter amount'}
            style={{flex:1,background:'transparent',border:'none',color:'var(--ink)',padding:'13px 10px',fontSize:20,fontFamily:'Georgia,serif',outline:'none',textAlign:'center',direction:'ltr'}}
          />
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:6,marginTop:8}}>
          {[20,50,100,200].map(a=>(
            <button key={a} onClick={()=>setAmount(a)} style={{padding:'8px 0',borderRadius:6,border:`1px solid ${amount===a?'var(--accent)':'var(--line)'}`,background:amount===a?'rgba(var(--tint),.1)':'transparent',color:amount===a?'var(--accent)':'var(--muted)',fontSize:13,fontFamily:'var(--ui)',cursor:'pointer'}}>
              {a}
            </button>
          ))}
        </div>
      </div>

      {err&&<div style={{background:'rgba(181,69,27,.1)',border:'1px solid rgba(181,69,27,.25)',borderRadius:8,padding:'9px 12px',marginBottom:12,color:'var(--error)',fontSize:13,fontFamily:'var(--ui)',textAlign:'center'}}>{err}</div>}

      {payUrl ? (
        <a href={payUrl} target="_blank" rel="noreferrer"
          style={{display:'block',width:'100%',padding:15,background:'var(--solid)',color:'#fff',borderRadius:8,fontSize:15,fontFamily:'Georgia,serif',fontWeight:700,textDecoration:'none',textAlign:'center',marginBottom:8,boxSizing:'border-box'}}>
          {rtl ? '✓ اضغط هنا للدفع الآن 💳' : '✓ Tap here to pay now 💳'}
        </a>
      ) : (
        <button onClick={preparePayment} disabled={paying} style={{width:'100%',padding:15,background:paying?'var(--line)':'var(--accent)',color:paying?'var(--muted)':'var(--base)',border:'none',borderRadius:8,fontSize:14,fontFamily:'Georgia,serif',cursor:paying?'default':'pointer',fontWeight:600,transition:'all .2s'}}>
          {paying?(rtl?'...جارٍ تجهيز رابط الدفع':'Preparing payment link...'):t(lang,'sup_donate',{a:`${amount} EGP${mode==='monthly'?'/mo':''}`})}
        </button>
      )}
      <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)',textAlign:'center',margin:'10px 0',lineHeight:1.5}}>{t(lang,'sup_secure')}</div>
      <button onClick={onClose} style={{width:'100%',padding:11,background:'transparent',color:'var(--muted)',border:'1px solid var(--line)',borderRadius:8,fontSize:13,fontFamily:'var(--ui)',cursor:'pointer'}}>{t(lang,'sup_close')}</button>
    </Overlay>
  )
}

// ── CHALLENGE MODAL ───────────────────────────────────────────────────────────
function ChallengeModal({ch,lang,active,onStart,onClose}) {
  const rtl=lang==='ar'
  return (
    <Overlay onClose={onClose}>
      <div style={{textAlign:'center',marginBottom:18}} dir={rtl?'rtl':'ltr'}>
        <div style={{fontSize:46,marginBottom:7}}>{ch.emoji}</div>
        <h3 style={{color:'var(--ink)',fontSize:21,marginBottom:4}}>{rtl?ch.nameAr:ch.name}</h3>
        <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)',marginBottom:14}}>{ch.days} {rtl?'يوماً':'days'} · {ch.xp} {t(lang,'xp')}</div>
        <div style={{background:'rgba(var(--tint),.07)',border:'1px solid rgba(var(--tint),.15)',borderRadius:8,padding:'11px 14px',marginBottom:14}}>
          <div style={{color:'var(--accent)',fontSize:14,fontStyle:'italic',lineHeight:1.6}}>{ch.verse}</div>
        </div>
        <p style={{color:'var(--muted)',fontSize:13,fontFamily:'var(--ui)',lineHeight:1.6}}>{rtl?ch.descAr:ch.desc}</p>
      </div>
      {active?
        <div style={{textAlign:'center',color:'var(--mint)',fontSize:14,fontFamily:'var(--ui)',padding:10}}>{t(lang,'ch_already')}</div>
      :
        <button onClick={()=>onStart(ch.id)} style={{width:'100%',padding:15,background:'var(--accent)',color:'var(--base)',border:'none',borderRadius:8,fontSize:14,fontFamily:'Georgia,serif',cursor:'pointer',fontWeight:600}}>
          {t(lang,'ch_accept')}
        </button>
      }
      <button onClick={onClose} style={{width:'100%',padding:11,background:'transparent',color:'var(--muted)',border:'1px solid var(--line)',borderRadius:8,fontSize:13,fontFamily:'var(--ui)',cursor:'pointer',marginTop:8}}>{t(lang,'ch_cancel')}</button>
    </Overlay>
  )
}

// ── PROFILE TAB ───────────────────────────────────────────────────────────────
function ReminderVoice({rtl}) {
  const [enabled,setEnabled] = useState(()=>S.get('zk:spokenReminder') !== false)
  const [error,setError] = useState(false)
  function preview() {
    setError(false)
    speakReminder(true,()=>setError(true))
  }
  return <Card style={{marginBottom:12}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10}}>
      <label style={{color:'var(--ink)',fontSize:14}}>
        <input type="checkbox" checked={enabled} style={{accentColor:'var(--mint)',marginInlineEnd:8}}
          onChange={e=>{
            const on=e.target.checked
            S.set('zk:spokenReminder',on)
            setEnabled(on)
            if(on) preview()
          }}/>
        {rtl?'صوت التذكير':'Spoken reminder'} · صَلِّ على محمد ﷺ
      </label>
      <button onClick={preview} style={{background:'var(--solid)',color:'#fff',border:0,borderRadius:8,padding:'9px 12px',cursor:'pointer'}}>
        {rtl?'جرّب الصوت':'Preview'}
      </button>
    </div>
    <div style={{color:'var(--muted)',fontSize:12,marginTop:8}}>
      {rtl?'يعمل أثناء فتح التطبيق. عند إغلاقه يُستخدم صوت إشعارات الجهاز.':'Works while the app is open. When closed, the device controls notification sounds.'}
    </div>
    {error && <div role="alert" style={{color:'var(--error)'}}>{rtl?'تعذّر النطق. تأكد من وجود صوت عربي في إعدادات الجهاز والسماح بالصوت.':'Unable to speak. Check your Arabic voice and browser sound permissions.'}</div>}
  </Card>
}

function ProfileTab({prayerPanel,user,setUser,lang,journals,challenges,badges,mentorCount,khatma,openSupport,openReferral,notifPerm,requestNotifs,quranDL,downloadQuran,hijriToday}) {
  const rtl=lang==='ar'
  const lv=getLevelInfo(user.xp), xpPct=Math.min((user.xp/lv.next)*100,100)
  const fa=FOCUS_AREAS.find(f=>f.id===user.focusArea)||FOCUS_AREAS[0]

  const [alias,rename]=useState(user.name)
  const [focus,choose]=useState(user.focusArea)
  // ── Nawawi 40 ────────────────────────────────────────────────────────────
  const [nawawiOpen,  setNawawiOpen]  = useState(false)
  const [nawawiIdx,   setNawawiIdx]   = useState(0)
  const [nawawiH,     setNawawiH]     = useState(null)
  const [nawawiLoad,  setNawawiLoad]  = useState(false)

  const NAWAWI_TERMS = [
    'إنما الأعمال بالنيات','الإسلام على خمس','الحلال بين والحرام بين',
    'الدين النصيحة','دع ما يريبك','من حسن إسلام المرء ترك ما لا يعنيه',
    'لا يؤمن أحدكم حتى يحب لأخيه','احفظ الله يحفظك','اتق الله حيثما كنت',
    'لا تغضب','لا ضرر ولا ضرار','الطهور شطر الإيمان',
    'من رأى منكم منكرا','إن الله كتب الإحسان','استفت قلبك',
    'كن في الدنيا كأنك غريب','إن الله طيب لا يقبل إلا طيبا',
    'اتق المحارم تكن أعبد الناس','ازهد في الدنيا يحبك الله',
    'البر حسن الخلق',
  ]

    async function loadNawawi(idx) {
    setNawawiLoad(true); setNawawiH(null)
    const term    = NAWAWI_TERMS[idx % NAWAWI_TERMS.length]
    const results = await fetchDorar(term, 1)
    setNawawiH(results?.[0] || null)
    setNawawiLoad(false)
  }

  useEffect(() => { if (nawawiOpen) loadNawawi(nawawiIdx) }, [nawawiOpen])

  function nawawiNext() { const i=(nawawiIdx+1)%20; setNawawiIdx(i); loadNawawi(i) }
  function nawawiPrev() { const i=(nawawiIdx+19)%20; setNawawiIdx(i); loadNawawi(i) }

  return (
    <div dir={rtl?'rtl':'ltr'} className="zk-page" style={{paddingTop:52}}>
      {/* Profile card */}
      <div style={{background:'linear-gradient(135deg,var(--surface),var(--base))',border:'1px solid rgba(var(--tint),.18)',borderRadius:16,padding:22,marginBottom:16,position:'relative',overflow:'hidden',textAlign:'center'}}>
        <GeomBg/>
        <div style={{position:'relative'}}>
          <div style={{width:64,height:64,borderRadius:'50%',background:'rgba(var(--tint),.1)',border:`2px solid ${lv.color}`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:28,margin:'0 auto 10px'}}>{fa.emoji}</div>
          <div style={{color:'var(--ink)',fontSize:20,marginBottom:3}}>{user.name}</div>
          <div style={{color:'var(--accent)',fontSize:13,marginBottom:1}}>{rtl?lv.arabic:lv.name}</div>
          <div style={{color:'var(--muted)',fontSize:12,fontStyle:'italic',marginBottom:14}}>{rtl?fa.arabic:fa.label}</div>
          <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
            <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{t(lang,'level')} {lv.level}</div>
            <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{user.xp}/{lv.next} {t(lang,'xp')}</div>
          </div>
          <ProgBar pct={xpPct} color={`linear-gradient(90deg,${lv.color},var(--accent))`}/>
        </div>
      </div>

      <details className="preferences">
        <summary>{rtl?'تعديل الاسم والهدف اليومي':'Edit name and daily focus'}</summary>
        <form onSubmit={e=>{
          e.preventDefault()
          if(!alias.trim())return
          setUser(prev=>({...prev,name:alias.trim(),focusArea:focus}))
          e.currentTarget.closest('details').open=false
        }}>
          <label>{rtl?'الاسم':'Name'}<input required maxLength={36} value={alias} onChange={e=>rename(e.target.value)}/></label>
          <label>{rtl?'الهدف':'Focus'}<select value={focus} onChange={e=>choose(e.target.value)}>
            {FOCUS_AREAS.map(item=><option key={item.id} value={item.id}>{rtl?item.arabic:item.label}</option>)}
          </select></label>
          <button disabled={!alias.trim()}>{rtl?'حفظ':'Save'}</button>
        </form>
      </details>
      {/* Action buttons */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10,marginBottom:16}} className="g3">
        {[
          {label:t(lang,'invite_btn'),icon:<IcShare s={17}/>,onClick:openReferral,bg:'rgba(var(--tint),.08)',bc:'rgba(var(--tint),.2)',c:'var(--accent)'},
          {label:t(lang,'sup_btn'),  icon:<IcHeart s={17}/>,onClick:openSupport,  bg:'rgba(181,69,27,.08)', bc:'rgba(181,69,27,.2)', c:'var(--error)'},
          {label:'Baytzaki', icon:<IcGlobe s={17}/>,onClick:()=>window.open('https://baytzaki.com','_blank'),bg:'rgba(45,155,111,.08)',bc:'rgba(45,155,111,.2)',c:'var(--mint)'},
        ].map(b=>(
          <button key={b.label} onClick={b.onClick} style={{background:b.bg,border:`1px solid ${b.bc}`,color:b.c,borderRadius:10,padding:'12px 6px',fontSize:11,fontFamily:'var(--ui)',cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:5}}>
            {b.icon}{b.label}
          </button>
        ))}
      </div>

      {/* Stats */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:16}} className="g3">
        {[
          {l:t(lang,'best_streak'),    v:`${user.streak} ${t(lang,'days')}`,e:'🔥'},
          {l:t(lang,'total_checkins'), v:user.totalCheckIns,          e:'📅'},
          {l:t(lang,'j_written'),      v:journals.length,             e:'📜'},
          {l:t(lang,'ch_active'),      v:challenges.length,           e:'⚡'},
          {l:t(lang,'m_convos'),       v:mentorCount,                 e:'🔮'},
          {l:t(lang,'member_since'),   v:fmtDate(user.joinDate,lang), e:'🌿'},
        ].map(s=>(
          <Card key={s.l} style={{display:'flex',alignItems:'center',gap:12,padding:14}}>
            <span style={{fontSize:20}}>{s.e}</span>
            <div>
              <div style={{color:'var(--accent)',fontSize:17,fontFamily:'Georgia,serif'}}>{s.v}</div>
              <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{s.l}</div>
            </div>
          </Card>
        ))}
      </div>

      {/* Badges */}
      <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:12}}>{t(lang,'badges_title')} ({badges.length}/{BADGES_DATA.length})</div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:9,marginBottom:18}} className="g4">
        {BADGES_DATA.map(b=>{
          const earned=badges.includes(b.id)
          return (
            <div key={b.id} style={{background:'var(--surface)',border:`1px solid ${earned?'rgba(var(--tint),.28)':'var(--line)'}`,borderRadius:10,padding:'12px 8px',textAlign:'center',opacity:earned?1:.38}}>
              <div style={{fontSize:24,marginBottom:6,filter:earned?'none':'grayscale(1)'}}>{b.emoji}</div>
              <div style={{color:earned?'var(--ink)':'var(--muted)',fontSize:11,marginBottom:2,lineHeight:1.3}}>{rtl?b.nameAr:b.name}</div>
              {!earned&&<div style={{color:'var(--muted)',fontSize:9,fontFamily:'var(--ui)',marginTop:2}}>{b.desc}</div>}
            </div>
          )
        })}
      </div>

      {/* ── HIJRI DATE ── */}
      {hijriToday&&(
        <Card style={{textAlign:'center',border:'1px solid rgba(var(--tint),.12)',marginBottom:12}}>
          <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:6}}>
            {rtl?'التاريخ الهجري':'HIJRI DATE'}
          </div>
          <div style={{color:'var(--accent)',fontSize:20,fontFamily:'Georgia,serif',marginBottom:2}}>
            {hijriToday.day} {rtl?IslamicCal.HIJRI_MONTHS_AR[hijriToday.month-1]:IslamicCal.HIJRI_MONTHS_EN[hijriToday.month-1]} {hijriToday.year} هـ
          </div>
          {IslamicCal.daysUntilRamadan()>0&&IslamicCal.daysUntilRamadan()<=60&&(
            <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>
              🌙 {rtl?`رمضان بعد ~${IslamicCal.daysUntilRamadan()} يوم`:`~${IslamicCal.daysUntilRamadan()} days until Ramadan`}
            </div>
          )}
          {IslamicCal.isFastingDay()&&(
            <div style={{color:'var(--mint)',fontSize:12,fontFamily:'var(--ui)',marginTop:4}}>
              🤲 {rtl?'اليوم يوم صيام سنة':'Today is a Sunnah fasting day'}
            </div>
          )}
        </Card>
      )}

      {mobileDevice()?prayerPanel:<>
      {/* ── NOTIFICATIONS ── */}
      <Card style={{marginBottom:12,border:`1px solid ${notifPerm==='granted'?'rgba(45,155,111,.25)':'rgba(var(--tint),.15)'}`}}>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <span style={{fontSize:24}}>🔔</span>
          <div style={{flex:1}}>
            <div style={{color:'var(--ink)',fontSize:14,marginBottom:2}}>{rtl?'تذكيرات إسلامية':'Islamic Reminders'}</div>
            <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)',lineHeight:1.5}}>
              {notifPerm==='granted'
                ?(rtl?'مفعّلة — فجر، أذكار، صيام، رمضان، ذو الحجة':'Active — Fajr, adhkar, fasting, Ramadan, Dhul Hijjah')
                :notifPerm==='denied'
                  ?(rtl?'محظورة — فعّلها من إعدادات المتصفح':'Blocked — enable in browser settings')
                  :(rtl?'غير مفعّلة':'Not enabled')}
            </div>
          </div>
          {notifPerm!=='granted'&&notifPerm!=='denied'&&(
            <button onClick={requestNotifs} style={{background:'var(--solid)',color:'#fff',border:'none',borderRadius:8,padding:'9px 14px',fontSize:12,fontFamily:'var(--ui)',cursor:'pointer',fontWeight:600,flexShrink:0}}>
              {rtl?'تفعيل':'Enable'}
            </button>
          )}
          {notifPerm==='granted'&&<span style={{color:'var(--mint)',fontSize:18,flexShrink:0}}>✓</span>}
          {notifPerm==='denied'&&<span style={{color:'var(--error)',fontSize:18,flexShrink:0}}>✗</span>}
        </div>
      </Card>

      {/* Test notification button */}
      <ReminderVoice rtl={rtl}/>
      {notifPerm==='granted'&&(
        <Card style={{marginBottom:12,border:'1px solid rgba(45,155,111,.15)'}}>
          <div style={{display:'flex',alignItems:'center',gap:12}}>
            <span style={{fontSize:20}}>🧪</span>
            <div style={{flex:1}}>
              <div style={{color:'var(--ink)',fontSize:13,marginBottom:1}}>{rtl?'اختبار الإشعارات':'Test Notifications'}</div>
              <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{rtl?'اضغط لاستقبال إشعار فوري':'Tap to receive an immediate notification'}</div>
            </div>
            <button onClick={async ()=>{
              await PWA.showNotif(
                rtl?'💚 الصلاة على النبي ﷺ':'💚 Test Notification',
                rtl?'اللهم صلِّ على محمد وعلى آل محمد — الإشعارات تعمل ✓':'Notifications are working correctly ✓',
                'test', '/?tab=adhkar'
              )
            }} style={{background:'var(--solid)',color:'#fff',border:'none',borderRadius:8,padding:'9px 14px',fontSize:12,fontFamily:'var(--ui)',cursor:'pointer',fontWeight:600,flexShrink:0}}>
              {rtl?'اختبر الآن':'Test Now'}
            </button>
          </div>
        </Card>
      )}

      </>}
      {/* ── OFFLINE QURAN DOWNLOAD ── */}
      <Card style={{marginBottom:12,border:`1px solid ${quranDL==='complete'?'rgba(45,155,111,.25)':'rgba(45,155,111,.12)'}`}}>
        <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:quranDL&&quranDL!=='complete'?10:0}}>
          <span style={{fontSize:24}}>📖</span>
          <div style={{flex:1}}>
            <div style={{color:'var(--ink)',fontSize:14,marginBottom:2}}>{rtl?'القرآن بدون إنترنت':'Quran Offline'}</div>
            <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)'}}>
              {quranDL==='complete'
                ?(rtl?'تم التحميل — القرآن متاح بدون إنترنت ✓':'Downloaded — Full Quran available offline ✓')
                :quranDL
                  ?(rtl?`جارٍ التحميل ${quranDL.done}/114 سورة...`:`Downloading ${quranDL.done}/114 surahs...`)
                  :(rtl?'حمّل القرآن كاملاً للقراءة بدون إنترنت (114 سورة)':'Download full Quran for offline reading (114 surahs)')}
            </div>
          </div>
          {!quranDL&&(
            <button onClick={downloadQuran} style={{background:'rgba(45,155,111,.15)',color:'var(--mint)',border:'1px solid rgba(45,155,111,.3)',borderRadius:8,padding:'9px 14px',fontSize:12,fontFamily:'var(--ui)',cursor:'pointer',fontWeight:600,flexShrink:0}}>
              {rtl?'تحميل':'Download'}
            </button>
          )}
          {quranDL==='complete'&&<span style={{color:'var(--mint)',fontSize:18,flexShrink:0}}>✓</span>}
        </div>
        {quranDL&&quranDL!=='complete'&&(
          <ProgBar pct={(quranDL.done/114)*100} color="linear-gradient(90deg,var(--mint),var(--accent))" h={5}/>
        )}
      </Card>

      {/* ── الأربعون النووية — Nawawi 40 ── */}
      <Card style={{marginBottom:12,border:'1px solid rgba(var(--tint),.15)'}}>
        <button onClick={()=>setNawawiOpen(p=>!p)}
          style={{width:'100%',background:'none',border:'none',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'space-between',padding:0}}>
          <div style={{display:'flex',alignItems:'center',gap:12}}>
            <div style={{width:40,height:40,borderRadius:10,background:'rgba(var(--tint),.08)',border:'1px solid rgba(var(--tint),.2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,flexShrink:0}}>📜</div>
            <div style={{textAlign:rtl?'right':'left'}}>
              <div style={{color:'var(--ink)',fontSize:14,marginBottom:2}}>{rtl?'الأربعون النووية':'Nawawi\'s 40 Hadiths'}</div>
              <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)'}}>{rtl?'٢٠ حديثاً مختاراً — الدرر السنية':'20 selected hadiths — Dorar.net'}</div>
            </div>
          </div>
          <span style={{color:'var(--accent)',fontSize:14,flexShrink:0}}>{nawawiOpen?'▲':'▼'}</span>
        </button>

        {nawawiOpen && (
          <div style={{marginTop:14,direction:'rtl'}}>
            {nawawiLoad && (
              <div style={{textAlign:'center',padding:20}}>
                <div style={{width:24,height:24,border:'2px solid var(--line)',borderTopColor:'var(--accent)',borderRadius:'50%',margin:'0 auto 8px',animation:'spin 1s linear infinite'}}/>
                <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>{rtl?'جارٍ التحميل...':'Loading...'}</div>
              </div>
            )}
            {!nawawiLoad && nawawiH && (
              <>
                <div style={{color:'var(--accent)',fontSize:9,letterSpacing:2,fontFamily:'var(--ui)',marginBottom:8}}>
                  {rtl?`الحديث ${nawawiIdx+1} من 20`:`Hadith ${nawawiIdx+1} of 20`}
                </div>
                <div style={{color:'var(--ink)',fontSize:15,lineHeight:2.1,fontFamily:"'Amiri',Georgia,serif",marginBottom:10,textAlign:'right'}}>
                  {nawawiH.text}
                </div>
                <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'flex-end',marginBottom:12}}>
                  {nawawiH.narrator&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>رواه: {nawawiH.narrator}</span>}
                  {nawawiH.grade&&(
                    <span style={{
                      color:nawawiH.grade.includes('صحيح')?'var(--mint)':'var(--accent)',
                      background:nawawiH.grade.includes('صحيح')?'rgba(45,155,111,.12)':'rgba(var(--tint),.1)',
                      fontSize:10,fontFamily:'var(--ui)',padding:'2px 8px',borderRadius:4,fontWeight:600
                    }}>{nawawiH.grade}</span>
                  )}
                  {nawawiH.source&&<span style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)'}}>{nawawiH.source}</span>}
                </div>
                <div style={{display:'flex',gap:8,justifyContent:'space-between',alignItems:'center'}}>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={nawawiPrev} style={{background:'rgba(255,255,255,.05)',border:'1px solid var(--line)',color:'var(--muted)',borderRadius:8,padding:'8px 14px',fontSize:13,cursor:'pointer'}}>
                      {rtl?'← السابق':'← Prev'}
                    </button>
                    <button onClick={nawawiNext} style={{background:'var(--accent)',border:'none',color:'var(--base)',borderRadius:8,padding:'8px 14px',fontSize:13,cursor:'pointer',fontWeight:600}}>
                      {rtl?'التالي →':'Next →'}
                    </button>
                  </div>
                  <a href={nawawiH.dorarUrl||'https://dorar.net'} target="_blank" rel="noreferrer"
                    style={{color:'var(--mint)',fontSize:11,fontFamily:'var(--ui)',textDecoration:'none',display:'flex',alignItems:'center',gap:4}}>
                    <IcGlobe s={11}/> {rtl?'الدرر السنية':'Dorar.net'}
                  </a>
                </div>
              </>
            )}
          </div>
        )}
      </Card>

      {/* ── روابط الدرر السنية ── */}
      <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:10}}>
        {rtl?'تفقّه في دينك — الدرر السنية':'ISLAMIC KNOWLEDGE — DORAR.NET'}
      </div>

      {[
        { emoji:'📜', title:rtl?'الموسوعة الحديثية':'Hadith Encyclopedia',       sub:rtl?'مئات الآلاف من الأحاديث بأحكام العلماء':'Hundreds of thousands of authenticated hadiths', url:'https://dorar.net/hadith', color:'rgba(45,155,111,.25)' },
        { emoji:'⚖️', title:rtl?'الموسوعة الفقهية':'Fiqh Encyclopedia',         sub:rtl?'المذاهب الأربعة — حنفي، مالكي، شافعي، حنبلي':'Four madhabs — Hanafi, Maliki, Shafi, Hanbali',   url:'https://dorar.net/fiqh',   color:'rgba(var(--tint),.2)' },
        { emoji:'🌟', title:rtl?'موسوعة أصول الفقه':'Usul al-Fiqh Encyclopedia',  sub:rtl?'قواعد الاستنباط الفقهي وأدلة الأحكام':'Principles of Islamic jurisprudence',               url:'https://dorar.net/feqhia', color:'rgba(var(--tint),.15)' },
        { emoji:'📖', title:rtl?'الموسوعة العقدية':'Aqidah Encyclopedia',         sub:rtl?'مسائل التوحيد والعقيدة على منهج أهل السنة':'Creed and monotheism — Ahl al-Sunnah',           url:'https://dorar.net/aqeeda', color:'rgba(139,92,246,.2)' },
        { emoji:'✨', title:rtl?'موسوعة الأخلاق':'Akhlaq Encyclopedia',           sub:rtl?'التزكية وتهذيب النفس والأخلاق الإسلامية':'Purification of the soul and Islamic ethics',     url:'https://dorar.net/akhlaq', color:'rgba(45,155,111,.15)' },
        { emoji:'🕌', title:rtl?'الدرر السنية — الرئيسية':'Dorar.net — Main',   sub:rtl?'البحث الشامل في جميع الموسوعات':'Search across all encyclopedias',                        url:'https://dorar.net',        color:'rgba(255,255,255,.07)' },
      ].map(item => (
        <a key={item.url} href={item.url} target="_blank" rel="noreferrer" style={{textDecoration:'none',display:'block',marginBottom:10}}>
          <div style={{background:'linear-gradient(135deg,var(--base),var(--surface))',border:`1px solid ${item.color}`,borderRadius:12,padding:'14px 16px',display:'flex',alignItems:'center',gap:12,transition:'all .2s'}}>
            <div style={{width:42,height:42,borderRadius:10,background:item.color,display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,flexShrink:0}}>{item.emoji}</div>
            <div style={{flex:1}}>
              <div style={{color:'var(--ink)',fontSize:13,marginBottom:2}}>{item.title}</div>
              <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)',lineHeight:1.5}}>{item.sub}</div>
            </div>
            <div style={{color:'var(--muted)',fontSize:16,flexShrink:0}}>←</div>
          </div>
        </a>
      ))}

    </div>
  )
}


// ── VIDEOS TAB — Dorar Safeer Videos ─────────────────────────────────────────
function VideosTab({lang}) {
  const rtl = lang === 'ar'

  const categories = [
    { label:rtl?'الفقه الإسلامي':'Islamic Fiqh',    url:'https://dorar.net/safeer/videos?category=11', emoji:'⚖️', color:'rgba(var(--tint),.15)' },
    { label:rtl?'العقيدة':'Aqidah',                  url:'https://dorar.net/safeer/videos?category=1',  emoji:'🌟', color:'rgba(139,92,246,.15)'  },
    { label:rtl?'التفسير':'Tafsir',                  url:'https://dorar.net/safeer/videos?category=3',  emoji:'📖', color:'rgba(45,155,111,.15)'   },
    { label:rtl?'الحديث النبوي':'Hadith',            url:'https://dorar.net/safeer/videos?category=2',  emoji:'📜', color:'rgba(var(--tint),.12)'   },
    { label:rtl?'السيرة النبوية':'Seerah',           url:'https://dorar.net/safeer/videos?category=5',  emoji:'🕌', color:'rgba(45,155,111,.12)'   },
    { label:rtl?'الأخلاق والتزكية':'Akhlaq',         url:'https://dorar.net/safeer/videos?category=8',  emoji:'✨', color:'rgba(var(--tint),.1)'    },
    { label:rtl?'فقه الأسرة':'Family Fiqh',          url:'https://dorar.net/safeer/videos?category=12', emoji:'🏡', color:'rgba(45,155,111,.1)'    },
    { label:rtl?'الدعوة والإرشاد':'Dawah',           url:'https://dorar.net/safeer/videos?category=6',  emoji:'📣', color:'rgba(139,92,246,.12)'   },
  ]

  const [selected, setSelected] = useState(categories[0])

  function share(cat) {
    const text = rtl
      ? `🎬 ${cat.label} — فيديوهات إسلامية من الدرر السنية
${cat.url}

من زكّاها 🌿 zakkaha.baytzaki.com`
      : `🎬 ${cat.label} — Islamic videos from Dorar.net
${cat.url}

From Zakkaha 🌿 zakkaha.baytzaki.com`
    if (navigator.share) navigator.share({title:cat.label, url:cat.url, text}).catch(()=>{})
    else navigator.clipboard?.writeText(text).catch(()=>{})
  }
  const [videos,setVideos] = useState([])
  useEffect(()=>{
    appFetch('/api/dorar-videos').then(r=>r.json()).then(setVideos).catch(()=>{})
  },[])
  return (
    <div dir={rtl?'rtl':'ltr'} className="zk-page" style={{paddingTop:52}}>
      {/* Header */}
      <div style={{color:'var(--accent)',fontSize:10,letterSpacing:4,fontFamily:'var(--ui)',marginBottom:4}}>
        {rtl?'تفقّه في دينك':'LEARN YOUR DEEN'}
      </div>
      <h2 style={{color:'var(--ink)',fontSize:22,marginBottom:6}}>{rtl?'فيديوهات الدرر السنية':'Dorar Safeer Videos'}</h2>
      <p style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)',lineHeight:1.6,marginBottom:18}}>
        {rtl
          ?'علماء موثوقون · محتوى شرعي أصيل من الدرر السنية · اضغط على أي فئة لفتحها'
          :'Trusted scholars · Authentic Islamic content from Dorar.net · Tap any category to open it'}
      </p>
      <div style={{display:'grid',gap:10,marginBottom:20}}>
        <a style={{color:'var(--accent)'}} href="https://www.youtube.com/@dorartv/videos" target="_blank" rel="noreferrer">{rtl?'جميع فيديوهات الدرر السنية ↗':'All Dorar videos ↗'}</a>
        {videos.map(v=><a key={v.id} dir="auto" style={{color:'var(--ink)',background:'var(--surface)',padding:12,borderRadius:10,textDecoration:'none'}} href={'https://www.youtube.com/watch?v='+v.id} target="_blank" rel="noreferrer">▶ {v.title}</a>)}
      </div>
      {/* Category cards — open directly in browser (no iframe — dorar.net blocks embedding) */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:20}} className="g2">
        {categories.map(cat => (
          <a key={cat.url} href={cat.url} target="_blank" rel="noreferrer"
            style={{textDecoration:'none',display:'block'}}>
            <div style={{background:`linear-gradient(135deg,var(--base),var(--surface))`,border:`1px solid ${cat.color}`,borderRadius:14,padding:'18px 14px',textAlign:'center',transition:'all .2s',cursor:'pointer',minHeight:100,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:8}}>
              <div style={{fontSize:28}}>{cat.emoji}</div>
              <div style={{color:'var(--ink)',fontSize:13,fontFamily:'var(--ui)',fontWeight:600,lineHeight:1.3}}>{cat.label}</div>
              <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)',marginTop:2}}>
                {rtl?'اضغط للمشاهدة ←':'Tap to watch →'}
              </div>
            </div>
          </a>
        ))}
      </div>

      {/* Share section */}
      <div style={{color:'var(--muted)',fontSize:9,letterSpacing:3,fontFamily:'var(--ui)',marginBottom:12}}>
        {rtl?'شارك المحتوى':'SHARE CONTENT'}
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:8,marginBottom:20}}>
        {categories.slice(0,4).map(cat => (
          <div key={cat.url} style={{display:'flex',alignItems:'center',gap:10,background:'var(--surface)',border:`1px solid ${cat.color}`,borderRadius:10,padding:'11px 14px'}}>
            <span style={{fontSize:20,flexShrink:0}}>{cat.emoji}</span>
            <div style={{flex:1,minWidth:0}}>
              <div style={{color:'var(--ink)',fontSize:13}}>{cat.label}</div>
              <div style={{color:'var(--muted)',fontSize:10,fontFamily:'var(--ui)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{cat.url}</div>
            </div>
            <button onClick={()=>share(cat)}
              style={{background:'rgba(var(--tint),.1)',border:'1px solid rgba(var(--tint),.2)',color:'var(--accent)',borderRadius:7,padding:'7px 12px',fontSize:11,fontFamily:'var(--ui)',cursor:'pointer',flexShrink:0,display:'flex',alignItems:'center',gap:5}}>
              <IcShare s={13}/>{rtl?'شارك':'Share'}
            </button>
          </div>
        ))}
      </div>

      {/* Dorar link */}
      <a href="https://dorar.net/safeer/videos" target="_blank" rel="noreferrer" style={{textDecoration:'none',display:'block'}}>
        <div style={{background:'linear-gradient(135deg,var(--base),var(--surface))',border:'1px solid rgba(45,155,111,.3)',borderRadius:14,padding:'16px 18px',display:'flex',alignItems:'center',gap:14}}>
          <div style={{width:44,height:44,borderRadius:12,background:'rgba(45,155,111,.15)',border:'1px solid rgba(45,155,111,.3)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:22,flexShrink:0}}>🎬</div>
          <div style={{flex:1}}>
            <div style={{color:'var(--ink)',fontSize:13,marginBottom:2}}>{rtl?'كل الفيديوهات — الدرر السنية':'All Videos — Dorar Safeer'}</div>
            <div style={{color:'var(--muted)',fontSize:11,fontFamily:'var(--ui)'}}>{rtl?'موسوعة فيديوهات إسلامية شاملة':'Comprehensive Islamic video encyclopedia'}</div>
          </div>
          <div style={{color:'var(--mint)',fontSize:18,flexShrink:0}}>←</div>
        </div>
      </a>
    </div>
  )
}


// ── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function Page() {
  const [ready,setReady]=useState(false)
  const [phase,setPhase]=useState('loading')
  const [swReg,setSwReg]=useState(null)
  const [notifPerm,setNotifPerm]=useState('default')
  const [quranDL,setQuranDL]=useState(null) // null|{done,total}|'complete'
  const [showInstall,setShowInstall]=useState(false)
  const [installPrompt,setInstallPrompt]=useState(null)
  const [showNotifBanner,setShowNotifBanner]=useState(false)
  const hijriToday=typeof window!=='undefined'?IslamicCal.today():null
  const [lang,setLang]=useState('en')
  const [tab,setTab]=useState('home')
  const [moreOpen,setMoreOpen]=useState(false)
  const [initialSurah,jump]=useState(null)
  const [light,setLight]=useState(false)
  useEffect(()=>setLight(S.get('zk:light')===true),[])
  function changeTheme(){S.set('zk:light',!light);setLight(!light)}
  useEffect(()=>{
    document.documentElement.dataset.theme=light?'day':'night'
    document.documentElement.lang=lang
  },[light,lang])
  useEffect(()=>{
    document.querySelector('.zk-content')?.scrollTo(0,0)
    if(tab!=='quran')jump(null)
    setMoreOpen(false)
  },[tab])
  useEffect(()=>{
    const close=e=>{if(e.key==='Escape')setMoreOpen(false)}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[])
  useEffect(()=>{
    if(!mobileDevice())return
    window.zkBack=()=>{
      if(moreOpen){setMoreOpen(false);return true}
      if(tab!=='home'){setTab('home');return true}
      return false
    }
    return ()=>{delete window.zkBack}
  },[tab,moreOpen])
  const [user,setUser]=useState(null)
  const [logs,setLogs]=useState([])
  const [journals,setJournals]=useState([])
  const [challenges,setChallenges]=useState([])
  const [badges,setBadges]=useState([])
  const [khatma,setKhatma]=useState(null)
  const [mentorMsgs,setMentorMsgs]=useState([])
  const [mentorCount,setMentorCount]=useState(0)
  const [mentorLoading,setMentorLoading]=useState(false)
  const [notif,setNotif]=useState(null)
  const [journalView,setJournalView]=useState('list')
  const [journalPrompt,setJournalPrompt]=useState('')
  const [chModal,setChModal]=useState(null)
  const [showRef,setShowRef]=useState(false)
  const [showSup,setShowSup]=useState(false)
  const checkInDone=logs.some(l=>l.date===todayStr())

  // ── PWA INIT ──
  useEffect(()=>{
    if(typeof window==='undefined') return
    if(mobileDevice()){setQuranDL('complete');return}
    // Register service worker
    window.speechSynthesis?.getVoices()
    PWA.registerSW().then(reg=>{ if(reg) setSwReg(reg) })
    // Check notification permission
    if('Notification' in window) setNotifPerm(Notification.permission)
    // Listen for SW messages (Quran download progress)
    if('serviceWorker' in navigator){
      navigator.serviceWorker.addEventListener('message',e=>{
        if(e.data?.type==='SPEAK_REMINDER') speakReminder()
        if(e.data?.type==='QURAN_PROGRESS') setQuranDL({done:e.data.done,total:e.data.total})
        if(e.data?.type==='QURAN_COMPLETE')  setQuranDL('complete')
      })
    }
    // PWA install prompt
    window.addEventListener('beforeinstallprompt',e=>{
      e.preventDefault(); setInstallPrompt(e); setShowInstall(true)
    })
    window.addEventListener('appinstalled',()=>setShowInstall(false))
  },[])

  // ── SCHEDULE NOTIFICATIONS when user grants permission ──
  useEffect(()=>{
    if(notifPerm!=='granted'||!user?.name) return
    // Always reschedule on app load — timers are in-memory and reset on refresh
    scheduleAllNotifications(lang, user)
  },[notifPerm, lang, user?.name])

  // ── SHOW NOTIFICATION BANNER after onboarding ──
  useEffect(()=>{
    if(!mobileDevice()&&phase==='app'&&notifPerm==='default'&&!S.get('zk:notif-dismissed')){
      const id=setTimeout(()=>setShowNotifBanner(true),45000)
      return ()=>clearTimeout(id)
    }
  },[phase,notifPerm])

  async function requestNotifications(){
    const perm=await PWA.requestNotifications()
    setNotifPerm(perm)
    setShowNotifBanner(false)
    if(perm==='granted') scheduleAllNotifications(lang, user)
  }

  async function installPWA(){
    if(!installPrompt) return
    installPrompt.prompt()
    const {outcome}=await installPrompt.userChoice
    if(outcome==='accepted') setShowInstall(false)
  }

  async function downloadQuranOffline(){
    setQuranDL({done:0,total:114})
    await PWA.prefetchQuran((done,total)=>setQuranDL({done,total}))
  }

  // ── LOAD ──
  useEffect(()=>{
    const u=S.get('zk:user')
    if(u){setUser(u);setPhase('app')}else{setPhase('onboard')}
    setLogs(S.get('zk:logs')||[])
    setJournals(S.get('zk:journals')||[])
    setChallenges(S.get('zk:challenges')||[])
    setBadges(S.get('zk:badges')||[])
    setKhatma(S.get('zk:khatma')||null)
    setMentorMsgs(S.get('zk:mentor')||[])
    setMentorCount(S.get('zk:mcount')||0)
    setLang(S.get('zk:lang')||'ar')
    setReady(true)
  },[])

  // ── SAVE ──
  useEffect(()=>{if(!ready||!user)return;S.set('zk:user',user)},[user,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:logs',logs)},[logs,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:journals',journals)},[journals,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:challenges',challenges)},[challenges,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:badges',badges)},[badges,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:khatma',khatma)},[khatma,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:mentor',mentorMsgs.slice(-40))},[mentorMsgs,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:mcount',mentorCount)},[mentorCount,ready])
  useEffect(()=>{if(!ready)return;S.set('zk:lang',lang)},[lang,ready])

  // ── BADGE CHECK ──
  useEffect(()=>{
    if(!user||!ready)return
    const newB=BADGES_DATA.filter(b=>!badges.includes(b.id)&&b.req(user,logs,journals,mentorCount,challenges,khatma)).map(b=>b.id)
    if(newB.length){setBadges(p=>[...p,...newB]);const b=BADGES_DATA.find(x=>x.id===newB[0]);showNotif(`${b.emoji} ${lang==='ar'?'وسام جديد: '+b.nameAr:'Badge: '+b.name}!`)}
  },[user,logs,journals,mentorCount,challenges,khatma,ready])

  function showNotif(msg,ms=3500){setNotif(msg);setTimeout(()=>setNotif(null),ms)}

  function handleSetLang(l){setLang(l)}

  function completeOnboarding(name,focus) {
    const u={name,focusArea:focus,joinDate:todayStr(),streak:0,lastCheckIn:null,xp:10,totalCheckIns:0,refCode:String(Math.floor(1000+Math.random()*9000)),adhkarSessions:0}
    setUser(u);setPhase('app')
    showNotif(lang==='ar'?`أهلاً، ${name}! رحلتك تبدأ الآن 🌿`:`Welcome, ${name}! Your journey begins now 🌿`)
  }

  function doCheckIn() {
    if(checkInDone)return
    const today=todayStr(),yesterday=yesterdayStr()
    setLogs(p=>[...p,{date:today,ts:Date.now()}])
    setUser(p=>{const ns=p.lastCheckIn===yesterday?p.streak+1:1;return{...p,streak:ns,lastCheckIn:today,xp:p.xp+50,totalCheckIns:p.totalCheckIns+1}})
    setChallenges(p=>p.map(c=>({...c,daysDone:Math.min(c.daysDone+1,(CHALLENGES_DATA.find(x=>x.id===c.id)?.days||30))})))
    S.set('zk:checkin-' + new Date().toDateString(), true)
    showNotif(lang==='ar'?'✅ تم التسجيل +٥٠ نقطة':'✅ Checked in! +50 XP')
  }

  function startChallenge(id){
    setChallenges(p=>[...p,{id,startDate:todayStr(),daysDone:0}])
    setUser(p=>({...p,xp:p.xp+25}))
    setChModal(null)
    const ch=CHALLENGES_DATA.find(c=>c.id===id)
    showNotif(`${ch.emoji} ${lang==='ar'?'بدأت التحدي! +٢٥ نقطة':'Challenge started! +25 XP'}`)
  }

  const {panel:prayerPanel,stopButton,upcoming}=usePrayerAlerts({rtl:lang==='ar',permission:notifPerm,request:requestNotifications,notify:PWA.showNotif,active:phase==='app'})
  if(!ready||phase==='loading') return (
    <div style={{background:'var(--base)',minHeight:'100vh',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:14}}>
      <div style={{fontSize:48,color:'var(--accent)',letterSpacing:4,fontFamily:'Georgia,serif'}}>زكّاها</div>
      <div style={{color:'var(--muted)',fontSize:11,letterSpacing:4,fontFamily:'var(--ui)'}}>{t(lang,'loading')}</div>
      <div style={{width:40,height:2,background:'var(--accent)',borderRadius:1,animation:'pulse 1.5s ease-in-out infinite'}}/>
    </div>
  )

  if(phase==='onboard') return <Onboarding lang={lang} setLang={handleSetLang} onComplete={completeOnboarding}/>
  if(!user) return null

  const rtl=lang==='ar'
  const activeChIds=challenges.map(c=>c.id)

  const navItems=[
    {id:'home',     icon:<IcHome s={26}/>,  iconLg:<IcHome s={28}/>,  label:t(lang,'home')},
    {id:'quran',    icon:<IcBook s={26}/>,  iconLg:<IcBook s={28}/>,  label:t(lang,'quran')},
    {id:'adhkar',   icon:<IcStar s={26}/>,  iconLg:<IcStar s={28}/>,  label:t(lang,'adhkar')},
    {id:'challenges',icon:<IcZap s={26}/>, iconLg:<IcZap s={28}/>,   label:t(lang,'challenges')},
    {id:'mentor',   icon:<IcMsg s={26}/>,   iconLg:<IcMsg s={28}/>,   label:rtl?'رفيقي':'Companion'},
    {id:'journal',icon:<Ic d="M5 3h14v18H5zM9 8h6M9 12h4"/>,iconLg:<Ic d="M5 3h14v18H5zM9 8h6M9 12h4"/>,label:rtl?'يومياتي':'Journal'},
    {id:'videos',icon:<Ic d="M5 4l15 8-15 8z"/>,iconLg:<Ic d="M5 4l15 8-15 8z"/>, label:rtl?'تفقّه':'Learn'},
    {id:'profile',  icon:<IcUser s={26}/>,  iconLg:<IcUser s={28}/>,  label:t(lang,'profile')},
  ]

  const mainIds=['home','quran','adhkar','mentor']
  const primary=mainIds.map(id=>navItems.find(n=>n.id===id))
  const secondary=navItems.filter(n=>!mainIds.includes(n.id))
  function navClick(id){setMoreOpen(false);if(id===tab)document.querySelector('.zk-content')?.scrollTo(0,0);setTab(id);if(id==='journal'&&journalView!=='list')setJournalView('list')}

  const lv=getLevelInfo(user.xp)

  return (
    <div className="zk-shell" dir={rtl?'rtl':'ltr'}>
      {notif&&<Toast msg={notif}/>}

      {/* ── PWA INSTALL BANNER ── */}
      {showInstall && tab==='profile'&&(
        <div style={{position:'fixed',bottom:80,left:12,right:12,zIndex:800,background:'var(--surface)',border:'1px solid rgba(var(--tint),.35)',borderRadius:12,padding:'14px 16px',boxShadow:'0 8px 32px rgba(0,0,0,.7)',display:'flex',alignItems:'center',gap:12}} dir={rtl?'rtl':'ltr'}>
          <span style={{fontSize:24,flexShrink:0}}>📲</span>
          <div style={{flex:1}}>
            <div style={{color:'var(--ink)',fontSize:14,marginBottom:2}}>{rtl?'تثبيت زكّاها':'Install Zakkaha'}</div>
            <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)'}}>{rtl?'أضفه إلى شاشتك الرئيسية للوصول السريع':'Add to home screen for quick offline access'}</div>
          </div>
          <div style={{display:'flex',gap:8,flexShrink:0}}>
            <button onClick={installPWA} style={{background:'var(--accent)',color:'var(--base)',border:'none',borderRadius:8,padding:'8px 14px',fontSize:13,fontFamily:'Georgia,serif',cursor:'pointer',fontWeight:600}}>{rtl?'تثبيت':'Install'}</button>
            <button onClick={()=>setShowInstall(false)} style={{background:'none',border:'none',color:'var(--muted)',cursor:'pointer',fontSize:18,padding:'4px 8px'}}>✕</button>
          </div>
        </div>
      )}

      {/* ── NOTIFICATION PERMISSION BANNER ── */}
      {showNotifBanner&&tab==='home'&&notifPerm==='default'&&(
        <div style={{position:'fixed',bottom:80,left:12,right:12,zIndex:800,background:'var(--surface)',border:'1px solid rgba(45,155,111,.35)',borderRadius:12,padding:'14px 16px',boxShadow:'0 8px 32px rgba(0,0,0,.7)'}} dir={rtl?'rtl':'ltr'}>
          <div style={{display:'flex',alignItems:'flex-start',gap:12}}>
            <span style={{fontSize:24,flexShrink:0}}>🔔</span>
            <div style={{flex:1}}>
              <div style={{color:'var(--ink)',fontSize:14,marginBottom:4,fontWeight:600}}>{rtl?'تذكيرات إسلامية':'Islamic Reminders'}</div>
              <div style={{color:'var(--muted)',fontSize:12,fontFamily:'var(--ui)',lineHeight:1.5,marginBottom:12}}>
                {rtl?'فجر · أذكار الصباح والمساء · صيام الإثنين والخميس · رمضان · ذو الحجة':'Fajr · Morning/Evening adhkar · Monday/Thursday fast · Ramadan · Dhul Hijjah'}
              </div>
              <div style={{display:'flex',gap:8}}>
                <button onClick={requestNotifications} style={{background:'var(--solid)',color:'#fff',border:'none',borderRadius:8,padding:'9px 16px',fontSize:13,fontFamily:'var(--ui)',cursor:'pointer',fontWeight:600}}>
                  {rtl?'تفعيل التذكيرات ✓':'Enable Reminders ✓'}
                </button>
                <button onClick={()=>{setShowNotifBanner(false);S.set('zk:notif-dismissed',true)}} style={{background:'none',border:'1px solid var(--line)',color:'var(--muted)',borderRadius:8,padding:'9px 14px',fontSize:12,fontFamily:'var(--ui)',cursor:'pointer'}}>
                  {rtl?'لاحقاً':'Later'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {chModal&&<ChallengeModal ch={chModal} lang={lang} active={activeChIds.includes(chModal.id)} onStart={startChallenge} onClose={()=>setChModal(null)}/>}
      {showRef&&<ReferralModal user={user} lang={lang} onClose={()=>setShowRef(false)} showNotif={showNotif}/>}
      {showSup&&<SupportModal lang={lang} onClose={()=>setShowSup(false)}/>}

      {/* ── SIDEBAR (desktop) ── */}
      <aside className="zk-sidebar">
        <button className="theme" onClick={changeTheme} aria-label={rtl?"تغيير المظهر":"Switch theme"}>{light?"☾":"☼"}</button>
        <div style={{padding:'32px 20px 22px',borderBottom:'1px solid var(--line)',textAlign:'center',position:'relative',overflow:'hidden'}}>
          <GeomBg/>
          <div style={{fontSize:36,color:'var(--accent)',letterSpacing:2,position:'relative'}}>زكّاها</div>
          <div style={{fontSize:9,letterSpacing:5,color:'var(--muted)',fontFamily:'var(--ui)',marginTop:3,position:'relative'}}>ZAKKAHA</div>
        </div>

        {/* User mini */}
        <div style={{padding:'16px 18px 14px',borderBottom:'1px solid var(--line)'}}>
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            <div style={{width:40,height:40,borderRadius:'50%',background:'rgba(var(--tint),.1)',border:'1px solid rgba(var(--tint),.22)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,flexShrink:0}}>
              {(FOCUS_AREAS.find(f=>f.id===user.focusArea)||FOCUS_AREAS[0]).emoji}
            </div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{color:'var(--ink)',fontSize:13,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{user.name}</div>
              <div style={{color:'var(--accent)',fontSize:11,fontFamily:'var(--ui)'}}>{rtl?lv.arabic:lv.name}</div>
            </div>
          </div>
          <div style={{marginTop:10}}>
            <ProgBar pct={Math.min((user.xp/lv.next)*100,100)} color={`linear-gradient(90deg,${lv.color},var(--accent))`} h={4}/>
            <div style={{color:'var(--muted)',fontSize:9,fontFamily:'var(--ui)',marginTop:4,textAlign:'center'}}>{user.xp}/{lv.next} {t(lang,'xp')}</div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{padding:'10px',flex:1}}>
          {navItems.map(n=>(
            <button key={n.id} aria-current={tab===n.id?"page":undefined} onClick={()=>navClick(n.id)} style={{display:'flex',alignItems:'center',gap:12,width:'100%',padding:'12px 12px',borderRadius:9,border:'none',cursor:'pointer',transition:'all .2s',marginBottom:3,background:tab===n.id?'rgba(var(--tint),.1)':'transparent',color:tab===n.id?'var(--accent)':'var(--muted)'}}>
              {n.iconLg}
              <span style={{fontSize:13,fontFamily:'var(--ui)',fontWeight:tab===n.id?600:400}}>{n.label}</span>
              {tab===n.id&&<div style={{marginLeft:'auto',width:3,height:18,background:'var(--accent)',borderRadius:2}}/>}
            </button>
          ))}
        </nav>

        {/* Streak + checkin */}
        <div style={{padding:'14px 16px',borderTop:'1px solid var(--line)',display:'flex',alignItems:'center',gap:10}}>
          <span style={{fontSize:22}}>🔥</span>
          <div><div style={{color:'var(--accent)',fontSize:18,fontFamily:'Georgia,serif',lineHeight:1}}>{user.streak}</div><div style={{color:'var(--muted)',fontSize:9,fontFamily:'var(--ui)'}}>{t(lang,'days')}</div></div>
          <button onClick={()=>{if(!checkInDone)doCheckIn()}} style={{marginLeft:'auto',background:checkInDone?'rgba(45,155,111,.1)':'var(--accent)',color:checkInDone?'var(--mint)':'var(--base)',border:checkInDone?'1px solid rgba(45,155,111,.22)':'none',borderRadius:7,padding:'7px 12px',fontSize:11,fontFamily:'var(--ui)',cursor:checkInDone?'default':'pointer',fontWeight:600,transition:'all .3s',whiteSpace:'nowrap'}}>
            {checkInDone?(rtl?'✓ تم':'✓ Done'):(rtl?'تسجيل':'Check in')}
          </button>
        </div>

        {/* Lang + support */}
        <div style={{padding:'10px 12px 24px',borderTop:'1px solid var(--line)',display:'flex',gap:8}}>
          <button onClick={()=>handleSetLang(lang==='en'?'ar':'en')} style={{flex:1,background:'rgba(var(--tint),.08)',border:'1px solid rgba(var(--tint),.15)',color:'var(--accent)',borderRadius:7,padding:8,fontSize:11,cursor:'pointer',fontFamily:'var(--ui)',display:'flex',alignItems:'center',justifyContent:'center',gap:4}}>
            <IcGlobe s={12}/> {t(lang,'lang_btn')}
          </button>
          <button onClick={()=>setShowSup(true)} style={{flex:1,background:'rgba(181,69,27,.08)',border:'1px solid rgba(181,69,27,.18)',color:'var(--error)',borderRadius:7,padding:8,fontSize:11,cursor:'pointer',fontFamily:'var(--ui)',display:'flex',alignItems:'center',justifyContent:'center',gap:4}}>
            <IcHeart s={12}/> {rtl?'دعم':'Support'}
          </button>
        </div>
      </aside>

      {/* ── CONTENT ── */}
      <div key={tab} className="zk-content scrl" dir={rtl?'rtl':'ltr'}>
        {stopButton}
        {/* Mobile lang toggle */}
        <button className="zk-mob-only language-switch" onClick={()=>handleSetLang(lang==='en'?'ar':'en')} style={{position:'fixed',top:14,right:14,zIndex:200,background:'var(--surface)',border:'1px solid rgba(var(--tint),.3)',color:'var(--accent)',borderRadius:20,padding:'5px 11px',fontSize:11,cursor:'pointer',fontFamily:'var(--ui)',backdropFilter:'blur(10px)',display:'flex',alignItems:'center',gap:5}}>
          <IcGlobe s={11}/> {t(lang,'lang_btn')}
        </button>

        {tab==='home'       &&<div className="zu"><HomeTab resume={n=>{jump(n);setTab('quran')}} upcoming={upcoming} prayerPanel={prayerPanel} user={user} lang={lang} logs={logs} journals={journals} challenges={challenges} badges={badges} checkInDone={checkInDone} doCheckIn={doCheckIn} setTab={setTab} setJournalView={setJournalView} setJournalPrompt={setJournalPrompt} khatma={khatma} hijriToday={hijriToday}/></div>}
        {tab==='quran'      &&<div className="zu"><QuranTab initialSurah={initialSurah} lang={lang} khatma={khatma} setKhatma={setKhatma} setUser={setUser} showNotif={showNotif}/></div>}
        {tab==='adhkar'     &&<div className="zu"><AdhkarTab lang={lang} user={user} setUser={setUser} showNotif={showNotif}/></div>}
        {tab==='challenges' &&<div className="zu"><ChallengesTab lang={lang} challenges={challenges} setChallenge={setChModal}/></div>}
        {tab==='mentor'     &&<MentorTab user={user} lang={lang} msgs={mentorMsgs} setMsgs={setMentorMsgs} loading={mentorLoading} setLoading={setMentorLoading} setMentorCount={setMentorCount} setUser={setUser} showNotif={showNotif}/>}
        {tab==='journal'    &&<div className="zu"><JournalTab lang={lang} journals={journals} view={journalView} setView={setJournalView} prompt={journalPrompt} setPrompt={setJournalPrompt} setJournals={setJournals} setUser={setUser} showNotif={showNotif}/></div>}
        {tab==='profile'    &&<div className="zu"><ProfileTab prayerPanel={prayerPanel} setUser={setUser} user={user} lang={lang} journals={journals} challenges={challenges} badges={badges} mentorCount={mentorCount} khatma={khatma} openSupport={()=>setShowSup(true)} openReferral={()=>setShowRef(true)} notifPerm={notifPerm} requestNotifs={requestNotifications} quranDL={quranDL} downloadQuran={downloadQuranOffline} hijriToday={hijriToday}/></div>}
        {tab==='videos'    &&<div className="zu"><VideosTab lang={lang}/></div>}
      </div>

      {/* ── BOTTOM NAV (mobile) ── */}
      {moreOpen&&<Overlay onClose={()=>setMoreOpen(false)}>
        <div className="more-sheet" role="dialog" aria-label={rtl?'المزيد':'More'}>
          <button onClick={()=>setMoreOpen(false)}>{rtl?'إغلاق':'Close'} ×</button>
          {secondary.map(n=><button key={n.id} onClick={()=>navClick(n.id)}>{n.icon} {n.label}</button>)}
          <button onClick={changeTheme}>{light?'☾':'☼'} {rtl?'تغيير المظهر':'Switch theme'}</button>
        </div>
      </Overlay>}
      <nav className="zk-bottom-nav">
        {primary.map(n=>(
          <button key={n.id} aria-current={tab===n.id?"page":undefined} onClick={()=>navClick(n.id)} style={{background:'none',border:'none',cursor:'pointer',display:'flex',flexDirection:'column',alignItems:'center',gap:4,padding:'6px 4px',color:tab===n.id?'var(--accent)':'var(--muted)',transition:'color .2s',position:'relative',minWidth:0,flex:1}}>
            {n.icon}
            <span style={{fontSize:10,letterSpacing:.2,fontFamily:'var(--ui)',lineHeight:1,fontWeight:tab===n.id?700:400,marginTop:1}}>{n.label}</span>
            {tab===n.id&&<div style={{position:'absolute',top:0,left:'50%',transform:'translateX(-50%)',width:28,height:3,background:'var(--accent)',borderRadius:2}}/>}
          </button>
        ))}
        <button className="more-trigger" aria-label={rtl?"المزيد":"More"} aria-expanded={moreOpen} aria-current={!mainIds.includes(tab)?'page':undefined} onClick={()=>setMoreOpen(true)}><b aria-hidden="true">•••</b><span>{rtl?'المزيد':'More'}</span></button>
      </nav>
    </div>
  )
}
