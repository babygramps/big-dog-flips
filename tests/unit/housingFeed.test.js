import test from 'node:test'
import assert from 'node:assert/strict'
import { feed, normalize, day } from '../../infra/housing/feed.mjs'
import { matches } from '../../public/housing-calculator/listings.js'
import housing from '../../api/housing.js'

const listing={formattedAddress:'Example St',city:'Oakland',state:'CA',price:900000,
  status:'Active',propertyType:'Multi-Family',listingAgent:{name:'Private'},bedrooms:4}

test('the feed discards non-active homes, duplicate addresses and agent data',()=>{
  const data=normalize([listing,listing,{...listing,status:'Inactive',formattedAddress:'Sold St'}],1)
  assert.deepEqual(data.homes,[{name:'Example St',city:'Oakland',price:900000,beds:4,baths:null,listed:null,area:null}])
})
test('concurrent refreshes and service restarts share one daily request',async()=>{
  let state={}, now=1000, calls=0
  const create=()=>feed(async()=>state,async v=>{state=v},async()=>{calls++; return [listing]},()=>now)
  const get=create()
  const [a,b]=await Promise.all([get(),get()])
  assert.deepEqual(a,b)
  assert.deepEqual(await create()(),a)
  assert.equal(calls,1)
  now+=day
  assert.equal((await get()).updated,now)
  assert.equal(calls,2)
})
test('failed refresh preserves recent data, blocks reattempts and expires stale data',async()=>{
  let state={data:normalize([listing],1000)}, now=1000+day, calls=0
  const get=feed(async()=>state,async v=>{state=v},async()=>{calls++;throw Error('offline')},()=>now)
  assert.equal((await get()).updated,1000)
  await get()
  assert.equal(calls,1)
  now+=7*day
  await assert.rejects(get(),/Unavailable/)
})
test('city, bedroom minimum and price filters respect unknowns and sort without changing original data',()=>{
  const homes=[{city:'Berkeley',price:100,beds:null,listed:10},{city:'Oakland',price:200,beds:5,listed:11}]
  assert.deepEqual(matches(homes,{city:'Oakland',beds:5,cap:200}),[homes[1]])
  assert.deepEqual(matches(homes,{beds:4,cap:150}),[])
  assert.deepEqual(matches(homes,{sort:'listed'}),[homes[1],homes[0]])
  assert.equal(homes[0].price,100)
})
test('public API rejects cross-site traffic and returns only supported cities',async t=>{
  const req={method:'POST',headers:{}}
  const res={setHeader(){},status(code){this.code=code;return this},json(data){return data}}
  await housing(req,res)
  assert.equal(res.code,403)
  req.headers={origin:'https://bigdogflip.com','sec-fetch-site':'same-origin'}
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json({homes:[{city:'Oakland'},{city:'San Francisco'}]}))
  assert.deepEqual((await housing(req,res)).homes,[{city:'Oakland'}])
  await housing(req,res)
  assert.equal(request.mock.callCount(),1)
})
