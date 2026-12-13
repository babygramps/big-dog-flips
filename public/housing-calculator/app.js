import { setupSearch } from './search.js'
import { example, estimate, ceiling } from './model.js'

const $ = id => document.getElementById(id)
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
const inputs = [...document.querySelectorAll('[data-cap]')]
function format(el){
  const v = x[el.id]
  el.value = el.inputMode === 'decimal' ? v : number(v)
}
let printState
window.onbeforeprint = ()=>{
  printState = [...document.querySelectorAll('details:not([open])')]
  printState.forEach(el=>el.open=true)
}
window.onafterprint = ()=>printState?.forEach(el=>el.open=false)

const updateSearch = setupSearch(price, money)
function reset(){
  $('loaded').hidden = true
  x = {...example}
  inputs.forEach(format)
  $('split').value = x.split
  render()
}
for(const el of inputs){
  el.onfocus = ()=>{ el.value = x[el.id]; el.select() }
  el.oninput = ()=>{
    const raw = el.value.replace(/[$,\s]/g,'')
    const valid = (el.inputMode === 'decimal' ? /^\d*\.?\d{0,4}$/ : /^\d*$/).test(raw)
      && raw !== '' && Number(raw) <= +el.dataset.cap && Number(raw) >= (el.id==='years'?1:0)
    el.setCustomValidity(valid?'':'Enter '+(el.id==='years'?1:0)+' to '+number(el.dataset.cap)+(el.inputMode==='decimal'?' (up to 4 decimals).':' in whole numbers.'))
    if(!valid){ el.reportValidity(); return }
    if (el.id==='offer') $('loaded').hidden=true
    x[el.id] = Number(raw)
    render()
  }
  el.onblur = ()=>{el.setCustomValidity('');format(el)}
}
$('split').onchange = e=>{ x.split=e.target.value;render() }
function price(v){ $('loaded').hidden=true; x.offer=v;format($('offer'));render() }
$('slider').oninput = e=>price(+e.target.value)
$('useMax').onclick = ()=>price(max)
$('print').onclick = ()=>window.print()
$('reset').onclick = ()=>{if(confirm('Restore all example figures?'))reset()}

function render(){
  max = ceiling(x)
  updateSearch(x,max)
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
  if(document.activeElement!==slider || x.offer>+slider.max)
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
reset()
