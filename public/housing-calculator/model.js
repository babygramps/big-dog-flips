export const example = {
  cashA: 200000, cashB: 180000, budgetA: 5000, budgetB: 4500,
  split: 'budget', share: 50, rate: 6.5, years: 30, minimum: 20,
  closing: 2, work: 15000, reserve: 25000,
  tax: 1.25, insurance: 300, upkeep: 600, other: 0, cushion: 400,
  highRate: 7.5, highTax: 1.6, offer: 1350000
}

export function estimate(x, price) {
  const cash = x.cashA + x.cashB
  const budget = x.budgetA + x.budgetB
  const share = x.split === 'custom' ? x.share / 100 :
    x.split === 'budget' && budget ? x.budgetA / budget : 0.5
  const fees = price * x.closing / 100
  const available = cash - fees - x.work - x.reserve
  const down = Math.min(price, Math.max(0, available))
  const missing = Math.max(0, price * x.minimum / 100 - available)
  const loan = price - down
  const r = x.rate / 1200
  const mortgage = r ? loan * r / -Math.expm1(-12 * x.years * Math.log1p(r)) : loan / (12 * x.years)
  const taxes = price * x.tax / 1200
  const costs = [mortgage, taxes, x.insurance, x.upkeep, x.other, x.cushion]
  const total = costs.reduce((a,b) => a+b,0)
  const a = total * share
  const b = total - a
  const gapA = x.budgetA - a, gapB = x.budgetB - b
  return { cash, budget, share, fees, down, missing, loan, costs, total, a, b, gapA, gapB,
    used: down + fees + x.work + x.reserve,
    fits: missing < 1e-6 && Math.min(gapA,gapB) >= -1e-6 }
}

// Costs and required cash never decrease as price rises. Search whole dollars.
export function ceiling(x) {
  let low = 0, high = x.cashA + x.cashB + (x.budgetA + x.budgetB) * x.years * 12 + 1
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (estimate(x,mid).fits) low = mid
    else high = mid
  }
  return low
}
