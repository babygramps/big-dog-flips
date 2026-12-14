import test from 'node:test'
import assert from 'node:assert/strict'
import { feed, normalize, day } from '../../infra/housing/feed.mjs'
import { matches } from '../../public/housing-calculator/listings.js'
import housing from '../../api/housing.js'

const listing={formattedAddress:'Example St',city:'Oakland',state:'CA',price:900000,
  latitude:37.8,longitude:-122.2,yearBuilt:1910,lotSize:4000,mlsNumber:'123',
  status:'Active',propertyType:'Multi-Family',listingAgent:{name:'Private'},bedrooms:4}

test('the feed discards non-active homes, duplicate addresses and agent data',()=>{
  const data=normalize([listing,listing,{...listing,status:'Inactive',formattedAddress:'Sold St'}],1)
  assert.deepEqual(data.homes,[{name:'Example St',city:'Oakland',price:900000,beds:4,baths:null,lat:37.8,lng:-122.2,year:1910,lot:4000,mls:'123',listed:null,area:null}])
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
  assert.deepEqual((await housing(req,res)).homes,[{city:'Oakland',neighborhood:null}])
  await housing(req,res)
  assert.equal(request.mock.callCount(),1)
})

import { neighborhood } from '../../src/lib/eastbay/neighborhood.js'

test('neighborhoods use the city, street number, side and suffix',()=>{
  const locate=(name,city='Oakland')=>neighborhood({name,city})
  assert.equal(locate('5801 College Avenue, Oakland, CA 94618'),'Rockridge')
  assert.equal(locate('3801-3803 Martin Luther King Jr. Way'),'Longfellow')
  assert.equal(locate('2403 Cedar St','Berkeley'),'Upper North Berkeley')
  assert.equal(locate('2404 Cedar St','Berkeley'),'Northside')
  assert.equal(locate('5801 College Ave','Richmond'),null)
  assert.equal(locate('Unknown'),null)
  assert.equal(locate('123 Unknown Lane'),null)
})

test('neighborhood sort groups nearby labels with names and puts unknowns last',()=>{
  const homes=[{neighborhood:null},{neighborhood:'Rockridge'},{neighborhood:'Near West End'}]
  assert.deepEqual(matches(homes,{sort:'neighborhood'}),[homes[1],homes[2],homes[0]])
})

import { locate } from '../../src/lib/eastbay/location.js'

test('street lookup covers missing coordinates without replacing supplied points',()=>{
  const home={name:'2916 Newbury St, Berkeley, CA 94703'}
  const point=locate(home)
  assert.equal(point.approximate,true)
  assert.ok(Math.abs(point.lat-37.855803)<.0015)
  assert.ok(Math.abs(point.lng+122.267765)<.0015)
  const exact={...home,lat:37.855803,lng:-122.267765}
  assert.deepEqual(locate(exact),exact)
  assert.equal(locate({name:'Unmapped, CA 94703'}).lat,undefined)
  assert.equal(locate({name:'2916 Newbury St'}).lat,undefined)
})


test('map aliases retain the original listing address',()=>{
  for(const name of ['1002-1004 36th St, Oakland, CA 94607','1448 E 23rd Ave, Oakland, CA 94606']){
    const mapped=locate({name})
    assert.equal(mapped.name,name)
    assert.equal(mapped.approximate,true)
    assert.ok(Number.isFinite(mapped.lat)&&Number.isFinite(mapped.lng))
  }
})
