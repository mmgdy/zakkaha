import {SITE_ORIGIN,infoKeys} from '../lib/siteInfo.mjs'
import {sections} from '../lib/sections.mjs'
export default function sitemap(){
  return [...Object.values(sections).filter(s=>s.index).map(s=>s.path),...infoKeys.map(id=>'/'+id)]
    .map(path=>({url:SITE_ORIGIN+path}))
}
