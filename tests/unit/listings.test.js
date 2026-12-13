import test from 'node:test'
import assert from 'node:assert/strict'
import {searchLinks, validListing, cities} from '../../public/housing-calculator/listings.js'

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
