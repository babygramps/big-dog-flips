import { locate } from '../src/lib/eastbay/location.js'
import { neighborhood } from '../src/lib/eastbay/neighborhood.js'
import { cities } from '../public/housing-calculator/listings.js'

let inventory, expires=0, pending
const visitors=new Map()

async function snapshot(){
  const response=await fetch('http://eastbay-feed:3100/inventory',{signal:AbortSignal.timeout(21000)})
  if(!response.ok) throw Error('Unavailable')
  const data=await response.json()
  inventory={...data,homes:data.homes.filter(h=>Object.hasOwn(cities,h.city)).map(h=>({...locate(h),neighborhood:neighborhood(h)}))}
  expires=Date.now()+300000
  return inventory
}

export default async function housing(req,res){
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST') return res.status(405).json({error:'Use POST.'})
  if(req.headers.origin!=='https://bigdogflip.com' || req.headers['sec-fetch-site']!=='same-origin')
    return res.status(403).json({error:'Open the housing calculator.'})
  const now=Date.now()
  for(const [ip,v] of visitors) if(v.until<=now) visitors.delete(ip)
  const ip=req.headers['cf-connecting-ip'] || req.socket?.remoteAddress
  const visitor=visitors.get(ip) ?? {count:0,until:now+60000}
  visitors.set(ip,visitor)
  if(++visitor.count>12) return res.status(429).json({error:'Please wait a minute before scanning again.'})
  try {
    if(now>=expires) pending ??= snapshot().finally(()=>{pending=null})
    return res.json(pending ? await pending : inventory)
  } catch {
    return res.status(503).json({error:'The listing feed is unavailable. Try the search links below.'})
  }
}
