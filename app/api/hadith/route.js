export const dynamic = 'force-dynamic'
export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const q      = searchParams.get('q')      || ''
  const focus  = searchParams.get('focus')  || ''
  const nawawi = searchParams.get('nawawi') || ''
  const idx    = parseInt(searchParams.get('idx') || '0', 10)

  const FOCUS_KEYWORDS = {
    patience:    'الصبر',
    discipline:  'المداومة',
    gratitude:   'الشكر',
    anger:       'الغضب',
    mindfulness: 'الذكر',
  }

  const NAWAWI_TERMS = [
    'إنما الأعمال بالنيات','الإسلام على خمس','من كان يؤمن بالله',
    'لا يؤمن أحدكم حتى يحب','من أحدث في أمرنا','الحلال بين',
    'الدين النصيحة','ما نهيتكم عنه فاجتنبوه','دع ما يريبك',
    'من حسن إسلام المرء','لا ضرر ولا ضرار','لا تغضب',
    'اتق الله حيثما كنت','احفظ الله يحفظك','إن الله كتب الإحسان',
    'من رأى منكم منكرا','من صام رمضان','اتقوا الله وصلوا',
    'استفت قلبك','خذ لنفسك ما يصلحك',
  ]

  let keyword = q
  if (focus)  keyword = FOCUS_KEYWORDS[focus] || 'النية'
  if (nawawi === '1') keyword = NAWAWI_TERMS[idx % NAWAWI_TERMS.length]

  if (searchParams.has('search')) {
    const token = process.env.DORAR_API_TOKEN
    if (!token) return Response.json({error:'unconfigured'}, {status:503})
    if (!keyword.trim()) return Response.json([], {status:400})
    try {
      const params = new URLSearchParams({q:keyword.trim(), limit:'10'})
      const response = await fetch('https://dorar.net/api/v1/hadith/search?' + params, {
        headers: {Authorization:'Bearer '+token}, signal:AbortSignal.timeout(8000), cache:'no-store'
      })
      if (!response.ok) throw Error()
      const {data} = await response.json()
      return Response.json(data.map(h => ({
        text:h.text, grade:h.grade, narrator:h.narrator,
        source:[h.muhaddith,h.source,h.page_or_number].filter(Boolean).join(' · '),
        dorarUrl:h.url, services:h.services
      })))
    } catch {
      return Response.json({error:'unavailable'}, {status:502})
    }
  }

  return Response.json({
    jsonpUrl: keyword
      ? `https://dorar.net/dorar_api.json?skey=${encodeURIComponent(keyword)}&callback=dorarCb`
      : null,
    keyword,
    nawawi: nawawi === '1' ? { idx, total: NAWAWI_TERMS.length, term: keyword } : null,
    dorarSearchUrl: `https://dorar.net/hadith/search?skey=${encodeURIComponent(keyword)}`,
  })
}
