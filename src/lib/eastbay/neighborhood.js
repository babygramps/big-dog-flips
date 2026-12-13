import { readFileSync } from 'node:fs'

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
const streets = read('streets.json')
const nearby = read('nearby.json')

const suffixes = {street:'st',avenue:'ave',boulevard:'blvd',road:'rd',drive:'dr',court:'ct',place:'pl',lane:'ln'}
const suffix = /\s+(st|ave|blvd|rd|dr|ct|pl|ln|way)$/
function key(city,street){
  return city+'|'+street.replace(/[^a-z0-9]/g,'')
}

// Only infer a neighborhood for an unambiguous range, respecting street side.
// Some Census segments omit the suffix on just one side of the street.
export function neighborhood({name,city}){
  if (!name || !city) return null
  const address=name.split(',')[0].trim().toLowerCase()
  const parts=address.match(/^(\d+)[a-z]?(?:(?:\s*-\s*|\s+\d+-)\d+[a-z]?)?\s+(?:1\/2\s+)?(.+)$/)
  if (!parts) return null
  const num=Number(parts[1])
  const street=parts[2].replace(/\s+(?:#|apt\b|unit\b).*$/,'').replaceAll('.','')
    .replace(/\b\w+$/,word=>suffixes[word] || word)
  const base=street.replace(suffix,'')
  const variants=[street]
  if(base!==street) variants.push(base)
  else if(!/\d$/.test(base)) variants.push(...['ave','st','blvd','rd'].map(s=>base+' '+s))
  for(const index of [streets,nearby]){
    const rows=variants.map(v=>index[key(city,v)] || [])
    const eligible=([a,b,p])=>num>=a && num<=b && (p!=='E' && p!=='O' || p==='EO'[num%2])
    for(const group of [rows[0],rows.slice(1).flat()]){
      const names=new Set(group.filter(eligible).map(row=>row[3]))
      if(names.size) return names.size===1 ? [...names][0] : null
    }
  }
  return null
}
