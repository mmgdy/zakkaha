import text from '../../../lib/uthmani.json'
export function GET(){
  return Response.json(text.flatMap((s,n)=>s.map(([verse,page,juz,hizb],i)=>
    [n+1,i+1,page,juz,hizb,verse.trim()])))
}
