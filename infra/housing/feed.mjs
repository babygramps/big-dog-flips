import { createServer } from 'node:http'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export const day = 86400000
const api = 'https://api.rentcast.io/v1/listings/sale?latitude=37.865&longitude=-122.145&radius=19&propertyType=Multi-Family&status=Active&limit=500'

export function normalize(rows, now) {
  if (!Array.isArray(rows)) throw Error('Invalid inventory')
  const listings = new Map()
  const numeric = n => Number.isFinite(n) && n >= 0 ? n : null
  for (const r of rows) {
    if (r?.status !== 'Active' || r.propertyType !== 'Multi-Family' || r.state !== 'CA' ||
        typeof r.formattedAddress !== 'string' || !r.city || !Number.isInteger(r.price) || r.price<=0) continue
    const name = r.formattedAddress.trim()
    if (!name) continue
    listings.set(name,{
      name, city:r.city, price:r.price, beds:numeric(r.bedrooms), baths:numeric(r.bathrooms),
      lat:Number.isFinite(r.latitude)?r.latitude:null,
      lng:Number.isFinite(r.longitude)?r.longitude:null,
      year:numeric(r.yearBuilt), lot:numeric(r.lotSize),
      mls:typeof r.mlsNumber==='string'?r.mlsNumber:null,
      area:numeric(r.squareFootage), listed:Date.parse(r.listedDate) || null
    })
  }
  return { updated:now, truncated:rows.length>=500, homes:[...listings.values()] }
}

// The single feed process serializes callers. Record the attempt before
// contacting RentCast so a timeout or container restart can't repeat a call.
export function feed(load, store, request, clock=Date.now) {
  let pending
  async function refresh(){
    const state=await load()
    const now=clock()
    if (!state.attempt || now-state.attempt>=day) {
      await store({...state,attempt:now})
      try {
        const data=normalize(await request(),now)
        await store({attempt:now,data})
        return data
      } catch { console.error('Housing refresh failed') }
    }
    if (!state.data || now-state.data.updated>7*day) throw Error('Unavailable')
    return state.data
  }
  return ()=>pending ??= refresh().finally(()=>{pending=null})
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const key=(await readFile('/run/secrets/rentcast','utf8')).trim()
  const path='/cache/inventory.json'
  const get=feed(async()=>{
    try {return JSON.parse(await readFile(path,'utf8'))}
    catch(e){if(e.code==='ENOENT')return {}; throw e}
  },async state=>{
    await writeFile(path+'.new', JSON.stringify(state),{mode:0o600})
    await rename(path+'.new',path)
  },async()=>{
    const response=await fetch(api,{headers:{'X-Api-Key':key},redirect:'error',signal:AbortSignal.timeout(18000)})
    if(!response.ok) throw Error('Feed error')
    return response.json()
  })
  createServer(async(req,res)=>{
    if(req.method!=='GET'||req.url!=='/inventory') return res.writeHead(404).end()
    try {
      const data=await get()
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
    } catch {res.writeHead(503).end()}
  }).listen(3100)
}
