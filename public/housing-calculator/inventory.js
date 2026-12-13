import { matches } from './listings.js'
import { estimate } from './model.js'

const $=id=>document.getElementById(id)
const pageSize=12
const date=stamp=>new Date(stamp).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})

export function inventory(append,money,test,save,isSaved,backfill){
  let data, page=0, options, settings, limit
  function draw(){
    if(!data) return
    const hits=options ? matches(data.homes,options) : []
    const pages=Math.ceil(hits.length/pageSize)
    page=Math.max(0,Math.min(page,pages-1))
    $('count').textContent=hits.length+' matching '+(hits.length===1?'property':'properties')
    const stale=Date.now()-data.updated>86400000
    $('fresh').textContent=(stale?'Older results · ':'')+'RentCast · '+new Date(data.updated).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})+
      (data.truncated?' · First 500 regional results only':'')+' · Your maximum offer '+money(limit)
    $('fresh').className=stale?'bad':''
    $('pages').hidden=pages<=1
    $('prev').disabled=!page
    $('next').disabled=page>=pages-1
    $('page').textContent=(page+1)+' of '+pages
    const container=$('results')
    container.replaceChildren()
    if(!hits.length) append(container,'p',options?'No matches in this snapshot. Try a larger area, a higher price or fewer bedrooms.':'Choose a valid maximum price.').className='empty'
    for(const h of hits.slice(page*pageSize,(page+1)*pageSize)){
      const m=estimate(settings,h.price)
      const card=append(container,'article','')
      const heading=append(card,'div','')
      const delta=Math.abs(limit-h.price)
      append(heading,'b',money(h.price))
      append(heading,'span',delta?money(delta)+(m.fits?' under':' over'):'At limit').className=m.fits?'good':'bad'
      append(card,'h4',h.name)
      append(card,'p',h.neighborhood || 'Neighborhood unavailable').className=h.neighborhood?'neighborhood':'unknown'
      const layout=[h.beds>0?h.beds+' beds':'Beds unknown',h.baths>0?h.baths+' baths':'',h.area?h.area.toLocaleString('en-US')+' ft²':''].filter(Boolean).join(' · ')
      append(card,'p',layout)
      append(card,'p',h.listed?'Listed '+date(h.listed):'Listing date unknown')
      append(card,'div','A '+money(m.a)+'  /  B '+money(m.b)+' per month').className='dues'
      append(card,'p',m.missing>1e-6?money(Math.ceil(m.missing))+' additional cash needed':money(m.used)+' upfront incl. reserves').className=m.missing>1e-6?'bad':''
      const item={name:h.name,neighborhood:h.neighborhood || '',price:h.price,layout,url:'',notes:'RentCast · unit split unverified'}
      const buttons=append(card,'div','')
      const saved=isSaved(item)
      const add=append(buttons,'button',saved?'Saved ✓':'+ Save')
      add.disabled=saved
      add.onclick=()=>{save(item);add.disabled=true;add.textContent='Saved ✓'}
      append(buttons,'button','Test price').onclick=()=>test(item)
      const link=append(card,'a','Look up address ↗')
      link.href='https://www.google.com/search?q='+encodeURIComponent('"'+h.name+'" Redfin OR Zillow')
      link.target='_blank'
      link.rel='noreferrer'
    }
  }
  function move(step){
    page+=step
    draw()
    $('live').scrollIntoView({block:'start'})
  }
  $('prev').onclick=()=>move(-1)
  $('next').onclick=()=>move(1)
  $('scan').onclick=async()=>{
    $('scan').disabled=true
    $('live').hidden=false
    $('fresh').textContent='Checking the latest East Bay listings…'
    try{
      const response=await fetch('/api/housing',{method:'POST',signal:AbortSignal.timeout(25000)})
      const result=await response.json()
      if(!response.ok || !Array.isArray(result.homes)) {
        $('fresh').textContent=result.error || 'Could not load listings.'
        return
      }
      data=result
      backfill(data.homes)
      page=0
      draw()
      $('scan').textContent='Refresh listings'
    }catch{
      $('fresh').textContent='Could not refresh listings. Try again or use the search links below.'
    }finally{ $('scan').disabled=false }
  }
  return (x,max,query)=>{
    if(JSON.stringify(query)!==JSON.stringify(options)) page=0
    settings=x
    limit=max
    options=query
    draw()
  }
}
