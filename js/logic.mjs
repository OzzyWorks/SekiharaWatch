// SEKIHARA WATCH - shared logic (used by app and tests)
// No external dependencies. Pure functions only.

export function isSample(s) { return !!(s && s.sample); }
export function isReal(s) { return !isSample(s); }

export function computeStats(statements) {
  const real = (statements || []).filter(isReal);
  const judged = real.filter(s => s.verification_status === '判定済み');
  // hit_rate: only judgeable with explicit result field `judged_result` = '的中'|'不的中'
  const judgeable = judged.filter(s => s.judged_result === '的中' || s.judged_result === '不的中');
  const hits = judgeable.filter(s => s.judged_result === '的中').length;
  return {
    total: real.length,
    judged: judged.length,
    judgeable: judgeable.length,
    hits,
    hit_rate: judgeable.length ? (hits / judgeable.length) * 100 : null,
    bullish: real.filter(s => s.sentiment === '強気').length,
    bearish: real.filter(s => s.sentiment === '弱気').length,
    buy_calls: real.filter(s => s.action === '買い' || /買い場/.test(s.quote_original || '')).length,
    cut_or_bearish_calls: real.filter(s => s.action === '損切り' || s.action === '売り').length,
    revisions: real.filter(s => s.action === '見通し変更' || s.correction_type).length,
  };
}

// prices: [{date:'YYYY-MM-DD', close:number}] sorted ascending, trading days only.
export function performanceAfter(prices, statementDate, horizons = [1, 5, 20]) {
  if (!prices || !prices.length) return null;
  // find first trading day >= statementDate (statement day close if trading day)
  let idx = prices.findIndex(p => p.date >= statementDate);
  if (idx === -1) return null;
  const base = prices[idx];
  if (!base || !base.close) return null;
  const out = { base_date: base.date, base_close: base.close, horizons: {}, max_gain_pct: null, max_drawdown_pct: null };
  for (const h of horizons) {
    const t = prices[idx + h];
    out.horizons[h] = t ? { date: t.date, close: t.close, pct: ((t.close - base.close) / base.close) * 100 } : null;
  }
  // max gain / drawdown over up to next 20 trading days (or available)
  const window = prices.slice(idx, idx + 21);
  let maxC = base.close, minC = base.close;
  for (const p of window) { if (p.close > maxC) maxC = p.close; if (p.close < minC) minC = p.close; }
  out.max_gain_pct = ((maxC - base.close) / base.close) * 100;
  out.max_drawdown_pct = ((minC - base.close) / base.close) * 100;
  out.window_days = window.length;
  return out;
}

const RULES = [
  { keys: ['損切り'], sentiment: '弱気', action: '損切り', note: '「損切り」を検出' },
  { keys: ['崩壊', '暴落'], sentiment: '弱気', action: '警戒', note: '崩壊・暴落系の語を検出' },
  { keys: ['絶好の買い場', '絶好', '買い場', '見逃すな', '買い時'], sentiment: '強気', action: '買い', note: '買い場系の語を検出' },
  { keys: ['急騰', '急反発', '反発'], sentiment: '強気', action: '保有', note: '急騰・反発系（強気寄り）' },
  { keys: ['警戒', '注意', '下落'], sentiment: '弱気', action: '警戒', note: '警戒系の語を検出' },
  { keys: ['買い', '強気', '上昇'], sentiment: '強気', action: '買い', note: '買い・強気系の語を検出' },
  { keys: ['売り', '弱気'], sentiment: '弱気', action: '売り', note: '売り・弱気系の語を検出' },
  { keys: ['見通し変更', '修正', '訂正', '撤回'], sentiment: '中立', action: '見通し変更', note: '見通し変更系の語を検出' },
];
export function classifyText(text) {
  const t = text || '';
  for (const r of RULES) if (r.keys.some(k => t.includes(k))) return { sentiment: r.sentiment, action: r.action, note: r.note, matched: r.keys.filter(k => t.includes(k)) };
  return { sentiment: '中立', action: 'その他', note: '該当キーワードなし（中立／その他を候補）', matched: [] };
}

export function directionOf(s) {
  if (!s) return 'unknown';
  if (s.sentiment === '強気') return 'bullish';
  if (s.sentiment === '弱気') return 'bearish';
  if (s.action === '買い') return 'bullish';
  if (s.action === '売り' || s.action === '損切り') return 'bearish';
  return 'neutral';
}

export function classifyCorrection(curr) {
  if (!curr) return '判定不能';
  if (curr.correction_type === '撤回' || /撤回/.test(curr.quote_original || '')) return '明示的な撤回';
  if (curr.correction_type === '訂正' || curr.correction_type === '修正') return '訂正あり';
  if (curr.mentions_past === false) return '過去発言への言及なし';
  if (curr.mentions_past === null || curr.mentions_past === undefined) return '判定不能';
  return '説明なし';
}

// More precise: if mentions_past true and no correction, label 説明なし is NOT asserted; use 判定不能 unless data says otherwise.
// The function above is kept simple; detectContradictions uses classifyCorrectionDetailed.
export function classifyCorrectionDetailed(prev, curr) {
  if (!prev || !curr) return '判定不能';
  const q = curr.quote_original || '';
  if (/撤回/.test(q) || curr.correction_type === '撤回') return '明示的な撤回';
  if (curr.correction_type === '訂正' || curr.correction_type === '修正' || /訂正/.test(q)) return '訂正あり';
  if (curr.mentions_past === false) return '過去発言への言及なし';
  if (curr.mentions_past === null || curr.mentions_past === undefined) return '判定不能';
  // mentions past but no explanation recorded
  return '説明なし';
}

export function detectContradictions(statements) {
  const real = (statements || []).filter(isReal).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const out = [];
  const byTicker = {};
  for (const s of real) { (byTicker[s.ticker || ''] ||= []).push(s); }
  for (const ticker of Object.keys(byTicker)) {
    const list = byTicker[ticker];
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1], curr = list[i];
      const dPrev = directionOf(prev), dCurr = directionOf(curr);
      const flip = (dPrev === 'bullish' && dCurr === 'bearish') || (dPrev === 'bearish' && dCurr === 'bullish');
      const stanceChange = prev.action !== curr.action && (flip || curr.action === '見通し変更');
      if (flip || stanceChange) {
        out.push({
          ticker, prev_id: prev.id, curr_id: curr.id,
          type: flip ? '方向転換（強気↔弱気）' : '判断変更',
          label: classifyCorrectionDetailed(prev, curr),
          prev, curr,
        });
      }
    }
  }
  return out;
}

export function markerColor(s) {
  if (!s) return '#9e9e9e';
  if (s.action === '見通し変更') return '#42a5f5'; // blue
  if (s.action === '警戒') return '#fdd835'; // yellow
  const d = directionOf(s);
  if (d === 'bullish') return '#00c853'; // green
  if (d === 'bearish') return '#ff5252'; // red
  return '#fdd835';
}
