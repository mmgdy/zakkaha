export const NISAB_METHODS=Object.freeze({
  egypt:{grams:85,metal:'gold21'},
  pureGold:{grams:85,metal:'gold24'},
  silver:{grams:595,metal:'silver'},
})
export const ZAKAT_RATE=0.025
export function decimalInput(value){
  const text=String(value??'').trim().replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/٫/g,'.').replace(/٬/g,'')
  if(!text)return 0
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return NaN
  const n=Number(text)
  return Number.isFinite(n)&&n<=1e12?n:NaN
}
export function calculateZakat({cash,gold,silver,trade,deductions,price,method,hawl}){
  const values=[cash,gold,silver,trade,deductions].map(decimalInput)
  const unitPrice=decimalInput(price),benchmark=NISAB_METHODS[method]
  if(!benchmark||!Number.isFinite(unitPrice)||unitPrice<=0||values.some(n=>!Number.isFinite(n)||n<0))
    return {valid:false}
  const [money,goldValue,silverValue,goods,eligibleDebt]=values
  const gross=money+goldValue+silverValue+goods
  const net=Math.max(0,gross-eligibleDebt)
  const nisab=benchmark.grams*unitPrice
  const meets=net>=nisab
  const due=hawl==='yes'?(meets?net*ZAKAT_RATE:0):hawl==='no'?0:null
  return {valid:true,gross,net,nisab,meets,due,hawl}
}
