import { example, estimate, ceiling } from './model.js'
import { cities, searchLinks, validListing, listingGroups, aerial } from './listings.js'

const $=id=>document.getElementById(id)
const money=n=>"$"+Math.round(n).toLocaleString("en-US")
const savedKey='common-ground.listings.v1'
const data=[]
const blank={id:-1,name:'Test a price or choose a listing below',price:example.offer,offer:example.offer}
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const direct=new Map([
  [
    "2916 Newbury St, Berkeley, CA 94703",
    {
      "redfin": "https://www.redfin.com/CA/Berkeley/2916-Newbury-St-94703/home/1651082",
      "zillow": "https://www.zillow.com/homedetails/2916-Newbury-St-Berkeley-CA-94703/24830080_zpid/",
      "rank": 0
    }
  ],
  [
    "1283 University Ave, Berkeley, CA 94702",
    {
      "redfin": "https://www.redfin.com/CA/Berkeley/1283-University-Ave-94702/home/1882164",
      "zillow": "https://www.zillow.com/homedetails/1283-University-Ave-Berkeley-CA-94702/24837691_zpid/",
      "rank": 1
    }
  ],
  [
    "1019 Channing Way, Berkeley, CA 94710",
    {
      "redfin": "https://www.redfin.com/CA/Berkeley/1019-Channing-Way-94710/home/673938",
      "zillow": "https://www.zillow.com/homedetails/1019-Channing-Way-Berkeley-CA-94710/24835720_zpid/",
      "rank": 2
    }
  ],
  [
    "2429 San Pablo Ave, Berkeley, CA 94702",
    {
      "redfin": "https://www.redfin.com/CA/Berkeley/2429-San-Pablo-Ave-94702/home/1435334",
      "zillow": "https://www.zillow.com/homedetails/2429-San-Pablo-Ave-Berkeley-CA-94702/24835576_zpid/",
      "rank": 3
    }
  ],
  [
    "2933 Stanton St, Berkeley, CA 94702",
    {
      "redfin": "https://www.redfin.com/CA/Berkeley/2933-Stanton-St-94702/home/663182",
      "zillow": "https://www.zillow.com/homedetails/2933-Stanton-St-Berkeley-CA-94702/24830618_zpid/",
      "rank": 4
    }
  ]
])
function makeHome(row,saved){
 const name=row.name
 const h={...row,name,street:name.split(',')[0],city:row.city||name.split(',')[1]?.trim()||'',
   neighborhood:saved?.neighborhood||row.neighborhood||'',layout:saved?.layout||'',url:saved?.url||'',
   offer:row.price,saved:!!saved,note:saved?.notes||'',...direct.get(name)}
 h.areaName=h.neighborhood||'Neighborhood unavailable'
 h.image=aerial(h)
 return h
}
function restore(){
 try {return JSON.parse(localStorage.getItem(savedKey)||'[]').filter(validListing)}
 catch { $('storage').textContent='Could not load saved homes in this browser.';return [] }
}
function persist(){
 try{
  const saved=data.filter(h=>h.saved).map(h=>({name:h.name,price:h.price,layout:h.layout,neighborhood:h.neighborhood,url:h.url,notes:h.note}))
  localStorage.setItem(savedKey,JSON.stringify(saved))
 }catch{$('storage').textContent='Changes could not be saved to this browser.'}
}
const cover=h=>h.image||'/housing-calculator/duplex.svg'
const info=h=>h.offMarket?escape(h.layout||'Saved separately'):[h.beds?h.beds+' bd':'Beds unknown',h.baths?h.baths+' ba':'',h.area?h.area.toLocaleString('en-US')+' ft²':''].filter(Boolean).join(' · ')
const dt=v=>v?new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Unknown'
let x={...example}, current=blank, filter='fits', tab='Overview', list=[]
const max=()=>ceiling(x)

const sortOptions=[
 ['id','Featured',1],['price','Asking price',1],['listed','Listing date',-1],
 ['perFoot','Price per ft²',1],['area','Living area',-1],['lot','Lot size',-1],
 ['beds','Bedrooms',-1],['baths','Bathrooms',-1],['year','Year built',-1],
 ['city','City',1],['neighborhood','Neighborhood',1],
 ['total','Monthly total',1],['a','Couple A / month',1],['b','Couple B / month',1],
 ['gapA','A’s monthly room',-1],['gapB','B’s monthly room',-1],
 ['required','Minimum cash needed',1],['loan','Loan amount',1]]
