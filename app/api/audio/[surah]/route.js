import {RECITERS,surahStream} from '../../../../lib/reciters'

export async function GET(request,{params}){
  const n=Number(params.surah)
  const key=new URL(request.url).searchParams.get('reciter') || 'dosari'
  if(!Object.hasOwn(RECITERS,key)||!Number.isInteger(n)||n<1||n>114)
    return new Response('Invalid recording',{status:400})
  return Response.redirect(surahStream(key,n),307)
}
