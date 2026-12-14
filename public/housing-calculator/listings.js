export const cities = {
  Alameda:117, Albany:148, Berkeley:1590, Concord:4150, 'El Cerrito':5618,
  Emeryville:5819, Hayward:8439, Oakland:13654, Pinole:14852, Richmond:15629,
  'San Leandro':17447, 'Walnut Creek':20635
}

export function searchLinks(city, kind, beds, cap) {
  const slug = city.replaceAll(' ', '-')
  const filters = []
  const state = {}
  if (kind === 'multi') {
    filters.push('property-type=multifamily')
    for (const key of ['SingleFamily','Condo','Townhouse','Apartment','Manufactured','LotLand']) {
      state['is'+key] = { value:false }
    }
    state.isMultiFamily = { value:true }
  } else if (kind !== 'any') {
    filters.push('remarks='+encodeURIComponent(kind).replaceAll('%20','+'))
    state.keywords = { value:kind }
  }
  if (cap) {
    filters.push('max-price='+cap)
    state.price = { max:cap }
  }
  if (beds) {
    filters.push('min-beds='+beds)
    state.beds = { min:beds }
  }
  const redfin = 'https://www.redfin.com/city/'+cities[city]+'/CA/'+slug+
    (filters.length ? '/filter/'+filters.join(',') : '')
  const zillow = new URL('https://www.zillow.com/'+slug.toLowerCase()+'-ca/'+(kind==='multi'?'duplex/':''))
  zillow.searchParams.set('searchQueryState',JSON.stringify({
    usersSearchTerm:city+', CA', filterState:state, isListVisible:true
  }))
  return {redfin,zillow:zillow.href}
}

export function validListing(item) {
  if (!item || !Number.isInteger(item.price) || item.price<1 || item.price>100000000) return false
  if (!['name','layout','notes','url'].every(k=>typeof item[k]==='string') || !item.name.trim()) return false
  if (item.neighborhood!=null && typeof item.neighborhood!=='string') return false
  if (!item.url) return true
  try {
    const url = new URL(item.url)
    return url.protocol==='https:' && !url.username && !url.password
  } catch { return false }
}

export function matches(homes,{city,beds,cap,sort}) {
  return homes.filter(h=>(!city || h.city===city) && (!cap || h.price<=cap) &&
    (!beds || h.beds>=beds)).sort((a,b)=>{
      if(sort==='neighborhood') return Number(!a.neighborhood)-Number(!b.neighborhood) ||
        (a.neighborhood||'').replace(/^Near /,'').localeCompare((b.neighborhood||'').replace(/^Near /,'')) || a.price-b.price
      if(sort==='city') return a.city.localeCompare(b.city) || a.price-b.price
      if(sort==='listed' || sort==='area') return (b[sort]||0)-(a[sort]||0) || a.price-b.price
      return a.price-b.price
    })
}

// A manual cap can be above the model's affordable price. A zero ceiling
// means no affordable listings, even though "Any price" is allowed elsewhere.
export function listingGroups(data,city,beds,limit,testCap) {
  const candidates=data.filter(h=>(!city||h.city===city)&&(!beds||h.beds>=beds))
  const homes=candidates.filter(h=>!h.offMarket)
  return {
    homes,
    saved:candidates.filter(h=>h.saved),
    affordable:homes.filter(h=>h.price<=limit),
    tested:testCap===null?[]:homes.filter(h=>h.price<=testCap)
  }
}

export function aerial(h) {
  if (!Number.isFinite(h.lat)||!Number.isFinite(h.lng)||Math.abs(h.lat)>85||Math.abs(h.lng)>180) return ''
  const x=h.lng*20037508.34/180
  const y=Math.asinh(Math.tan(h.lat*Math.PI/180))*6378137
  const params=new URLSearchParams({bbox:[x-440,y-209,x+440,y+209].join(','),bboxSR:'3857',imageSR:'3857',format:'jpg',size:'900,428',f:'image'})
  return 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?'+params
}
