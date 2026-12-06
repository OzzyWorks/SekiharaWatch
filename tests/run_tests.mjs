import assert from 'node:assert';
import { performanceAfter, classifyText, detectContradictions, computeStats, classifyCorrectionDetailed } from '../js/logic.mjs';

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok -', name); }

// fixture prices: trading days only (weekend gap 2026-01-02 Fri -> 01-05 Mon)
const prices = [];
let c = 1000;
for (let i = 0; i < 30; i++) {
  const d = new Date(Date.UTC(2026, 0, 5 + i)); // start Monday-ish; treat array as trading days
  // skip weekends to emulate trading days
  const dow = d.getUTCDay(); if (dow === 0 || dow === 6) continue;
  c = Math.round(c * 1.01 * 100) / 100;
  prices.push({ date: d.toISOString().slice(0, 10), close: c });
}

test('performance: base is first trading day on/after statement date', () => {
  const perf = performanceAfter(prices, prices[0].date);
  assert.equal(perf.base_close, prices[0].close);
  assert.ok(Math.abs(perf.horizons[1].pct - 1.0) < 0.15, perf.horizons[1].pct);
  assert.ok(perf.horizons[5] && perf.horizons[20]);
  assert.ok(perf.max_gain_pct >= perf.horizons[20].pct - 0.01);
  assert.ok(perf.max_drawdown_pct <= 0.01);
});

test('performance: empty prices -> null (graceful)', () => {
  assert.equal(performanceAfter([], '2026-01-05'), null);
  assert.equal(performanceAfter(prices, '2099-01-01'), null);
});

test('performance: statement on non-trading day uses next trading day', () => {
  const sat = '2026-01-10'; // Saturday in fixture range
  const perf = performanceAfter(prices, sat);
  assert.ok(perf.base_date > sat);
});

test('classifier: 買い場 keywords -> 強気/買い', () => {
  const r = classifyText('キオクシアは絶好の買い場、見逃すな');
  assert.equal(r.sentiment, '強気'); assert.equal(r.action, '買い');
});
test('classifier: 損切り -> 損切り', () => {
  assert.equal(classifyText('ここは損切りすべき').action, '損切り');
});
test('classifier: 崩壊 -> 弱気/警戒', () => {
  const r = classifyText('株価が完全に崩壊した'); assert.equal(r.sentiment, '弱気'); assert.equal(r.action, '警戒');
});
test('classifier: 急騰 -> 強気寄り', () => {
  assert.equal(classifyText('キオクシアが急騰している').sentiment, '強気');
});
test('classifier: no keyword -> 中立/その他', () => {
  const r = classifyText('今日は決算の説明です'); assert.equal(r.sentiment, '中立');
});

const base = { ticker: '285A', ticker_name: 'キオクシア', media: 'YouTube', url: 'https://example.com/a', timestamp: '', summary_ai: '', horizon: '不明', price_target: null, rationale: '', verification_status: '未判定', sample: false, history: [] };
test('contradiction: bullish -> bearish flip detected', () => {
  const list = [
    { ...base, id: '1', date: '2026-01-05', sentiment: '強気', action: '買い', quote_original: '絶好の買い場', mentions_past: null, correction_type: null },
    { ...base, id: '2', date: '2026-01-20', sentiment: '弱気', action: '警戒', quote_original: '株価は崩壊した', mentions_past: null, correction_type: null },
  ];
  const out = detectContradictions(list);
  assert.equal(out.length, 1);
  assert.equal(out[0].label, '判定不能'); // ambiguous mentions_past -> cannot judge
  assert.ok(out[0].prev.quote_original && out[0].curr.url);
});
test('contradiction: mentions_past=false -> 過去発言への言及なし', () => {
  assert.equal(classifyCorrectionDetailed({ id: '1' }, { mentions_past: false, quote_original: '崩壊', correction_type: null }), '過去発言への言及なし');
});
test('contradiction: no flip -> none detected', () => {
  const list = [
    { ...base, id: '1', date: '2026-01-05', sentiment: '強気', action: '買い', quote_original: '買い場', mentions_past: null, correction_type: null },
    { ...base, id: '2', date: '2026-01-06', sentiment: '強気', action: '買い', quote_original: '買い場', mentions_past: null, correction_type: null },
  ];
  assert.equal(detectContradictions(list).length, 0);
});
test('stats: sample excluded, hit_rate denominator judgeable only', () => {
  const list = [
    { ...base, id: 's', sample: true, sentiment: '強気', action: '買い', verification_status: '判定済み', judged_result: '的中' },
    { ...base, id: '1', sentiment: '強気', action: '買い', verification_status: '判定済み', judged_result: '的中' },
    { ...base, id: '2', sentiment: '弱気', action: '損切り', verification_status: '判定不能' },
  ];
  const st = computeStats(list);
  assert.equal(st.total, 2); assert.equal(st.judgeable, 1); assert.equal(st.hit_rate, 100);
  assert.equal(computeStats([]).hit_rate, null);
});

console.log(`\n${passed} tests passed`);
