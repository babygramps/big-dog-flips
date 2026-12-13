import test from 'node:test'
import assert from 'node:assert/strict'
import { example, estimate, ceiling } from '../../public/housing-calculator/model.js'

test('default households contribute equally with $200k cash and $5k per month each', () => {
  assert.deepEqual([example.cashA, example.cashB], [200000, 200000])
  assert.deepEqual([example.budgetA, example.budgetB], [5000, 5000])
  assert.equal(example.split, 'equal')
  const m = estimate(example, example.offer)
  assert.equal(m.a, m.b)
})

test('closing, work and reserves reduce down payment before amortization', () => {
  const m = estimate({...example, cashB:180000, budgetB:4500, split:'budget'}, 1350000)
  assert.equal(m.down,313000)
  assert.equal(m.loan,1037000)
  assert.equal(m.costs[1],1406.25)
  assert.equal(Math.round(m.costs[0]),6555)
  assert.equal(m.used,m.cash)
  assert.ok(Math.abs(m.a/m.b-5000/4500)<1e-9)
})
test('cash constraint, all cash and shortfalls', () => {
  const x={...example,budgetA:20000,budgetB:20000}
  assert.equal(ceiling(x),1636363)
  assert.equal(estimate(x,200000).loan,0)
  assert.equal(ceiling({...x,reserve:400000}),0)
})
test('zero interest and unequal budgets under different splits', () => {
  const x={...example,split:'budget',cashA:0,cashB:0,budgetA:1000,budgetB:2000,minimum:0,closing:0,
    years:10,work:0,reserve:0,rate:0,tax:0,insurance:0,upkeep:0,cushion:0}
  assert.equal(ceiling(x),360000)
  assert.equal(ceiling({...x,split:'equal'}),240000)
  assert.equal(ceiling({...x,split:'custom',share:100}),120000)
  assert.equal(ceiling({...x,cushion:3100}),0)
})
test('each scenario stops at the last price both households can fund',()=>{
  for(const rate of [0,6.5,7.5]) for(const tax of [1.25,1.6]){
    const x={...example,rate,tax}
    const price=ceiling(x)
    assert.ok(estimate(x,price).fits)
    assert.ok(!estimate(x,price+1).fits)
  }
})
