import React, {useState,useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import Compass from './Compass'
import {Coordinates, PrayerTimes, CalculationMethod} from 'adhan'
import {salawatTimes} from '../mobile/plan.mjs'

const names = {fajr:'الفجر',dhuhr:'الظهر',asr:'العصر',maghrib:'المغرب',isha:'العشاء'}
const methods = {Egyptian:'الهيئة المصرية للمساحة',MuslimWorldLeague:'رابطة العالم الإسلامي',UmmAlQura:'أم القرى',Karachi:'كراتشي',NorthAmerica:'أمريكا الشمالية'}
const key = 'zk:prayer-settings'
const control = {background:'var(--surface)',color:'var(--accent)',padding:'8px',border:'1px solid var(--line)',borderRadius:9,maxWidth:'100%',fontSize:13}
const line = {display:'flex',gap:8,alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',marginTop:12}
const clock = (time,rtl)=>time.toLocaleTimeString(rtl?'ar-EG':'en-US',{hour:'numeric',minute:'2-digit'})
function schedule(settings, date) {
  const point = new Coordinates(...settings.coords)
  const params = CalculationMethod[settings.method]()
  const times = new PrayerTimes(point,date,params)
  return Object.keys(names).map(id=>({id,time:times[id]}))
}

export function usePrayerAlerts({rtl,permission,request,notify,active}) {
  const device=typeof window!=='undefined'?window.zkDevice:null
  const [settings,save] = useState(()=>{
    const defaults={method:'Egyptian',minutes:10,voice:1,alerts:{},spoken:true,salawat:false}
    try {return {...defaults,...JSON.parse(localStorage.getItem(key))}} catch {return defaults}
  })
  const [message,status]=useState('')
  const [playing,setPlaying]=useState(false)
  const [today,setToday]=useState(()=>new Date())
  const audio=useRef(null)
  const ar=(a,b)=>rtl?a:b
  function update(changes) {
    const next={...settings,...changes}
    if(device){
      next.nativeEnabled=true
      setNativeMessage(ar('جارٍ تحديث التنبيهات…','Updating alerts…'))
    }
    save(next)
    try {localStorage.setItem(key,JSON.stringify(next))} catch {status(ar('تعذّر حفظ الإعدادات','Settings could not be saved'))}
  }
  const [nativeMessage,setNativeMessage]=useState('')
  const [checks,setChecks]=useState(null)
  useEffect(()=>{
    if(!device||!active)return
    window.nativeStatus=setNativeMessage
    window.zkAlertCheck=setChecks
    if(!device.ios)device.send('alertCheck')
    window.nativeLocation=(lat,lon)=>{
      update({coords:[lat,lon].map(n=>Number(n.toFixed(3)))})
      setNativeMessage('')
    }
    const refresh=()=>{
      setToday(new Date())
      if(settings.nativeEnabled)device.schedule(settings)
    }
    window.refreshPlan=refresh
    const delay=setTimeout(()=>{
      if(settings.nativeEnabled)refresh()
    },400)
    return ()=>{
      clearTimeout(delay)
      delete window.nativeLocation
      delete window.nativeStatus
      delete window.zkAlertCheck
      delete window.refreshPlan
    }
  },[device,settings,active])
  function locate(){
    if(device){
      setNativeMessage(ar('جارٍ تحديد الموقع…','Locating…'))
      device.send('location')
      return
    }
    const fail=()=>status(ar('اسمح بالوصول للموقع ثم أعد المحاولة','Allow location and retry'))
    if(!navigator.geolocation)return fail()
    status(ar('جارٍ تحديد الموقع…','Locating…'))
    navigator.geolocation.getCurrentPosition(({coords})=>{
      update({coords:[coords.latitude,coords.longitude].map(n=>Number(n.toFixed(3)))})
      status('')
    },fail,{timeout:15000})
  }
  const [loading,setLoading]=useState(false)
  const [alarm,setAlarm]=useState(false)
  const [overlay,setOverlay]=useState(null)
  const sounding=loading||playing||alarm
  useEffect(()=>{
    if(!device||device.ios)return
    window.zkAlarm=setAlarm
    const check=()=>device.send('alarmStatus')
    check()
    document.addEventListener('visibilitychange',check)
    return ()=>{delete window.zkAlarm;document.removeEventListener('visibilitychange',check)}
  },[device])
  useEffect(()=>{
    if(!sounding)return
    // A modal reader is in the browser's top layer, above every z-index.
    const sync=()=>setOverlay(document.querySelector('dialog[open]')||document.body)
    sync()
    const observer=new MutationObserver(sync)
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
    return ()=>observer.disconnect()
  },[sounding])
  function silence(){
    if(alarm){device?.send('stopAlarm');setAlarm(false)}
    stop()
    status('')
  }
  useEffect(()=>{
    if(!sounding||!navigator.mediaSession||device)return
    const media=navigator.mediaSession
    for(const action of ['pause','stop'])try{media.setActionHandler(action,silence)}catch{}
    return ()=>{for(const action of ['pause','stop'])try{media.setActionHandler(action,null)}catch{}}
  },[sounding,device])
  function release(){
    const player=audio.current
    audio.current=null
    if(!player)return
    player.onplaying=player.onended=player.onerror=player.onpause=null
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  function stop(){
    release()
    setPlaying(false)
    setLoading(false)
  }
  function play(){
    if(!settings.voice)return
    release()
    const player=new Audio()
    audio.current=player
    setLoading(true)
    setPlaying(false)
    status('')
    function failed(error){
      if(audio.current!==player)return
      const denied=error?.name==='NotAllowedError'
      const invalid=player.error?.code===3
      stop()
      status(denied
        ?ar('منع المتصفح تشغيل الصوت. اسمح بالصوت لهذا الموقع ثم اضغط «جرّب الأذان».','Playback blocked. Allow sound for this site, then tap Preview adhan.')
        :invalid
          ?ar('تعذّر قراءة التسجيل. جرّب صوتًا آخر.','Unable to decode the recording. Try another voice.')
          :ar('تعذّر تحميل الأذان. تحقق من الاتصال ثم أعد المحاولة.','Could not load the adhan. Check your connection and retry.'))
    }
    player.onplaying=()=>{setLoading(false);setPlaying(true)}
    player.onended=stop
    player.onpause=()=>{if(audio.current===player)stop()}
    player.onerror=failed
    const prefix=device?(device.ios?'./':'file:///android_res/raw/'):'/adhan/'
    player.src=prefix+'a'+settings.voice+'.mp3'
    player.play().catch(failed)
  }
  useEffect(()=>release,[])
  useEffect(()=>{
    if(device || !active || !settings.coords)return
    let day,rows
    const tick=()=>{
      const now=new Date()
      if(day!==now.toDateString()){
        day=now.toDateString()
        setToday(now)
        rows=schedule(settings,now)
      }
      for(const {id,time} of rows){
        for(const early of [true,false]){
          const flag=id+(early?'-before':'-adhan')
          if(!settings.alerts[flag])continue
          const due=+time-(early?settings.minutes*60000:0)
          if(!Number.isFinite(due)||+now<due||+now>=due+60000)continue
          const marker=key+':'+flag
          try {
            if(localStorage.getItem(marker)===day)continue
            localStorage.setItem(marker,day)
          } catch {if(tick[flag]===day)continue;tick[flag]=day}
          const title=early?ar('باقي '+settings.minutes+' دقائق على أذان '+names[id],id+' in '+settings.minutes+' min'):ar('حان وقت صلاة '+names[id],'Time for '+id)
          if(!early && settings.voice)play()
          status(title)
          if(permission==='granted')notify(title,clock(time,rtl),flag,'/')
        }
      }
    }
    tick()
    const timer=setInterval(tick,10000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[device,settings,active,permission,rtl])
  const label=id=>rtl?names[id]:id[0].toUpperCase()+id.slice(1)
  const toggle=(id,suffix)=>{
    const flag=id+suffix
    return <input type="checkbox" style={{width:18,height:18,accentColor:'#37ad83'}} aria-label={label(id)+' '+(suffix==='-before'?ar('قبل الأذان','before'):ar('الأذان','adhan'))} checked={!!settings.alerts[flag]} onChange={e=>update({alerts:{...settings.alerts,[flag]:e.target.checked}})}/>
  }
  const [clockNow,setClockNow]=useState(()=>new Date())
  useEffect(()=>{
    if(!active||(!settings.coords&&!settings.salawat))return
    const refresh=()=>setClockNow(new Date())
    refresh()
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[active,settings.coords,settings.salawat])
  let upcoming=null
  if(settings.coords){
    const tomorrow=new Date(clockNow)
    tomorrow.setDate(tomorrow.getDate()+1)
    const next=[...schedule(settings,clockNow),...schedule(settings,tomorrow)].find(row=>row.time>clockNow)
    if(next){
      const mins=Math.ceil((next.time-clockNow)/60000)
      const h=Math.floor(mins/60),m=mins%60
      upcoming={label:label(next.id),time:clock(next.time,rtl),remaining:rtl?
        'بعد '+(h?h+' س ':'')+m+' د':(h?h+'h ':'')+m+'m left'}
    }
  }
  const box={background:'var(--surface)',border:'1px solid var(--line)',padding:15,borderRadius:16,marginBottom:14,color:'var(--ink)',fontSize:14}
  const nextSalawat=settings.salawat&&device?
    [clockNow,new Date(clockNow.getFullYear(),clockNow.getMonth(),clockNow.getDate()+1)]
      .flatMap(d=>salawatTimes(d,settings.salawatInterval)).find(t=>t>+clockNow):null
  const panel = <>
  {device&&<section className="native-reminders" style={box}>
    <label style={{justifyContent:'space-between',color:'var(--accent)',fontSize:17}}>
      <b>{ar('تذكير «صلِّ على محمد» ﷺ','Salawat reminder')}</b>
      <input type="checkbox" checked={!!settings.salawat} onChange={e=>update({salawat:e.target.checked})}/>
    </label>
    {settings.salawat?<label style={{justifyContent:'space-between',flexWrap:'wrap'}}>
      {ar('التكرار','Repeat')}
      <select style={control} value={settings.salawatInterval||0} onChange={e=>update({salawatInterval:Number(e.target.value)})}>
        <option value="0">{ar('يوميًا الساعة ١٢ الظهر','Daily at noon')}</option>
        {[60,30,15].map(m=><option key={m} value={m}>{ar('كل '+m.toLocaleString('ar-EG')+' دقيقة','Every '+m+' min')}</option>)}
      </select>
    </label>:<p>{ar('التذكير المستقل مقفول. فعّله من هنا من غير تحديد موقعك.','Reminders are off. No location is needed.')}</p>}
    {nextSalawat&&<small>{settings.salawatInterval?ar('من ٩ صباحًا لحد ٩ مساءً. ','9 am to 9 pm. '):''}
      {ar('الموعد التالي في الجدول ','Next planned time ')}{clock(new Date(nextSalawat),rtl)}
      {ar('، مع أولوية الأذان.',' · Adhan takes priority.')}</small>}
    <div style={line}>
      {!device.ios&&<button style={control} onClick={()=>device.send('reminderVoice')}>{ar('جرّب واختار صوت رجالي','Preview and choose a male voice')}</button>}
      <button style={control} onClick={()=>device.send('test',{voice:4})}>{ar('اختبار التذكير بعد ٢٠ ثانية','Test reminder in 20 seconds')}</button>
    </div>
    {!device.ios&&<p>{checks?.voice?ar('الصوت المختار · ','Selected voice · ')+checks.voice:
      ar('الاختيار التلقائي لصوت عربي رجالي. لو نوع الصوت مش معروف، اختار صوت بنفسك وإلا هيظهر إشعار عادي.','Automatic male Arabic voice. If none is identified, pick one or receive a regular alert.')}</p>}
    {checks&&<div style={{color:'var(--error)'}}>
      {!checks.notifications&&<button style={control} onClick={()=>device.send('notificationSettings')}>{ar('الإشعارات مقفولة · افتح الإعدادات','Notifications disabled · Open settings')}</button>}
      {!checks.exact&&<p>{ar('اسمح بالمنبّهات الدقيقة عند تشغيل الاختبار.','Allow exact alarms when testing.')}</p>}
      {!checks.audible&&<p>{ar('صوت المنبّه مكتوم. ارفعه من إعدادات الصوت.','Alarm volume is muted. Turn it up in sound settings.')}</p>}
    </div>}
    <output role="status">{nativeMessage}</output>
  </section>}
  <details id="prayer-panel" style={box}>
    <summary style={{color:'var(--accent)',cursor:'pointer'}}>🕌 {ar('مواقيت الصلاة والأذان والقبلة','Prayer times, adhan & Qibla')}</summary>
    <div style={line}>
      <button style={control} onClick={locate}>{settings.coords?ar('تحديث الموقع','Update location'):ar('تحديد موقعي','Use my location')}</button>
      {settings.coords && <span dir="ltr">{settings.coords.join(', ')}</span>}
    </div>
    <small>{ar('يُحفظ الموقع على جهازك. حدّثه عند السفر واضبط توقيت الجهاز على التوقيت المحلي.','Location is saved locally. Refresh when travelling and use local device time.')}</small>
    <Compass device={device} rtl={rtl}/>
    {settings.coords && <>
      <label style={line}>{ar('طريقة الحساب','Calculation method')}
        <select style={control} value={settings.method} onChange={e=>update({method:e.target.value})}>{Object.keys(methods).map(k=><option key={k} value={k}>{rtl?methods[k]:k}</option>)}</select>
      </label>
      <label style={line}>{ar('التذكير قبل الأذان','Remind me before')}
        <select style={control} value={settings.minutes} onChange={e=>update({minutes:Number(e.target.value)})}>{[5,10,15,20,30].map(n=><option key={n} value={n}>{n} {ar('دقيقة','min')}</option>)}</select>
      </label>
      <table style={{width:'100%',textAlign:'center',marginTop:12,lineHeight:2.4,fontSize:13}}>
        <thead style={{color:'var(--accent)'}}><tr>{(rtl?['الصلاة','الوقت','تذكير','الأذان']:['Prayer','Time','Before','Adhan']).map(t=><th key={t}>{t}</th>)}</tr></thead>
        <tbody>{schedule(settings,today).map(({id,time})=><tr key={id}><td>{label(id)}</td>{Number.isFinite(+time)?<><td>{clock(time,rtl)}</td><td>{toggle(id,'-before')}</td><td>{toggle(id,'-adhan')}</td></>:<td colSpan={3}>—</td>}</tr>)}</tbody>
      </table>
    </>}
    <div style={line}>
      <select aria-label={ar('صوت المؤذن','Adhan voice')} style={control} value={settings.voice} onChange={e=>{stop();status('');update({voice:Number(e.target.value)})}}>
        {[1,2,3,0].map(n=><option key={n} value={n}>{n?ar('صوت المؤذن ','Adhan voice ')+n:ar('إشعار فقط','Notification only')}</option>)}
      </select>
      {!!settings.voice && <button style={control} onClick={loading||playing?stop:play}>{loading?ar('إلغاء التحميل','Cancel loading'):playing?ar('إيقاف','Stop'):ar('جرّب الأذان','Preview adhan')}</button>}
    </div>
    {device?<div className="native-reminders">
      <label><input type="checkbox" checked={settings.spoken} onChange={e=>update({spoken:e.target.checked})}/>
        {ar('«صلِّ على محمد» في تذكيرات ما قبل الصلاة','Spoken salawat before prayer')}</label>
      <div style={line}>
        <button style={control} onClick={()=>device.send('test',{voice:settings.voice})}>{ar('اختبار بعد ٢٠ ثانية','Test in 20 seconds')}</button>
        <button style={control} onClick={()=>update({nativeEnabled:true})}>{ar('تحديث تنبيهات القفل','Refresh lock-screen alerts')}</button>
      </div>
      <small>{device.ios?ar('مقطع أذان مدته ٢٦ ثانية. افتح زكّاها لتجديد أقرب ٦٠ تنبيهًا.','26-second adhan. Reopen Zakkaha to renew the next 60 alerts.'):ar('اسمح بالإشعارات والمنبّهات الدقيقة. اضبط صوت المنبّه واختبره والشاشة مقفولة.','Allow notifications and exact alarms. Set alarm volume and test with the screen locked.')}</small>
      <output role="status">{nativeMessage}</output>
    </div>:<>
    {permission!=='granted' && <button style={{...control,marginBlock:10}} onClick={request}>{permission==='denied'?ar('اسمح بالإشعارات من إعدادات المتصفح','Allow notifications in browser settings'):ar('تفعيل الإشعارات','Enable notifications')}</button>}
    <p style={{color:'var(--muted)',lineHeight:1.6,fontSize:12}}>{ar('اختر التنبيهات لكل صلاة وجرّب الصوت أولًا. يلزم بقاء التطبيق مفتوحًا. قد يؤخّر المتصفح التنبيهات في الخلفية أو يمنع التشغيل التلقائي.','Select alerts per prayer and preview audio first. Keep the app open. Background timers and autoplay may be restricted.')}</p>
    </>}
    {message && <div role="status" style={{color:'var(--error)'}}>{message}</div>}
  </details></>
  return {panel,upcoming,stopButton:sounding&&overlay&&createPortal(
    <button type="button" className="adhan-stop" onClick={silence}>{ar("■ إيقاف الأذان الآن","■ Stop adhan now")}</button>,overlay)}
}
