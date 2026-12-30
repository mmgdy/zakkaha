export const NISAB_METHODS=Object.freeze({
  egypt:{grams:85,metal:'gold21'},
  pureGold:{grams:85,metal:'gold24'},
  silver:{grams:595,metal:'silver'},
})
export const ZAKAT_RATE=0.025
const MAX_INPUT=1000000000000n
const pow10=scale=>10n**BigInt(scale)

// Keep the exact decimal coefficient and scale, never a binary floating-point
// value. Only empty input is treated as zero; malformed or out-of-range input
// is invalid. Both Arabic numeral systems and correctly grouped amounts work.
function parseDecimal(value,bounded=true){
  const text=String(value??'').trim().replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
    .replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/٫/g,'.').replace(/٬/g,',')
  if(!text)return {units:0n,scale:0}
  const parts=/^(?:(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d*))?|\.(\d+))$/.exec(text)
  if(!parts)return null
  const whole=(parts[1]||'0').replace(/,/g,'').replace(/^0+(?=\d)/,'')
  const fraction=(parts[2]??parts[3]??'').replace(/0+$/,'')
  if(bounded&&(whole.length>13||BigInt(whole)>MAX_INPUT||(BigInt(whole)===MAX_INPUT&&fraction)))return null
  const scale=fraction.length
  return {units:BigInt(whole+fraction),scale}
}
export function decimalInput(value){return parseDecimal(value)}

function atScale(decimal,scale){return decimal.units*pow10(scale-decimal.scale)}
function decimalString(units,scale){
  if(!scale)return units.toString()
  const digits=units.toString().padStart(scale+1,'0')
  const fraction=digits.slice(-scale).replace(/0+$/,'')
  return digits.slice(0,-scale)+(fraction?'.'+fraction:'')
}

// The financial decision is made at the full precision of every input;
// a decimal string carries the exact result into the display layer.
export function calculateZakat({cash,gold,silver,trade,deductions,price,method,hawl}){
  const values=[cash,gold,silver,trade,deductions].map(decimalInput)
  const unitPrice=decimalInput(price)
  const benchmark=Object.hasOwn(NISAB_METHODS,method)?NISAB_METHODS[method]:null
  if(!benchmark||!unitPrice||unitPrice.units<=0n||values.some(v=>v===null))
    return {valid:false}
  const scale=Math.max(unitPrice.scale,...values.map(v=>v.scale))
  const [money,goldValue,silverValue,goods,eligibleDebt]=values.map(v=>atScale(v,scale))
  const gross=money+goldValue+silverValue+goods
  const balance=gross-eligibleDebt
  const net=balance>0n?balance:0n
  const nisab=BigInt(benchmark.grams)*atScale(unitPrice,scale)
  const meets=net>=nisab
  // 2.5% = 25/1000 exactly, including sub-piastre results.
  const due=hawl==='yes'?(meets?decimalString(net*25n,scale+3):'0'):hawl==='no'?'0':null
  return {valid:true,gross:decimalString(gross,scale),net:decimalString(net,scale),
    nisab:decimalString(nisab,scale),meets,due,hawl}
}

// Nonnegative rational rounding to the nearest integer, ties up.
const roundRatio=(numerator,denominator)=>(2n*numerator+denominator)/(2n*denominator)

// Keep the existing helper's approximate two-decimal monetary valuation,
// but round it exactly (the preview and transferred amount are identical).
export function calculateMetalValue({weight,purity,price},type){
  if(type!=='gold'&&type!=='silver')return null
  const w=decimalInput(weight),p=decimalInput(purity),v=decimalInput(price)
  if(!w||!p||!v||w.units<=0n||p.units<=0n||v.units<=0n)return null
  const purityBase=type==='gold'?24n:1000n
  if(p.units>purityBase*pow10(p.scale))return null
  const numerator=w.units*p.units*v.units
  const denominator=purityBase*pow10(w.scale+p.scale+v.scale)
  if(numerator>MAX_INPUT*denominator)return null
  return decimalString(roundRatio(numerator*100n,denominator),2)
}

// Currency formatting uses Intl for locale grouping, symbol and digit shape,
// but never converts the amount to a Number. Only the payable amount is
// rounded to two decimal places; balances and nisab retain meaningful digits.
export function formatZakatMoney(value,locale,currency,exact=false){
  const decimal=parseDecimal(value,false)
  if(!decimal)throw new TypeError('Invalid monetary amount')
  const scale=exact?Math.max(2,decimal.scale):2
  const units=scale>=decimal.scale?atScale(decimal,scale):roundRatio(decimal.units,pow10(decimal.scale-scale))
  const digits=units.toString().padStart(scale+1,'0')
  const whole=BigInt(digits.slice(0,-scale))
  const fraction=digits.slice(-scale)
  const digitFormat=new Intl.NumberFormat(locale,{useGrouping:false})
  const localizedFraction=Array.from(fraction,d=>digitFormat.format(Number(d))).join('')
  return new Intl.NumberFormat(locale,{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2})
    .formatToParts(whole).map(part=>part.type==='fraction'?localizedFraction:part.value).join('')
}
