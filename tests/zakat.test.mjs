import assert from 'node:assert/strict'
import {calculateZakat,decimalInput,calculateMetalValue,formatZakatMoney} from '../lib/zakat.mjs'

const base={cash:'8500',gold:'',silver:'',trade:'',deductions:'',price:'100',method:'egypt',hawl:'yes'}
const calc=overrides=>calculateZakat({...base,...overrides})
const money=(value,lang='en',exact=false)=>formatZakatMoney(value,lang==='ar'?'ar-EG':'en-EG','EGP',exact)
const formatted=(n,lang='en')=>new Intl.NumberFormat(lang==='ar'?'ar-EG':'en-EG',{style:'currency',currency:'EGP',minimumFractionDigits:2,maximumFractionDigits:2}).format(n)

assert.equal(calc().nisab,'8500')
assert.equal(calc().due,'212.5')
assert.equal(calc({cash:'8499.99'}).due,'0')
assert.equal(calc({cash:'10000',gold:'2000',silver:'1000',trade:'3000',deductions:'1000'}).due,'375')
assert.equal(calc({hawl:'unsure'}).due,null)
assert.equal(calc({hawl:'no'}).due,'0')
assert.equal(calc({method:'silver',price:'10',cash:'5950'}).due,'148.75')
assert.equal(calc({method:'pureGold'}).nisab,'8500')
assert.equal(calc({deductions:'9000'}).net,'0')

// Regression: IEEE-754 made the exact boundary falsely ineligible.
for(const method of ['egypt','pureGold']){
  for(const [cash,meets,due,display] of [
    ['340000.84',false,'0',0],
    ['340000.85',true,'8500.02125',8500.02],
    ['340000.86',true,'8500.0215',8500.02],
  ]){
    const r=calc({method,price:'4000.01',cash})
    assert.equal(r.nisab,'340000.85')
    assert.equal(r.net,cash)
    assert.equal(r.meets,meets)
    assert.equal(r.due,due)
    for(const lang of ['ar','en']){
      assert.equal(money(r.due,lang),formatted(display,lang))
      assert.equal(money(r.nisab,lang,true),formatted(340000.85,lang))
    }
  }
}
for(const [cash,meets,due] of [['29755.94',false,'0'],['29755.95',true,'743.89875'],['29755.96',true,'743.899']]){
  const r=calc({method:'silver',price:'50.01',cash})
  assert.equal(r.nisab,'29755.95');assert.equal(r.meets,meets);assert.equal(r.due,due)
}
const mixed=calc({price:'4000.01',cash:'340000.80',gold:'.03',silver:'.04',trade:'.01',deductions:'.03'})
assert.equal(mixed.gross,'340000.88');assert.equal(mixed.net,'340000.85');assert.equal(mixed.due,'8500.02125')
assert.equal(calc({price:'4000.01',cash:'340000.80',gold:'.03',silver:'.04',trade:'.01',deductions:'.04'}).due,'0')
assert.equal(calc({price:'4000.01',cash:'340000.85',hawl:'no'}).due,'0')
assert.equal(calc({price:'4000.01',cash:'340000.85',hawl:'unsure'}).due,null)

// No epsilon or precision loss: even a fraction of a piastre matters.
for(const [cash,meets] of [['340000.84999999999999999999',false],['340000.85',true],['340000.85000000000000000001',true]]){
  const r=calc({price:'4000.01',cash})
  assert.equal(r.meets,meets);assert.equal(r.net,cash)
}
const subCent=calc({price:'4000.01001',cash:'340000.85084'})
assert.equal(subCent.nisab,'340000.85085');assert.equal(subCent.meets,false)
assert.match(money(subCent.nisab,'en',true),/340,000\.85085/)
assert.match(money(subCent.net,'ar',true),/٣٤٠٬٠٠٠٫٨٥٠٨٤/)
assert.equal(calc({price:'0.000000000000001',cash:'0.00000000000008499999999999'}).meets,false)
assert.equal(calc({price:'0.000000000000001',cash:'0.000000000000085'}).meets,true)
assert.equal(calc({cash:'0'}).net,'0')
assert.equal(calc({cash:'0'}).due,'0')
assert.equal(calc({cash:'',gold:'',silver:'',trade:''}).gross,'0')
assert.equal(calc({cash:'1000000000000',gold:'1000000000000',silver:'1000000000000',trade:'1000000000000'}).gross,'4000000000000')
assert.match(money('4000000000000.00001','en',true),/4,000,000,000,000\.00001/)
for(const invalid of ['-5','NaN','Infinity','abc','1e3','1,2','1٬2','0.1.2','1000000000000.000001']){
  assert.equal(calc({cash:invalid}).valid,false,invalid)
  assert.equal(calc({price:invalid}).valid,false,invalid)
}
for(const invalid of ['0','','٠','٠٫٠'])assert.equal(calc({price:invalid}).valid,false)
assert.equal(calc({method:'toString'}).valid,false)
assert.equal(calc({method:'nonexistent'}).valid,false)
assert.deepEqual(decimalInput('١٢٣٫٤٥'),{units:12345n,scale:2})
assert.deepEqual(decimalInput('۱۲۳.۴۵'),{units:12345n,scale:2})
for(const cash of ['٣٤٠٬٠٠٠٫٨٥','۳۴۰٬۰۰۰٫۸۵','340,000.85','340000.85']){
  const r=calc({price:'٤٬٠٠٠٫٠١',cash})
  assert.equal(r.net,'340000.85');assert.equal(r.meets,true);assert.equal(r.due,'8500.02125')
}
// Correct half-up display; no rounding before deciding eligibility.
assert.equal(money('8500.025'),formatted(8500.03))
assert.equal(money('8500.02499999999999999'),formatted(8500.02))
assert.equal(money('9.999'),formatted(10))
assert.equal(money('0','ar'),formatted(0,'ar'))
assert.equal(calculateMetalValue({weight:'85',purity:'24',price:'4000.01'},'gold'),'340000.85')
assert.equal(calculateMetalValue({weight:'595',purity:'1000',price:'50.01'},'silver'),'29755.95')
assert.equal(calculateMetalValue({weight:'1',purity:'24',price:'1.005'},'gold'),'1.01')
assert.equal(calculateMetalValue({weight:'0',purity:'24',price:'100'},'gold'),null)
assert.equal(calculateMetalValue({weight:'1',purity:'25',price:'100'},'gold'),null)
assert.equal(calculateMetalValue({weight:'1',purity:'1001',price:'100'},'silver'),null)
assert.equal(calculateMetalValue({weight:'١',purity:'٢١',price:'٤٠٠٠٫٠١'},'gold'),'3500.01')
console.log('PASS: exact 85 g and 595 g boundaries, sub-piastre precision, mixed assets, deductions, hawl, invalid and zero inputs, both Arabic numeral systems, currency formatting and metal helpers.')
