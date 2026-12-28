import React,{useState,useEffect,useRef} from 'react'
import {Coordinates,Qibla} from 'adhan'
import {compassReading} from '../lib/companion.mjs'

export default function Compass({device,rtl}){
  const [active,setActive]=useState(false)
  const [angle,setAngle]=useState(null)
  const [error,report]=useState(false)
  const history=useRef([])
  const label=(ar,en)=>rtl?ar:en
  function clear(){history.current=[];setAngle(null)}
  function stop(){
    setActive(false)
    clear()
    device?.send('compassStop')
  }
  useEffect(()=>{
    if(!device)return
    const close=()=>{if(document.hidden||!panel?.open)stop()}
    const panel=document.getElementById('prayer-panel')
    panel?.addEventListener('toggle',close)
    document.addEventListener('visibilitychange',close)
    return ()=>{
      panel?.removeEventListener('toggle',close)
      document.removeEventListener('visibilitychange',close)
      device.send('compassStop')
    }
  },[device])
  useEffect(()=>{
    if(!active)return
    window.zkHeading=sample=>{
      if(!sample){clear();return}
      if(sample.error){stop();report(true);return}
      const now=Date.now()
      history.current=[...history.current.filter(s=>now-s.time<=1800),sample]
      const reading=compassReading(history.current,now)
      if(!reading){setAngle(null);return}
      const target=Qibla(new Coordinates(reading.lat,reading.lon))
      setAngle(Number.isFinite(target)?(target-reading.heading+540)%360-180:null)
    }
    const timer=setInterval(()=>{
      if(Date.now()-(history.current.at(-1)?.time||0)>1250)clear()
    },250)
    device.send('compassStart')
    return ()=>{clearInterval(timer);delete window.zkHeading}
  },[active])
  return <div className="zk-compass">
    {device?<button onClick={()=>{report(false);if(active)stop();else setActive(true)}}>
      {active?label('إيقاف البوصلة','Stop compass'):label('تحديد القبلة بالحسّاس','Find Qibla with compass')}
    </button>:<small>{label('اتجاه القبلة متاح في تطبيق زكّاها للموبايل عند توفّر قراءة دقيقة للشمال الحقيقي.','Qibla requires a reliable true-north reading in the Zakkaha mobile app.')}</small>}
    {error&&<small role="status">{label('تعذر التحقق من الاتجاه. راجع إذن الموقع الدقيق وتوفر البوصلة.','No reliable direction. Check precise location permission and compass availability.')}</small>}
    {active&&(angle===null?<small role="status">{label('الاتجاه غير مؤكد. ضع الهاتف أفقيًا وثبّته بعيدًا عن المعادن. السهم مخفي حتى تستقر القراءة.','Direction unconfirmed. Hold your phone flat and still, away from metal. The arrow stays hidden until readings stabilize.')}</small>:
      <div className="direction">
        <div className="dial" aria-hidden="true"><span style={{transform:'rotate('+angle+'deg)'}}>↑</span></div>
        <b>{label('اتجاه القبلة التقديري','Estimated Qibla')}</b>
        <small>{label('أعلى الهاتف هو الأمام. هامش الخطأ المقدّر لا يتجاوز ٣ درجات.','Top of phone is forward. Estimated uncertainty up to 3°.')}</small>
      </div>)}
  </div>
}