let direction=1
for(const [key,label] of sortOptions)$('sort').add(new Option(label,key))
const collator=new Intl.Collator('en-US',{numeric:true,sensitivity:'base'})
function valueFor(h,key,m){
 if(key==='perFoot')return h.area>0?h.price/h.area:null
 if(key==='required')return h.price*(x.minimum+x.closing)/100+x.reserve+x.work
 if(key==='neighborhood')return h.neighborhood?.replace(/^Near /,'')
 if(['year','area','lot','beds','baths'].includes(key)&&!(h[key]>0))return null
 if(key==='budget')return Number(m.fits)
 return h[key]??m[key]
}
function orderHomes(homes,key,dir,offers=false){
 const values=new Map(homes.map(h=>[h,valueFor(h,key,estimate(x,offers?h.offer:h.price))]))
 homes.sort((a,b)=>{
  const av=values.get(a),bv=values.get(b)
  if((av==null)!==(bv==null))return av==null?1:-1
  const cmp=av==null?0:typeof av==='string'?collator.compare(av,bv):av-bv
  return dir*cmp||a.price-b.price||a.id-b.id
 })
}
function sortLabel(h,m){
 const key=$('sort').value,v=valueFor(h,key,m)
 if(['price','id','neighborhood','city','beds','baths','area'].includes(key))return ''
 const label=sortOptions.find(a=>a[0]===key)[1]
 const text=v==null?label+' unavailable':key==='listed'?'Listed '+dt(v):key==='perFoot'?money(v)+' / ft²':
  key==='lot'?v.toLocaleString('en-US')+' ft² lot':key==='year'?'Built '+v:
  key.startsWith('gap')?'Couple '+key.slice(-1)+' · '+money(Math.abs(v))+(v<0?' over':' left')+'/mo':
  label+' · '+money(v)
 return '<span class="metric">'+text+'</span>'
}
function applyOrder(){
 const key=$('sort').value
 const word=['city','neighborhood'].includes(key)?(direction===1?'A–Z':'Z–A'):
  ['year','listed'].includes(key)?(direction===1?'Oldest':'Newest'):(direction===1?'Lowest':'Highest')
 $('direction').hidden=key==='id'
 $('direction').textContent=word+(direction===1?' ↑':' ↓')
 $('direction').setAttribute('aria-label',word+' first. Reverse sort order')
 cards()
 $('cards').scrollTop=0
 if(list.length&&!$('detail').hidden)show(list[0],true)
}
$('sort').onchange=()=>{direction=sortOptions.find(a=>a[0]===$('sort').value)[2];applyOrder()}
$('direction').onclick=()=>{direction*=-1;applyOrder()}

