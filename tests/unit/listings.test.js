import test from 'node:test'
import assert from 'node:assert/strict'
import {searchLinks, validListing, cities, listingGroups, aerial} from '../../public/housing-calculator/listings.js'

const filters=url=>JSON.parse(new URL(url).searchParams.get('searchQueryState')).filterState

test('multifamily searches carry the cap and total bedrooms to both sites',()=>{
  const {redfin,zillow}=searchLinks('El Cerrito','multi',5,1456789)
  assert.equal(redfin,'https://www.redfin.com/city/5618/CA/El-Cerrito/filter/property-type=multifamily,max-price=1456789,min-beds=5')
  assert.equal(new URL(zillow).pathname,'/el-cerrito-ca/duplex/')
  const state=filters(zillow)
  assert.equal(state.price.max,1456789)
  assert.equal(state.beds.min,5)
  assert.equal(state.isMultiFamily.value,true)
  assert.equal(state.isSingleFamily.value,false)
})
test('keyword searches include detached listings and omit unrestricted fields',()=>{
  const {redfin,zillow}=searchLinks('Oakland','two homes',0,0)
  assert.equal(redfin,'https://www.redfin.com/city/13654/CA/Oakland/filter/remarks=two+homes')
  assert.deepEqual(filters(zillow),{keywords:{value:'two homes'}})
  for(const city of Object.keys(cities)){
    const links=searchLinks(city,'any',0,0)
    assert.ok(!links.redfin.includes('/filter/'))
    assert.deepEqual(filters(links.zillow),{})
  }
})
test('shortlist allows optional links and rejects invalid prices and unsafe URLs',()=>{
  const home={name:'Berkeley',price:1300000,layout:'',url:'',notes:''}
  assert.ok(validListing(home))
  assert.ok(validListing({...home,url:'https://www.redfin.com/CA/'}))
  for(const url of ['javascript:alert(1)','data:text/html,foo','https://user@example.com','invalid']){
    assert.ok(!validListing({...home,url}))
  }
  for(const price of [0,-1,Infinity,1.5,'500000',100000001]) assert.ok(!validListing({...home,price}))
})

test('test price replaces the budget cap without dropping city and bedroom constraints',()=>{
  const a={city:'Oakland',beds:4,price:850000}
  const b={...a,price:1250000}
  const other={...a,city:'Berkeley'}
  const small={...a,beds:2}
  const homes=[a,b,small,other]
  const result=listingGroups(homes,'Oakland',4,1000000,1250000)
  assert.deepEqual(result.affordable,[a])
  assert.deepEqual(result.tested,[a,b])
  assert.deepEqual(listingGroups(homes,'Oakland',4,1400000,800000).tested,[])
  assert.deepEqual(listingGroups(homes,'Oakland',4,0,null).affordable,[])
})

test('saved homes outside the feed are kept separate from active matches',()=>{
  const past={city:'Oakland',price:750000,saved:true,offMarket:true}
  const groups=listingGroups([past],'',0,800000,900000)
  assert.deepEqual(groups,{homes:[],saved:[past],affordable:[],tested:[]})
})

test('aerial imagery requires valid coordinates and uses the public USGS endpoint',()=>{
  assert.equal(aerial({lat:null,lng:-122}), '')
  assert.equal(aerial({lat:38,lng:181}), '')
  const url=new URL(aerial({lat:37.85,lng:-122.25}))
  assert.equal(url.hostname,'basemap.nationalmap.gov')
  assert.equal(url.searchParams.get('bbox').split(',').length,4)
})
