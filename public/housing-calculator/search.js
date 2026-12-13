import { inventory } from './inventory.js'
import { cities, searchLinks, validListing } from './listings.js'
import { estimate } from './model.js'

const $ = id => document.getElementById(id)
const storageKey = 'common-ground.listings.v1'
function append(parent,tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}

export function setupSearch(price,money){
  let settings, maximum, editing=null, homes=[]
  const form=$('listing')
  const fields={ neighborhood:$('neighborhood'), name:$('homeName'), price:$('asking'), layout:$('layout'), url:$('source'), notes:$('notes') }
  $('city').add(new Option('All 12 cities',''))
  for(const city of Object.keys(cities)){
    $('city').add(new Option(city,city))
    $('externalCity').add(new Option(city,city))
  }
  $('externalCity').value='Berkeley'
  function testPrice(home){
    price(home.price)
    $('loaded').textContent=[home.name,home.neighborhood,money(home.price)].filter(Boolean).join(' · ')
    $('loaded').hidden=false
    $('testPrice').focus({preventScroll:true})
    $('testPrice').scrollIntoView({block:'start'})
  }
  const updateInventory=inventory(append,money,testPrice,item=>{
    homes.push(item)
    save(false)
  },item=>homes.some(h=>h.name===item.name),listings=>{
    const byName=new Map(listings.map(h=>[h.name,h.neighborhood]))
    let changed=false
    for(const home of homes){
      if(home.neighborhood==null && byName.get(home.name) && editing!==home){
        home.neighborhood=byName.get(home.name)
        changed=true
      }
    }
    if(changed) save(false)
  })

  function updateLinks(){
    const city=$('city').value, beds=Number($('beds').value)
    const mode=$('cap').value
    $('manualCap').hidden=mode!=='custom'
    const cap=mode==='custom' ? $('dollars').valueAsNumber : Math.floor(maximum*Number(mode))
    const invalid=mode==='custom' ? !$('dollars').validity.valid : mode!=='0' && !cap
    $('outside').hidden=!!city
    updateInventory(settings,maximum,invalid?null:{city,beds,cap,sort:$('sortHomes').value})
    if(invalid){
      $('query').textContent='Choose a positive maximum price or select No limit.'
      for(const id of ['redfin','zillow']) $(id).removeAttribute('href')
      return
    }
    const urls=searchLinks(city || $('externalCity').value,$('kind').value,beds,cap)
    for(const id of ['redfin','zillow']) $(id).href=urls[id]
    $('query').textContent=[city || 'East Bay',beds?beds+'+ bedrooms total':'Any bedroom count',cap?'Up to '+money(cap):'Any price'].join(' · ')
  }
  $('find').addEventListener('input',updateLinks)
  try {
    homes=JSON.parse(localStorage.getItem(storageKey) || '[]').filter(validListing)
  } catch {
    $('storage').textContent='Could not read saved listings. New entries may only last until reload.'
  }

  function close(){
    form.hidden=true
    editing=null
    $('addHome').hidden=false
  }
  function save(closeForm=true){
    try { localStorage.setItem(storageKey,JSON.stringify(homes)) }
    catch { $('storage').textContent='Changes could not be saved. They will be lost on reload.' }
    if(closeForm) close()
    compare()
    updateLinks()
  }
  function edit(home){
    editing=home
    for(const [key,input] of Object.entries(fields)){
      input.setCustomValidity('')
      input.value=home?.[key] ?? ''
    }
    $('saveHome').textContent=home?'Update listing':'Save listing'
    form.hidden=false
    $('addHome').hidden=true
    fields.name.focus()
  }
  $('addHome').onclick=()=>edit(null)
  $('cancel').onclick=close
  form.oninput=e=>e.target.setCustomValidity('')
  form.onsubmit=e=>{
    e.preventDefault()
    const item=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value.trim()]))
    const raw=item.price.replace(/^\$\s*/,'')
    item.price=/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw)?Number(raw.replaceAll(',','')):0
    if(!item.name) fields.name.setCustomValidity('Enter an address or nickname.')
    if(!item.price || item.price>100000000) fields.price.setCustomValidity('Enter a whole dollar amount from 1 to 100,000,000.')
    if(!form.reportValidity()) return
    if(!validListing(item)){
      fields.url.setCustomValidity('Use an https:// listing link without login details.')
      form.reportValidity()
      return
    }
    if(editing) homes[homes.indexOf(editing)]=item
    else homes.push(item)
    save()
  }

  function compare(){
    const container=$('homes')
    container.replaceChildren()
    if(!homes.length){
      append(container,'p','Add an address and asking price to see each couple’s monthly cost and how far the home is above or below your limit.').className='empty'
      return
    }
    const table=append(container,'table','')
    const headings=['Listing','Asking price','A / mo','B / mo','Budget','Actions']
    const header=table.createTHead().insertRow()
    for(const title of headings) append(header,'th',title)
    const body=table.createTBody()
    for(const home of [...homes].sort((a,b)=>a.price-b.price)){
      const m=estimate(settings,home.price)
      const tr=body.insertRow()
      const cells=headings.map(title=>{
        const td=tr.insertCell()
        td.dataset.label=title
        return td
      })
      const title=append(cells[0],home.url?'a':'b',home.name+(home.url?' ↗':''))
      if(home.url){
        title.href=home.url
        title.target='_blank'
        title.rel='noreferrer'
      }
      if(home.neighborhood) append(cells[0],'div',home.neighborhood).className='neighborhood'
      for(const note of [home.layout,home.notes]) if(note) append(cells[0],'div',note)
      cells[1].textContent=money(home.price)
      cells[2].textContent=money(m.a)
      cells[3].textContent=money(m.b)
      cells[4].className=m.fits?'good':'bad'
      cells[4].textContent=maximum===home.price?'At limit':money(Math.abs(maximum-home.price))+(m.fits?' under':' over')
      if(m.missing>1e-6) append(cells[4],'div',money(Math.ceil(m.missing))+' cash short')
      const actions=append(cells[5],'div','')
      append(actions,'button','Test price').onclick=()=>testPrice(home)
      append(actions,'button','Edit').onclick=()=>edit(home)
      append(actions,'button','Remove').onclick=()=>{
        if(confirm('Remove '+home.name+' from this browser?')){
          homes=homes.filter(item=>item!==home)
          save()
        }
      }
    }
  }
  return (x,max)=>{
    settings=x
    maximum=max
    updateLinks()
    compare()
  }
}