let testCap=null
function manualPrice(value){
 followMax=false
 testCap=value
 filter='tested'
}
function browseText(limit){
 const testing=filter==='tested'
 return 'Browse '+countBudget(testing?testCap:limit)+(testing?' up to '+money(testCap):' in budget')+' ↓'
}
function countBudget(limit){
 return listingGroups(data,$('city').value,+$('bed').value,limit,null).affordable.length
}
function cards(){
 external()
 const limit=max()
 const {homes,affordable,saved,tested}=listingGroups(data,$('city').value,+$('bed').value,limit,testCap)
 $('tested').hidden=testCap===null
 $('tested').textContent='Test price '+tested.length
 $('budget').innerHTML=(filter==='fits'?'Showing homes up to ':'Model maximum ' )+'<b>'+money(limit)+'</b> · A '+money(x.budgetA)+' / B '+money(x.budgetB)+' per month'
 list=filter==='tested'?tested:filter==='fits'?affordable:filter==='stars'?saved:homes
 if(filter==='tested') $('budget').innerHTML='Asking up to <b>'+money(testCap)+'</b> · Model maximum '+money(limit)
 orderHomes(list,$('sort').value,direction)
 for(const id of ['all','fits','tested','stars']){
   $(id).classList.toggle('on',id===filter)
   $(id).setAttribute('aria-pressed',String(id===filter))
 }
 $('all').textContent='All '+homes.length
 $('fits').textContent='In budget '+affordable.length
 $('stars').textContent='Saved '+saved.length
 $('jump').textContent='Listings · '+list.length+' ↓'
 root.getElementById('browse').textContent=browseText(limit)
 root.getElementById('filterStatus').textContent=filter==='tested'
   ? 'Asking up to '+money(testCap)+' · '+tested.length+' matches'+(testCap>limit?' · '+(tested.length-affordable.length)+' above budget':'')
   :filter==='fits'
   ? 'Listing cap · '+money(limit)+' · '+affordable.length+' matches'
   : 'Viewing '+(filter==='all'?'all':'saved')+' homes · Use max to filter by budget'
 $('cards').innerHTML=list.map(h=>{
  const m=estimate(x,h.price)
  return `<div class="card ${current===h&&!$('detail').hidden?'selected':''}"><div class="thumb ${h.image?'':'missing'}"><img alt="" loading="lazy" src="${cover(h)}"></div>
  <button class="pick" data-id="${h.id}"><b>${escape(h.street)}</b><span class="sub">${escape(h.areaName)} · ${escape(h.city)}<br>${info(h)}</span><span class="cost">${money(h.price)}</span><span class="month ${m.fits?'':'bad'}">${m.a===m.b?money(m.a)+"/mo each":"A "+money(m.a)+" · B "+money(m.b)+"/mo"} · ${m.fits?'Fits':'Over'}</span>${sortLabel(h,m)}</button>
  <button class="heart ${h.saved?'saved':''}" aria-label="${h.saved?'Unsave':'Save'} ${escape(h.name)}" data-save="${h.id}">${h.saved?'♥':'♡'}</button></div>`
 }).join('')||'<p id="empty">'+(filter==='stars'?'Tap a heart to keep a home here.':'No homes match. Try a higher price or broader filters.')+'</p>'
}
let followMax=false
function show(h,keep=false){
 autoClosed=null
 if(current!==h)followMax=false
 current=h
 if(!keep)tab='Overview'
 $('detail').hidden=false;$('main').classList.remove('closed')
 $('detail').classList.remove('animate'); void $('detail').offsetWidth;$('detail').classList.add('animate')
 $('detail').scrollTop=0
 cards();picture();summary();view();syncPlan()
}
function closeDetail(){$('detail').hidden=true;$('main').classList.add('closed');cards()}
function picture(){
 const h=current
 $('image').parentElement.classList.toggle('missing',!h.image)
 $('image').src=cover(h)
 $('image').parentElement.querySelector('.tag').textContent=h.approximate?'Aerial · estimated street location':'Aerial · approximate location'
 $('counter').hidden=!h.image
 $('original').hidden=!h.url
 if(h.url)$('original').href=h.url
 $('counter').href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+h.lat+','+h.lng
}
function summary(){
 const h=current,m=estimate(x,h.offer),diff=Math.min(m.gapA,m.gapB)
 $('where').textContent=h.areaName+' · '+h.city
 $('name').textContent=h.street
 $('features').textContent=h.offMarket?(h.layout||'Saved separately'):info(h)+' · '+(h.name.match(/\d{5}$/)?.[0]||'')
 $('ask').textContent=money(h.price)
 $('stats').innerHTML=['A','B'].map(k=>`<div><span><i class="dot ${k==='B'?'b':''}"></i>Couple ${k}</span><b>${money(k==="A"?m.a:m.b)}<i>/mo</i></b></div>`).join('')+
 `<div class="${m.fits?'':'bad'}"><span>${m.missing>0?'Cash short':diff>=-1e-6?'Min. left':'Max. over'}</span><b>${money(m.missing>0?m.missing:Math.abs(diff))}${m.missing>0?'':'<i>/mo</i>'}</b></div>`
 $('save').textContent=h.saved?'♥ Saved':'♡ Save home'
 $('position').textContent=(list.indexOf(h)+1)+' of '+list.length
 $('prev').disabled=$('next').disabled=list.length<2
 $('hint').textContent=h.redfin?'Open the property page in a companion window for photos and listing details.':'Search Google for this address on Redfin or Zillow in a companion window.'
 $('redfin').textContent=h.redfin?'Redfin ↗':'Find on Redfin ↗'
 $('zillow').textContent=h.zillow?'Zillow ↗':'Find on Zillow ↗'
}
function view(){
 const h=current
 $('tabs').innerHTML=['Overview','Map','Financials','Notes'].map(t=>`<button class="${tab===t?'on':''}">${t}</button>`).join('')
 const v=$('view')
 if(tab==='Overview')v.innerHTML=`<p>${h.offMarket?'Saved separately · status unverified':'Listed '+dt(h.listed)} · ${h.mls?'MLS #'+escape(h.mls):escape(h.layout|| (h.offMarket?'Saved home':'RentCast'))}<br>Multifamily property. Verify unit count, individual layouts and occupancy with the listing agent.</p><div class="units"><div>Built <b>${h.year||'unknown'}</b> · ${h.lot?h.lot.toLocaleString('en-US')+' ft² lot':'Lot size unknown'}</div><div>${h.area?money(h.price/h.area)+' / ft²':'Area unknown'} · ${h.price<=max()?'Within budget':'Over budget'}</div></div>`
 if(tab==='Notes'){
  v.innerHTML='<textarea aria-label="House notes" placeholder="What would you ask at the open house?"></textarea><p>Save the home to keep your notes in this browser.</p>'
  v.firstChild.value=h.note;v.firstChild.oninput=e=>{h.note=e.target.value;if(h.saved)persist()}
 }
 if(tab==='Map'&&!h.image){
  v.innerHTML='<p>Coordinates unavailable. <a target="_blank" rel="noreferrer">Find address in Maps ↗</a></p>'
  v.querySelector('a').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(h.name)
 }else if(tab==='Map'){
  const bbox=[h.lng-.009,h.lat-.005,h.lng+.009,h.lat+.005].join(',')
  v.innerHTML=`<iframe title="Street map of selected listing" src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${h.lat},${h.lng}"></iframe><p><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.name)}" target="_blank" rel="noreferrer">Open ${escape(h.name)} in Maps ↗</a></p>`
 }
 if(tab==='Financials'){
  v.innerHTML=`<button class="primary" id="full">Edit financial model ↑</button><div class="row">Your offer <b id="amount"></b><button id="restore">Reset to asking</button></div><input id="range" aria-label="Test an offer" type="range" min="${Math.max(1,h.price-500000)}" max="${h.price+500000}" step="1" value="${h.offer}"><div id="costs"></div><p>${x.rate}% fixed for ${x.years} years · ${x.tax}% annual tax · ${x.minimum}% minimum down. Includes ${x.closing}% closing costs, ${money(x.work)} repairs and ${money(x.reserve)} reserves.</p>`
  $('full').onclick=openPlan
  $('range').min=Math.min(1*h.offer,Math.max(1,h.price-500000))
  $('range').max=Math.max(h.offer,h.price+500000)
  $('range').value=h.offer
  $('range').oninput=e=>{followMax=false;h.offer=+e.target.value;costs();syncPlan()}
  $('restore').onclick=()=>{followMax=false;h.offer=h.price;$('range').value=h.price;costs();syncPlan()}
  costs()
 }
 if(h.offer!==h.price&&tab!=='Financials')v.insertAdjacentHTML('afterbegin','<p class="bad">Payments shown at your test offer of '+money(h.offer)+'.</p>')
}
function costs(){
 const m=estimate(x,current.offer)
 $('amount').textContent=money(current.offer)
 $('costs').innerHTML=[['Down payment',m.down],['Mortgage principal',m.loan],['Monthly principal & interest',m.costs[0]],['Monthly taxes',m.costs[1]],['Insurance',x.insurance],['Maintenance',x.upkeep],['Other costs',x.other],['Cushion',x.cushion],['Monthly total',m.total]].map(([k,n])=>'<div class="row">'+k+'<b>'+money(n)+'</b></div>').join('')
 summary()
}
function toggle(h){
 h.saved=!h.saved;persist();cards()
 if(!list.includes(current)){if(list.length)show(list[0]);else closeDetail()}
 else summary()
 syncPlan()
}
$('cards').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.save!=null)toggle(data[b.dataset.save])
 else {show(data[b.dataset.id]);if(innerWidth<=800)$('detail').scrollIntoView({block:'start'})}
}
$('view').onclick=e=>{if(e.target.dataset.id!=null)show(data[e.target.dataset.id],true)}
$('tabs').onclick=e=>{if(e.target.tagName==='BUTTON'){tab=e.target.textContent;view()}}
$('save').onclick=()=>toggle(current)

