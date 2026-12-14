import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const blocks=JSON.parse(gunzipSync(readFileSync(new URL('./blocks.json.gz',import.meta.url))))

// Known differences between listing addresses and Census street ranges.
// Only use the corrected address for the map, never for the listing itself.
const aliases=new Map([
  ['1002-1004 36th St, Oakland, CA 94607','1002 36th St, Oakland, CA 94608'],
  ['1448 E 23rd Ave, Oakland, CA 94606','1448 23rd Ave, Oakland, CA 94606']
])

// Estimate a street location, not a parcel. The feed's coordinates take priority.
export function locate(home){
  if(Number.isFinite(home.lat) && Number.isFinite(home.lng)) return home
  const address=aliases.get(home.name)??home.name
  const zip=address?.match(/\b(\d{5})(?:-\d{4})?$/)?.[1]
  if(!zip) return home
  const parts=address.split(',')[0].toLowerCase().match(/^(\d+)[a-z]?(?:(?:\s*-\s*|\s+\d+-)\d+[a-z]?)?\s+(?:1\/2\s+)?(.+)$/)
  if(!parts) return home
  const num=Number(parts[1])
  const street=parts[2].replace(/\s+(?:#|apt\b|unit\b).*$/,'').replaceAll('.','')
    .replace(/\bstreet$/,'st').replace(/\bavenue$/,'ave').replace(/\bboulevard$/,'blvd')
  const base=street.replace(/\s+(st|ave|blvd|rd|dr|ct|pl|ln|way)$/,'')
  const variants=street===base?[street,base+' st',base+' ave',base+' blvd']:[street,base]
  for(const variant of variants){
    const rows=blocks[zip+'|'+variant.replace(/[^a-z0-9]/g,'')] || []
    const hits=rows.filter(([a,b])=>num>=Math.min(a,b)&&num<=Math.max(a,b))
    const sameSide=hits.filter(([a,b])=>a%2===num%2||b%2===num%2)
    const points=(sameSide.length?sameSide:hits).map(([a,b,x,y,u,v])=>{
      const t=a===b ? .5 : (num-a)/(b-a)
      return {lat:+(y+(v-y)*t).toFixed(5),lng:+(x+(u-x)*t).toFixed(5)}
    })
    if(points.length && points.every(p=>Math.hypot(p.lat-points[0].lat,p.lng-points[0].lng)<.001)){
      return {...home,...points[0],approximate:true}
    }
  }
  return home
}
