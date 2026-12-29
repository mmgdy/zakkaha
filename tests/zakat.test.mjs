import assert from 'node:assert/strict'
import {calculateZakat,decimalInput} from '../lib/zakat.mjs'
const base={cash:'8500',gold:'',silver:'',trade:'',deductions:'',price:'100',method:'egypt',hawl:'yes'}
assert.equal(calculateZakat(base).nisab,8500)
assert.equal(calculateZakat(base).due,212.5)
assert.equal(calculateZakat({...base,cash:'8499.99'}).due,0)
assert.equal(calculateZakat({...base,cash:'10000',gold:'2000',silver:'1000',trade:'3000',deductions:'1000'}).due,375)
assert.equal(calculateZakat({...base,hawl:'unsure'}).due,null)
assert.equal(calculateZakat({...base,hawl:'no'}).due,0)
assert.equal(calculateZakat({...base,method:'silver',price:'10',cash:'5950'}).due,148.75)
assert.equal(calculateZakat({...base,method:'pureGold'}).nisab,8500)
assert.equal(calculateZakat({...base,cash:'-5'}).valid,false)
assert.equal(calculateZakat({...base,price:'0'}).valid,false)
assert.equal(calculateZakat({...base,price:'abc'}).valid,false)
assert.equal(decimalInput('١٢٣٫٤٥'),123.45)
assert.equal(decimalInput('۱۲۳.۴۵'),123.45)
assert.equal(calculateZakat({...base,deductions:'9000'}).net,0)
console.log('Zakat calculation: exact nisab, below threshold, combined assets, deductions, hawl, Arabic digits and validation passed')