for(const id of ['all','fits','tested','stars'])$(id).onclick=()=>{
 autoClosed=null;filter=id;cards()
 if(!list.length)closeDetail()
 else if(!$('detail').hidden)show(list.includes(current)?current:list[0])
}
$('close').onclick=closeDetail
$('city').onchange=$('bed').onchange=()=>$(filter).click()
function step(d){show(list[(list.indexOf(current)+d+list.length)%list.length],true);if(innerWidth>800)document.querySelector('.selected')?.scrollIntoView({block:'nearest'});else $('detail').scrollIntoView({block:'start'})}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
document.onkeydown=e=>{
 if(root.activeElement||$('detail').hidden||['TEXTAREA','SELECT','INPUT'].includes(e.target.tagName))return
 if(e.key==='Escape')closeDetail()
 if(e.key==='ArrowRight')step(1)
 if(e.key==='ArrowLeft')step(-1)
}

const planner=$('planner')
const root=planner.attachShadow({mode:'open'})
root.append($('calculator').content.cloneNode(true))
let autoClosed=null
let syncing=false
function syncPlan(){
 syncing=true
 try {loadPlan()} finally {syncing=false}
}
function applyModel(values){
 x={...values}
 current.offer=values.offer
 if(syncing)return
 cards()
 if(!$('detail').hidden){
   if(!list.includes(current)){ autoClosed=current;closeDetail() }
   else {summary();if(tab==='Overview'||tab==='Financials')view()}
 }else if(autoClosed===current && list.includes(current)){
   autoClosed=null
   $('detail').hidden=false
   $('main').classList.remove('closed')
   cards();picture();summary();view()
 }
}
function showModel(visible){
 planner.hidden=!visible
 $('edit').textContent=visible?'Hide model ↑':'Show model ↓'
 $('edit').setAttribute('aria-expanded',String(visible))
}
function jumpListings(){
 $('main').scrollIntoView({block:'start'})
}
function openPlan(){
 showModel(true)
 root.getElementById('testPrice').scrollIntoView({block:'start'})
}
$('edit').onclick=()=>{
 showModel(planner.hidden)
 if(planner.hidden)jumpListings()
 else window.scrollTo(0,0)
}
$('jump').onclick=jumpListings
$('modelHome').onclick=openPlan
function browseBudget(){
 $(filter==='tested'?'tested':'fits').click()
 if(innerWidth<=800)closeDetail()
 jumpListings()
}
function selectSaved(home){
 if(home.offMarket){filter='stars';$('city').value='';$('bed').value='0'}else if(!list.includes(home)){
  filter='all';$('city').value='';$('bed').value='0'
 }
 show(home)
}
const loadPlan=(()=>{
const $ = id => root.getElementById(id)
const number = v => Math.round(v).toLocaleString('en-US')
const money = v => '$' + number(v)
const pct = v => +(100*v).toFixed(2) + '%'
const row = (label,value) => '<div class="row"><span>'+label+'</span><b>'+value+'</b></div>'
const colors = ['#225e52','#8db99c','#e8ae6a','#da8161','#9c94b7','#acbdc6']
const labels = ['Principal & interest','Property tax','Home insurance','Maintenance reserve','Other expenses','Monthly cushion']
let x, max
const fields = (items) => items.map(([key,label,unit='$',cap=10000000]) =>
  `<label>${label}<span class="field">${unit==='$'?'$':''}<input id="${key}" data-cap="${cap}" inputmode="${unit==='%'?'decimal':'numeric'}" aria-label="${label} ${unit}">${unit==='$'?'':unit}</span></label>`).join('')

$('couples').innerHTML = ['A','B'].map(k=>`<h3><i class="${k}"></i>Couple ${k}</h3>
<div class="fields">${fields([['cash'+k,'Available cash'],['budget'+k,'Monthly budget','$',100000]])}</div>`).join('')
for(const k of ['A','B']) for(const key of ['cash','budget']){
  const el = $(key+k)
  el.setAttribute('aria-label','Couple '+k+' '+el.getAttribute('aria-label'))
}
$('allocation').innerHTML = `<div class="row">Monthly split<select id="split" aria-label="Monthly split">
<option value="budget">By budget</option><option value="equal">Equal</option><option value="custom">Custom</option></select></div>
<div id="custom">${fields([['share','Couple A’s share','%',100]])}</div><p id="shares"></p>`
$('settings').innerHTML = [
  ['Mortgage terms',[['rate','Interest rate','%',99],['years','Loan term','yr',50],['minimum','Minimum down','%',100]]],
  ['Upfront costs',[['closing','Closing costs','%',100],['work','Initial repairs'],['reserve','Opening reserve']]],
  ['Monthly expenses',[['tax','Annual tax rate','%',99],['insurance','Home insurance'],['upkeep','Maintenance'],['other','Other expenses'],['cushion','Monthly cushion']]]
].map(([name,items],i)=>`<details><summary>${name}<em id="hint${i}"></em></summary><div class="fields">${fields(items)}</div></details>`).join('')
$('stressInputs').innerHTML = fields([['highRate','Alternate interest rate','%',99],['highTax','Alternate tax rate','%',99]])
$('offer').dataset.cap = 100000000
const inputs = [...root.querySelectorAll('[data-cap]')]
function format(el){
  const v = x[el.id]
  el.value = el.inputMode === 'decimal' ? v : number(v)
}
let printState
window.onbeforeprint = ()=>{
  printState = [...root.querySelectorAll('details:not([open])')]
  printState.forEach(el=>el.open=true)
}
window.onafterprint = ()=>printState?.forEach(el=>el.open=false)


function reset(){
  followMax=false;testCap=null;filter='fits'
  $('loaded').hidden = true
  x = {...example,offer:current.price}
  inputs.forEach(format)
  $('split').value = x.split
  render()
}
for(const el of inputs){
  el.onfocus = ()=>{ el.value = x[el.id]; el.select() }
  el.oninput = ()=>{
    const raw = el.value.replace(/[$,\s]/g,'')
    const valid = (el.inputMode === 'decimal' ? /^\d*\.?\d{0,4}$/ : /^\d*$/).test(raw)
      && raw !== '' && Number(raw) <= +el.dataset.cap && Number(raw) >= (['years','offer'].includes(el.id)?1:0)
    el.setCustomValidity(valid?'':'Enter '+(['years','offer'].includes(el.id)?1:0)+' to '+number(el.dataset.cap)+(el.inputMode==='decimal'?' (up to 4 decimals).':' in whole numbers.'))
    if(!valid){ el.reportValidity(); return }
    if (el.id==='offer') {manualPrice(Number(raw));$('loaded').hidden=true}
    x[el.id] = Number(raw)
    render()
  }
  el.onblur = ()=>{el.setCustomValidity('');format(el)}
}
$('split').onchange = e=>{ x.split=e.target.value;render() }
function price(v){ manualPrice(v); $('loaded').hidden=true; x.offer=v;format($('offer'));render() }
$('slider').oninput = e=>price(+e.target.value)
$('useMax').onclick = ()=>{
  filter='fits'
  testCap=null
  followMax=true
  render()
}
$('print').onclick = ()=>window.print()
$('reset').onclick = ()=>{if(confirm('Reset shared finances to the defaults and this offer to asking price?'))reset()}

function render(){
  max = ceiling(x)
  if(followMax && max>0){
    x.offer=max
    format($('offer'))
  }
  updatePlan(x,max)
  const next = estimate(x,max+1)
  const m = estimate(x,x.offer)
  const limit = next.missing > 1e-6 ? 'Upfront cash' :
    x.split==='budget' ? 'Your combined monthly budget' : 'Couple '+(next.gapA<next.gapB?'A':'B')+'’s monthly budget'
  $('max').textContent = money(max)
  $('limit').textContent = max ? limit+' sets your maximum price.' : limit+' can’t cover the current assumptions.'
  $('stats').innerHTML = [['Combined cash',money(m.cash)],['Monthly budget',money(m.budget)],['Interest rate',x.rate+'%'],['Minimum down',x.minimum+'%']].map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join('')
  $('custom').hidden = x.split!=='custom'
  $('shares').textContent = 'Couple A · '+pct(m.share)+'     /     Couple B · '+pct(1-m.share)
  $('hint0').textContent = x.rate+'% · '+x.years+' yr'
  $('hint1').textContent = money(m.fees+x.work+x.reserve)
  $('hint2').textContent = money(m.total-m.costs[0])
  const slider = $('slider')
  if(root.activeElement!==slider || x.offer>+slider.max)
    slider.max = Math.min(100000000,Math.ceil(Math.max(500000,1.35*max,x.offer)/100000)*100000)
  slider.value = x.offer
  slider.style.setProperty('--fill',100*x.offer/slider.max+'%')
  $('useMax').disabled = !max
  $('status').className = m.fits && x.offer ? 'good':'bad'
  $('status').textContent = !x.offer ? 'Enter a purchase price.' : m.fits ?
    (max===x.offer?'✓ At your limit':'✓ '+money(max-x.offer)+' below your limit') :
    [m.missing>1e-6?money(Math.ceil(m.missing))+' more cash needed':'',...['A','B'].map(k=>m['gap'+k]<-1e-6?'Couple '+k+' over by '+money(Math.ceil(-m['gap'+k]))+'/mo':'')].filter(Boolean).join(' · ')
  const cashShare = m.cash ? x.cashA/m.cash : .5
  $('summary').innerHTML = x.offer ? `
    <div class="pair">${['A','B'].map((k,i)=>`<div><i class="${k}"></i>Couple ${k}<strong>${money(i?m.b:m.a)}<sub>/mo</sub></strong><span>${money(Math.abs(m['gap'+k]))} ${m['gap'+k]<-1e-6?'over':'left'}</span></div>`).join('')}</div>
    <h3 class="row">Monthly total <b>${money(m.total)}</b></h3>
    <div class="bar">${m.costs.map((v,i)=>`<div style="background:${colors[i]};flex:${v}"></div>`).join('')}</div>
    ${m.costs.map((v,i)=>row('<i style="background:'+colors[i]+'"></i>'+labels[i],money(v))).join('')}
    <hr>${row('Down payment · '+pct(m.down/x.offer),money(m.down))}${row('Loan amount',money(m.loan))}
    <details><summary>Cash & first year</summary>
    ${row('Closing costs',money(m.fees))}${row('Repairs + reserve',money(x.work+x.reserve))}${row('Total upfront incl. down',money(m.used))}${row('Unused cash',money(Math.max(0,m.cash-m.used)))}
    ${['A','B'].map((k,i)=>{const upfront=m.used*(i?1-cashShare:cashShare);return row('Couple '+k+' upfront',money(upfront))+row('Couple '+k+' first year',money(upfront+12*(i?m.b:m.a)))}).join('')}
    </details>${m.missing>1e-6?'<p>Projected with available down payment. Cash shortfall must be resolved before purchase.</p>':''}` : ''
  $('cases').innerHTML = '<table><thead><tr><th>Interest / tax</th><th>Max price</th><th>A / mo</th><th>B / mo</th></tr></thead><tbody>'+
    [[x.rate,x.tax],[x.highRate,x.tax],[x.rate,x.highTax],[x.highRate,x.highTax]].map(([rate,tax])=>{
      const scenario={...x,rate,tax}, s=estimate(scenario,x.offer)
      return `<tr><td>${rate}% / ${tax}%</td><td>${money(ceiling(scenario))}</td><td>${x.offer?money(s.a):'—'}</td><td>${x.offer?money(s.b):'—'}</td></tr>`
    }).join('')+'</tbody></table>'
}

let comparisonKey='id',comparisonDir=1
const comparisonColumns=[['street','Home'],['price','Asking'],['offer','Offer'],['a','A / mo'],['b','B / mo'],['budget','Budget']]
function updatePlan(values,limit){
 applyModel(values)
 $('bookmark').hidden=$('asking').hidden=current===blank
 $('listingName').textContent=current===blank?current.name:current.name+' · Asking '+money(current.price)
 $('bookmark').textContent=current.saved?'♥ Saved':'♡ Save to compare'
 $('browse').textContent=browseText(limit)
 const homes=data.filter(h=>h.saved)
 orderHomes(homes,comparisonKey,comparisonDir,true)
 const headings=comparisonColumns.map(([key,label])=>{
   const active=key===comparisonKey
   return `<th aria-sort="${active?(comparisonDir===1?'ascending':'descending'):'none'}"><button style="white-space:nowrap;font-size:12px" data-col="${key}">${label} ${active?(comparisonDir===1?'↑':'↓'):'↕'}</button></th>`
 }).join('')
 $('compare').innerHTML=homes.length?'<table><thead><tr>'+headings+'</tr></thead><tbody>'+homes.map(h=>{
   const m=estimate(values,h.offer)
   return `<tr><td><button data-home="${h.id}">${escape(h.street)}, ${escape(h.city)}</button></td><td>${money(h.price)}</td><td>${money(h.offer)}</td><td>${money(m.a)}</td><td>${money(m.b)}</td><td class="${m.fits?'good':'bad'}">${m.fits?'Fits':'Over'}</td></tr>`
 }).join('')+'</tbody></table>':'<p>Save a listing to compare it here.</p>'
}
$('asking').onclick=()=>price(current.price)
$('bookmark').onclick=()=>{current.saved=!current.saved;persist();render()}
$('compare').onclick=e=>{
 const header=e.target.closest('[data-col]')
 if(header){
   const key=header.dataset.col
   comparisonDir=key===comparisonKey?-comparisonDir:key==='budget'?-1:1
   comparisonKey=key
   updatePlan(x,max)
   $('compare').querySelector('[data-col="'+key+'"]').focus({preventScroll:true})
   return
 }
 const b=e.target.closest('[data-home]')
 if(!b)return
 selectSaved(data[+b.dataset.home])
 $('testPrice').scrollIntoView({block:'center'})
}
$('browse').onclick=browseBudget
return ()=>{
 x={...getSettings(),offer:current.offer}
 inputs.forEach(format)
 $('split').value=x.split
 render()
}
})()
function getSettings(){return x}
for(const site of ['redfin','zillow'])$(site).onclick=()=>{
 const url=current[site]||'https://www.google.com/search?q='+encodeURIComponent('site:www.'+site+'.com '+current.name)
 const w=Math.min(830,Math.round(screen.availWidth*.47))
 const popup=window.open('about:blank','_blank','popup,width='+w+',height='+Math.round(screen.availHeight*.86)+',left='+(screen.availWidth-w)+',top=40')
 if(popup){
   popup.opener=null;popup.location.replace(url)
   $('hint').textContent='Opened '+site+' for '+current.street+'. Your place here is saved.'
 }else $('hint').innerHTML='<a target="_blank" rel="noreferrer" href="'+url+'">Window blocked. Open city search in a new tab ↗</a>'
}
function external(){
 const city=$('city').value||$('outsideCity').value
 $('outsideCity').hidden=!!$('city').value
 const limit=filter==='tested'?testCap:filter==='fits'?max():0
 const links=searchLinks(city,$('kind').value,+$('bed').value,limit)
 for(const id of ['redfin','zillow']){
   const link=$('external-'+id)
   if(filter==='fits'&&!limit)link.removeAttribute('href')
   else link.href=links[id]
 }
}
for(const c of Object.keys(cities)){
 $('city').add(new Option(c,c))
 $('outsideCity').add(new Option(c,c))
}
$('outsideCity').value='Berkeley'
$('outsideCity').onchange=$('kind').onchange=external
$('cards').addEventListener('error',e=>{
 if(e.target.tagName==='IMG'&&!e.target.src.endsWith('duplex.svg')){
   e.target.parentElement.classList.add('missing')
   e.target.src='/housing-calculator/duplex.svg'
 }
},true)
$('image').onerror=()=>{ if($('image').src.endsWith('duplex.svg'))return; $('image').parentElement.classList.add('missing');$('image').removeAttribute('src') }
$('retry').onclick=()=>location.reload()
$('addForm').onsubmit=e=>{
 e.preventDefault()
 const form=e.currentTarget
 const item=Object.fromEntries(new FormData(form))
 item.price=Number(item.price)
 if(!validListing(item)){ $('manualMessage').textContent='Enter a name, a whole-dollar price and an optional HTTPS link.';return }
 let home=data.find(h=>h.name===item.name)
 if(!home){
   home=makeHome({name:item.name,price:item.price,offMarket:true,id:data.length},item)
   data.push(home)
 }else{
   home.saved=true
   home.offer=item.price
   if(home.offMarket)home.price=item.price
   if(item.neighborhood)home.areaName=home.neighborhood=item.neighborhood
   if(item.layout)home.layout=item.layout
   if(item.notes)home.note=item.notes
   if(item.url)home.url=item.url
 }
 persist()
 form.reset()
 $('manualMessage').textContent='Saved to comparisons.'
 $('city').value='';$('bed').value='0'
 filter='stars'
 show(home)
}
async function start(){
 syncPlan()
 cards()
 let live=[]
 try{
   const response=await fetch('/api/housing',{method:'POST',signal:AbortSignal.timeout(25000)})
   const snapshot=await response.json()
   if(!response.ok||!Array.isArray(snapshot.homes))throw Error('Unavailable')
   live=snapshot.homes.filter(h=>typeof h.name==='string'&&Number.isInteger(h.price)&&h.price>0)
   live.sort((a,b)=>(direct.get(a.name)?.rank??99)-(direct.get(b.name)?.rank??99)||b.listed-a.listed)
   const time=new Date(snapshot.updated)
   $('stamp').textContent='RentCast · '+dt(snapshot.updated)
   $('fresh').textContent=(Date.now()-snapshot.updated>86400000?'Older results · ':'')+time.toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})+(snapshot.truncated?' · First 500 regional listings only':'')
   $('count').textContent='Multifamily · '+live.length+' listings'
 }catch{
   $('count').textContent='East Bay · Multifamily'
   $('fresh').textContent='Live feed unavailable. The calculator and saved homes still work.'
   $('retry').hidden=false
 }
 const saved=new Map(restore().map(h=>[h.name,h]))
 for(const row of live){
   data.push(makeHome({...row,id:data.length},saved.get(row.name)))
   saved.delete(row.name)
 }
 for(const item of saved.values()){
   data.push(makeHome({name:item.name,price:item.price,id:data.length,offMarket:true},item))
 }
 $('addForm').querySelector('button').disabled=false
 cards()
 if(filter==='fits' && current===blank && !followMax && testCap===null && list.length && innerWidth>800 && !root.activeElement){
   show(list[0])
 }else syncPlan()
}
start()
