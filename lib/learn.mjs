// Keep the original titles and every valid video URL. YouTube may publish a
// short and full version under the same title; show them as one lesson.
export const normalizedTitle = title => title.normalize('NFKC')
  .replace(/[\u200e\u200f\u061c\u0640\u064b-\u065f\u0670]/g, '')
  .replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
  .replace(/\s+/g, ' ').trim().toLowerCase()

const known = new Map([
  ['تطبيق الموسوعة التاريخية من مؤسسة الدرر السنية - تحديث جديد', 'Dorar Historical Encyclopedia app — new update'],
  ['منصة الجامع الصحيح في الأذكار والأدعية', 'Authentic Adhkar and Supplications platform'],
  ['تطبيق الأخلاق والسلوك والآداب', 'Ethics, Conduct and Etiquette app'],
].map(([ar, en]) => [normalizedTitle(ar), en]))

export function englishLessonTitle(title) {
  const key = normalizedTitle(title)
  if (known.has(key)) return known.get(key)
  const series = key.match(/^من أذكار المسلم\s*\((\d+)\)$/)
  if (series) return 'Remembrances of a Muslim (' + series[1] + ')'
  return /[\u0600-\u06ff]/.test(title) ? null : title
}

export function groupLessons(rows) {
  const groups = new Map(), seen = new Set()
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row.title !== 'string' || !/^[\w-]{11}$/.test(row.id) || seen.has(row.id)) continue
    const title = row.title.trim(), key = normalizedTitle(title)
    if (!key) continue
    seen.add(row.id)
    if (!groups.has(key)) groups.set(key, { title, titleEn: englishLessonTitle(title), ids: [] })
    groups.get(key).ids.push(row.id)
  }
  return [...groups.values()]
}
