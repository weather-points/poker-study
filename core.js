'use strict';
/* ポーカー勉強PWA コアロジック（ブラウザ / Node 共用）
   評価・推定は簡易モデルの目安であり、ソルバーの厳密なGTO解ではない。 */
(function (global) {

// ---------- カード ----------
const RANKS = '23456789TJQKA'; // index0=2 ... index12=A
const SUITS = ['♠', '♥', '♦', '♣'];
function card(rank, suit) { return { r: rank, s: suit }; } // rank 2..14, suit 0..3
function cardStr(c) { return RANKS[c.r - 2] + SUITS[c.s]; }
function newDeck() {
  const d = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push(card(r, s));
  return d;
}
function shuffle(deck, rng) {
  rng = rng || Math.random;
  const d = deck.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}
function handClass(c1, c2) {
  const hi = Math.max(c1.r, c2.r), lo = Math.min(c1.r, c2.r);
  if (hi === lo) return RANKS[hi - 2] + RANKS[lo - 2];
  return RANKS[hi - 2] + RANKS[lo - 2] + (c1.s === c2.s ? 's' : 'o');
}

// ---------- 役判定 ----------
const CATEGORY_NAMES = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート',
  'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ'];

// 5枚を評価し、比較可能な配列 [カテゴリ, タイブレーク...] を返す
function evaluate5(cards) {
  const ranks = cards.map(c => c.r).sort((a, b) => b - a);
  const flush = cards.every(c => c.s === cards[0].s);
  const uniq = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq.join(',') === '14,5,4,3,2') straightHigh = 5; // ホイール
  }
  const counts = {};
  ranks.forEach(r => counts[r] = (counts[r] || 0) + 1);
  // [枚数, ランク] の降順
  const groups = Object.entries(counts)
    .map(([r, n]) => [n, Number(r)])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const groupRanks = groups.map(g => g[1]);

  if (straightHigh && flush) return [8, straightHigh];
  if (groups[0][0] === 4) return [7, ...groupRanks];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...groupRanks];
  if (flush) return [5, ...ranks];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, ...groupRanks];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...groupRanks];
  if (groups[0][0] === 2) return [1, ...groupRanks];
  return [0, ...ranks];
}
function compareScore(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}
// 5〜7枚から最良の5枚を評価
function evaluate(cards) {
  if (cards.length === 5) return evaluate5(cards);
  let best = null;
  const idx = cards.map((_, i) => i);
  // 全ての5枚組み合わせ
  function rec(start, chosen) {
    if (chosen.length === 5) {
      const s = evaluate5(chosen.map(i => cards[i]));
      if (!best || compareScore(s, best) > 0) best = s;
      return;
    }
    for (let i = start; i < idx.length; i++) {
      if (idx.length - i < 5 - chosen.length) break;
      chosen.push(i); rec(i + 1, chosen); chosen.pop();
    }
  }
  rec(0, []);
  return best;
}
function categoryOf(cards) { return evaluate(cards)[0]; }

// ---------- レンジ表記パーサ ----------
// 例: "22+, A2s+, K9s+, QTs, ATo+, KQo" をハンドクラス集合へ展開
function expandRange(notation) {
  const set = new Set();
  notation.split(',').map(x => x.trim()).filter(Boolean).forEach(tok => {
    const plus = tok.endsWith('+');
    const t = plus ? tok.slice(0, -1) : tok;
    const r1 = RANKS.indexOf(t[0]) + 2;
    const r2 = RANKS.indexOf(t[1]) + 2;
    if (r1 === r2) { // ペア
      const top = plus ? 14 : r1;
      for (let r = r1; r <= top; r++) set.add(RANKS[r - 2] + RANKS[r - 2]);
      return;
    }
    const type = t[2]; // s / o
    const hi = Math.max(r1, r2);
    let lo = Math.min(r1, r2);
    const top = plus ? hi - 1 : lo;
    for (; lo <= top; lo++) set.add(RANKS[hi - 2] + RANKS[lo - 2] + type);
  });
  return set;
}
function rangePercent(set) {
  // 1326通りのうちの割合
  let combos = 0;
  set.forEach(h => { combos += h.length === 2 ? 6 : (h[2] === 's' ? 4 : 12); });
  return combos / 1326 * 100;
}

// ポジション別オープンレンジ（6人卓・目安）
const OPEN_RANGES = {
  UTG: '55+, A9s+, KTs+, QTs+, JTs, T9s, AJo+, KQo',
  MP:  '44+, A7s+, K9s+, Q9s+, J9s+, T9s, 98s, ATo+, KJo+, QJo',
  CO:  '33+, A2s+, K7s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A9o+, KTo+, QTo+, JTo',
  BTN: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, A2o+, K8o+, Q9o+, J9o+, T9o',
  SB:  '22+, A2s+, K5s+, Q7s+, J8s+, T8s+, 97s+, 87s, 76s, A7o+, K9o+, QTo+, JTo',
  BB:  '22+, A2s+, K2s+, Q2s+, J5s+, T6s+, 96s+, 86s+, 75s+, 65s, A2o+, K5o+, Q8o+, J8o+, T9o'
};
const OPEN_RANGE_SETS = {};
Object.keys(OPEN_RANGES).forEach(p => OPEN_RANGE_SETS[p] = expandRange(OPEN_RANGES[p]));

// プッシュ/フォールド目安レンジ（トーナメント、誰も入っていない前提の簡易表）
function pushRange(position, stackBB) {
  // スタックが浅いほど広く。ポジションが後ろほど広く。
  const posFactor = { UTG: 0, MP: 1, CO: 2, BTN: 3, SB: 3, BB: 0 }[position] ?? 1;
  const depth = stackBB <= 5 ? 3 : stackBB <= 8 ? 2 : stackBB <= 12 ? 1 : 0;
  const level = Math.min(6, posFactor + depth); // 0=狭い .. 6=広い
  const table = [
    '77+, ATs+, AJo+, KQs',
    '55+, A8s+, ATo+, KJs+, KQo, QJs',
    '44+, A5s+, A9o+, KTs+, KJo+, QTs+, JTs',
    '33+, A2s+, A7o+, K9s+, KTo+, Q9s+, QJo, J9s+, T9s',
    '22+, A2s+, A5o+, K7s+, K9o+, Q8s+, QTo+, J8s+, JTo, T8s+, 98s',
    '22+, A2s+, A2o+, K5s+, K8o+, Q7s+, Q9o+, J7s+, J9o+, T7s+, 97s+, 87s',
    '22+, A2s+, A2o+, K2s+, K5o+, Q5s+, Q8o+, J6s+, J8o+, T6s+, 96s+, 86s+, 76s, 65s'
  ];
  return expandRange(table[level]);
}

// ---------- オッズ計算 ----------
function requiredEquity(pot, call) { // potはコール前のポット総額
  if (call <= 0) return 0;
  return call / (pot + call);
}
function outsToEquity(outs, cardsToCome) {
  // 2-4の法則の近似（正確な確率で計算）
  const unseen = 47; // フロップ時点の未知カード（ターン時点は46だが近似で統一し説明する）
  if (cardsToCome === 1) return outs / 46;
  const miss1 = (unseen - outs) / unseen;
  const miss2 = (unseen - 1 - outs) / (unseen - 1);
  return 1 - miss1 * miss2;
}

// アウツ推定（ヒューリスティック）: フラッシュドロー/ストレートドロー/オーバーカード等
function estimateOuts(hole, board) {
  if (board.length < 3 || board.length >= 5) return { outs: 0, notes: [] };
  const all = hole.concat(board);
  const notes = [];
  let outs = 0;
  // フラッシュドロー
  const suitCount = [0, 0, 0, 0];
  all.forEach(c => suitCount[c.s]++);
  const holeSuits = hole.map(c => c.s);
  for (let s = 0; s < 4; s++) {
    if (suitCount[s] === 4 && holeSuits.includes(s)) { outs += 9; notes.push('フラッシュドロー 9枚'); }
  }
  // ストレートドロー
  const ranks = new Set(all.map(c => c.r));
  if (ranks.has(14)) ranks.add(1);
  let straightOuts = 0;
  for (let hi = 5; hi <= 14; hi++) {
    const need = [hi - 4, hi - 3, hi - 2, hi - 1, hi].filter(r => !ranks.has(r));
    if (need.length === 1) {
      const n = need[0] === 1 ? 14 : need[0];
      // そのランクが自分の手札で完成に寄与するかは簡易判定（ボードだけの完成は除外）
      const holeRanks = hole.map(c => c.r === 14 ? 1 : c.r);
      const window = [hi - 4, hi - 3, hi - 2, hi - 1, hi];
      if (window.some(r => holeRanks.includes(r) || (r === 14 && holeRanks.includes(1)))) {
        straightOuts = Math.max(straightOuts, 4);
      }
    }
  }
  // 両面かどうか: 完成ランクが2種類あれば8枚
  const completing = new Set();
  for (let hi = 5; hi <= 14; hi++) {
    const window = [hi - 4, hi - 3, hi - 2, hi - 1, hi];
    const need = window.filter(r => !ranks.has(r));
    if (need.length === 1) completing.add(need[0]);
  }
  if (completing.size >= 2 && straightOuts > 0) straightOuts = 8;
  if (straightOuts) { outs += straightOuts; notes.push(`ストレートドロー ${straightOuts}枚`); }
  // オーバーカード（ペアがまだ無い場合）
  const made = categoryOf(all);
  if (made === 0 && outs === 0) { // ドローと重なる場合は二重に数えない
    const boardMax = Math.max(...board.map(c => c.r));
    const overs = hole.filter(c => c.r > boardMax).length;
    if (overs) { outs += overs * 3; notes.push(`オーバーカード ${overs}枚×3`); }
  }
  // フラッシュとストレートの重複をざっくり差し引く
  if (notes.length >= 2 && outs > 15) outs -= 2;
  return { outs: Math.min(outs, 21), notes };
}

// ---------- 勝率推定（モンテカルロ、相手ランダム） ----------
function estimateEquity(hole, board, opponents, sims, rng) {
  rng = rng || Math.random;
  sims = sims || 250;
  opponents = Math.max(1, opponents);
  const used = new Set(hole.concat(board).map(c => c.r * 4 + c.s));
  const rest = newDeck().filter(c => !used.has(c.r * 4 + c.s));
  let win = 0, tie = 0;
  for (let i = 0; i < sims; i++) {
    const d = shuffle(rest, rng);
    let p = 0;
    const fullBoard = board.slice();
    while (fullBoard.length < 5) fullBoard.push(d[p++]);
    const heroScore = evaluate(hole.concat(fullBoard));
    let best = null, heroBest = true, tied = false;
    for (let o = 0; o < opponents; o++) {
      const opp = [d[p++], d[p++]];
      const s = evaluate(opp.concat(fullBoard));
      const cmp = compareScore(s, heroScore);
      if (cmp > 0) { heroBest = false; break; }
      if (cmp === 0) tied = true;
    }
    if (heroBest && tied) tie++;
    else if (heroBest) win++;
  }
  return (win + tie / 2) / sims;
}

// プリフロップの手の強さ目安（0..1、レンジ内外判定の補助）
function preflopStrength(hole) {
  const cls = handClass(hole[0], hole[1]);
  const order = ['BTN', 'SB', 'CO', 'MP', 'UTG'];
  for (let i = 0; i < order.length; i++) {
    if (OPEN_RANGE_SETS[order[i]].has(cls)) return 0.35 + (order.length - i) * 0.11;
  }
  return 0.25;
}

// ---------- 判断評価（簡易モデル） ----------
// d: {street, position, holeClass, pot, toCall, reqEq, estEq, action, amount, stackBB, inRange, outs}
// action: 'fold'|'check'|'call'|'bet'|'raise'|'allin'
function gradeDecision(d) {
  const pct = x => Math.round(x * 100) + '%';
  const reasons = [];
  let grade, optimal;
  const aggressive = ['bet', 'raise', 'allin'].includes(d.action);

  if (d.street === 'preflop' && d.toCall <= 0) {
    // 誰も入っていない／チェックできる場面
    if (d.inRange) {
      optimal = 'レイズ（オープン）';
      grade = aggressive ? '○' : (d.action === 'check' ? '△' : '×');
      reasons.push(`${d.holeClass}は${d.position}の目安オープンレンジ内。主導権を取るレイズが基本です。`);
    } else {
      optimal = 'フォールド（BBならチェック）';
      grade = (d.action === 'fold' || d.action === 'check') ? '○' : '△';
      reasons.push(`${d.holeClass}は${d.position}の目安オープンレンジ外。無理に参加しないのが基本です。`);
    }
    return { grade, optimal, reason: reasons.join('') };
  }

  if (d.toCall > 0) {
    const margin = d.estEq - d.reqEq;
    reasons.push(`必要勝率${pct(d.reqEq)}に対し推定勝率は約${pct(d.estEq)}。`);
    if (d.outs) reasons.push(`アウツ約${d.outs}枚が見込めます。`);
    if (margin >= 0.08) {
      optimal = d.estEq >= 0.68 ? 'レイズ（バリュー）' : 'コール';
      grade = d.action === 'fold' ? '×' : '○';
      if (d.action === 'fold') reasons.push('オッズが十分に合っているのに降りるのは損失です。');
      else reasons.push('オッズに対して勝率が上回っており、参加が正当化されます。');
    } else if (margin <= -0.08) {
      optimal = 'フォールド';
      grade = d.action === 'fold' ? '○' : (d.outs >= 8 && margin >= -0.14 ? '△' : '×');
      if (d.action !== 'fold') reasons.push('必要勝率に届いておらず、長期的には損なコールです（インプライドオッズが見込めるドローなら例外もあります）。');
      else reasons.push('オッズが合わない場面で降りられています。');
    } else {
      optimal = 'コール／フォールドどちらも許容（相手のレンジ次第）';
      grade = '△';
      reasons.push('必要勝率と推定勝率が近く、相手のレンジ読みで判断が分かれる場面です。');
    }
    return { grade, optimal, reason: reasons.join('') };
  }

  // ベットに直面していないポストフロップ
  reasons.push(`推定勝率は約${pct(d.estEq)}。`);
  if (d.estEq >= 0.68) {
    optimal = 'ベット（バリュー）';
    grade = aggressive ? '○' : '△';
    reasons.push(aggressive ? '強い手でポットを大きくできています。' : '強い手はベットして価値を取るのが基本です（チェックで罠を張る選択肢も状況次第）。');
  } else if (d.estEq <= 0.32 && !d.outs) {
    optimal = 'チェック（たまにブラフ）';
    grade = aggressive ? '△' : '○';
    reasons.push(aggressive ? '弱い手のベットはブラフとして頻度を絞るのが目安です。' : '弱い手で無理にポットを大きくしていません。');
  } else if (d.outs >= 8) {
    optimal = 'ベット（セミブラフ）／チェック';
    grade = '△';
    reasons.push(`アウツ約${d.outs}枚のドロー。セミブラフのベットも、無料で次のカードを見るチェックも候補です。`);
  } else {
    optimal = 'チェック寄り（小さいベットも可）';
    grade = aggressive ? '△' : '○';
    reasons.push('中程度の強さはポットを膨らませすぎないのが目安です。');
  }
  return { grade, optimal, reason: reasons.join('') };
}

// ---------- ドリル問題生成 ----------
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
function shuffledChoices(rng, correct, wrongs) {
  const all = [correct, ...wrongs];
  const s = shuffle(all, rng);
  return { choices: s, answerIndex: s.indexOf(correct) };
}
function pctChoice(v) { return Math.round(v * 100) + '%'; }

function genDrill(category, rng) {
  rng = rng || Math.random;
  if (category === 'odds') {
    const pot = pick(rng, [300, 500, 800, 1000, 1500, 2000, 3000]);
    const betFrac = pick(rng, [0.33, 0.5, 0.75, 1.0, 1.5]);
    const call = Math.round(pot * betFrac / 50) * 50;
    const totalPot = pot + call; // 相手のベット込みポット
    const req = requiredEquity(totalPot, call);
    const wrongs = [req + 0.12, Math.max(0.05, req - 0.1), call / totalPot]
      .map(pctChoice).filter((v, i, a) => a.indexOf(v) === i && v !== pctChoice(req));
    while (wrongs.length < 3) wrongs.push(pctChoice(Math.min(0.9, req + 0.2 + wrongs.length * 0.07)));
    const { choices, answerIndex } = shuffledChoices(rng, pctChoice(req), wrongs.slice(0, 3));
    return {
      question: `ポットは相手のベット込みで${totalPot}。コールに${call}必要です。コールが損益分岐になる必要勝率は？`,
      choices, answerIndex,
      explanation: `必要勝率 ＝ コール額 ÷（ポット＋コール額）＝ ${call} ÷（${totalPot}＋${call}）≒ ${pctChoice(req)}。これ以上の勝率が見込めればコールは長期的にプラスです。`
    };
  }
  if (category === 'outs') {
    const draws = [
      { name: 'フラッシュドロー（あと1枚でフラッシュ）', outs: 9 },
      { name: '両面ストレートドロー（オープンエンド）', outs: 8 },
      { name: 'ガットショット（中抜けストレートドロー）', outs: 4 },
      { name: 'オーバーカード2枚（ペアになれば勝てそう）', outs: 6 },
      { name: 'フラッシュドロー＋ガットショット', outs: 12 },
      { name: 'セットへのドロー（ポケットペア）', outs: 2 }
    ];
    const d = pick(rng, draws);
    const toCome = pick(rng, [1, 2]);
    const eq = outsToEquity(d.outs, toCome);
    const wrongs = [eq + 0.15, Math.max(0.03, eq - 0.12), d.outs / 100]
      .map(pctChoice).filter((v, i, a) => a.indexOf(v) === i && v !== pctChoice(eq));
    while (wrongs.length < 3) wrongs.push(pctChoice(Math.min(0.95, eq + 0.25 + wrongs.length * 0.08)));
    const { choices, answerIndex } = shuffledChoices(rng, pctChoice(eq), wrongs.slice(0, 3));
    return {
      question: `フロップで${d.name}。アウツは${d.outs}枚。${toCome === 1 ? 'ターン1枚' : 'ターン＋リバーの2枚'}で完成する確率は約何%？`,
      choices, answerIndex,
      explanation: `2-4の法則：残り${toCome}枚ならアウツ×${toCome === 1 ? 2 : 4} ≒ ${d.outs * (toCome === 1 ? 2 : 4)}%（正確には約${pctChoice(eq)}）。必要勝率と比べてコール可否を決めます。`
    };
  }
  if (category === 'preflop') {
    const positions = ['UTG', 'MP', 'CO', 'BTN', 'SB'];
    const pos = pick(rng, positions);
    const deck = shuffle(newDeck(), rng);
    const hole = [deck[0], deck[1]];
    const cls = handClass(hole[0], hole[1]);
    const inRange = OPEN_RANGE_SETS[pos].has(cls);
    const correct = inRange ? 'レイズでオープン' : 'フォールド';
    const wrong = inRange ? 'フォールド' : 'レイズでオープン';
    const { choices, answerIndex } = shuffledChoices(rng, correct, [wrong, 'リンプ（コールで参加）']);
    return {
      question: `6人卓、${pos}で ${cardStr(hole[0])} ${cardStr(hole[1])}（${cls}）。前は全員フォールド。基本アクションは？`,
      choices, answerIndex,
      explanation: `${cls}は${pos}の目安オープンレンジ（約${Math.round(rangePercent(OPEN_RANGE_SETS[pos]))}%）に${inRange ? '入っています。レイズで主導権を取るのが基本です' : '入っていません。ポジションが後ろほどレンジは広くなります'}。リンプは基本的に避けます。`
    };
  }
  if (category === 'pushfold') {
    const positions = ['UTG', 'MP', 'CO', 'BTN', 'SB'];
    const pos = pick(rng, positions);
    const stackBB = pick(rng, [5, 7, 10, 12, 15]);
    const deck = shuffle(newDeck(), rng);
    const hole = [deck[0], deck[1]];
    const cls = handClass(hole[0], hole[1]);
    const shove = pushRange(pos, stackBB).has(cls);
    const correct = shove ? 'オールイン（プッシュ）' : 'フォールド';
    const wrong = shove ? 'フォールド' : 'オールイン（プッシュ）';
    const { choices, answerIndex } = shuffledChoices(rng, correct, [wrong, 'ミニレイズ']);
    return {
      question: `トーナメント、残りスタック${stackBB}BB、${pos}で ${cardStr(hole[0])} ${cardStr(hole[1])}（${cls}）。前は全員フォールド。基本アクションは？`,
      choices, answerIndex,
      explanation: `スタックが浅いほど、またポジションが後ろほどプッシュレンジは広くなります。${stackBB}BB・${pos}の目安レンジに${cls}は${shove ? '入るためプッシュ' : '入らないためフォールド'}が基本です（ICMが強い場面ではさらに締めます）。`
    };
  }
  // gto
  const kind = pick(rng, ['mdf', 'bluff', 'size']);
  if (kind === 'mdf') {
    const frac = pick(rng, [0.33, 0.5, 0.75, 1.0]);
    const mdf = 1 / (1 + frac);
    const wrongs = [mdf - 0.17, Math.min(0.95, mdf + 0.13), frac / (1 + frac)]
      .map(pctChoice).filter((v, i, a) => a.indexOf(v) === i && v !== pctChoice(mdf));
    while (wrongs.length < 3) wrongs.push(pctChoice(Math.max(0.05, mdf - 0.3 - wrongs.length * 0.05)));
    const { choices, answerIndex } = shuffledChoices(rng, pctChoice(mdf), wrongs.slice(0, 3));
    return {
      question: `相手がポットの${Math.round(frac * 100)}%をベット。ブラフを無差別にさせないため、自分のレンジの最低何%を守る（コール／レイズする）必要がある？（MDF）`,
      choices, answerIndex,
      explanation: `MDF ＝ ポット ÷（ポット＋ベット）＝ 1 ÷（1＋${frac}）≒ ${pctChoice(mdf)}。これより降りすぎると相手はどんな手でもブラフで利益が出ます。`
    };
  }
  if (kind === 'bluff') {
    const frac = pick(rng, [0.5, 0.75, 1.0, 1.5]);
    const bluffRatio = frac / (1 + 2 * frac); // リバー、ベットレンジ中のブラフ割合
    const wrongs = [bluffRatio + 0.18, Math.max(0.05, bluffRatio - 0.12), 0.5]
      .map(pctChoice).filter((v, i, a) => a.indexOf(v) === i && v !== pctChoice(bluffRatio));
    while (wrongs.length < 3) wrongs.push(pctChoice(Math.min(0.9, bluffRatio + 0.3 + wrongs.length * 0.06)));
    const { choices, answerIndex } = shuffledChoices(rng, pctChoice(bluffRatio), wrongs.slice(0, 3));
    return {
      question: `リバーでポットの${Math.round(frac * 100)}%をベットするレンジ。相手のコールを無差別にするブラフの割合は約何%？`,
      choices, answerIndex,
      explanation: `ブラフ割合 ＝ ベット ÷（ポット＋2×ベット）。ベットが大きいほどブラフを多く混ぜられます。今回は約${pctChoice(bluffRatio)}が目安です。`
    };
  }
  const eq = pick(rng, [0.25, 0.33, 0.4]);
  const wrongs = [eq + 0.2, Math.max(0.05, eq - 0.13), 0.5]
    .map(pctChoice).filter((v, i, a) => a.indexOf(v) === i && v !== pctChoice(eq));
  while (wrongs.length < 3) wrongs.push(pctChoice(Math.min(0.95, eq + 0.3 + wrongs.length * 0.07)));
  const { choices, answerIndex } = shuffledChoices(rng, pctChoice(eq), wrongs.slice(0, 3));
  const fracText = eq === 0.25 ? 'ポットの33%ベットへのコール' : eq === 0.33 ? 'ポットの50%ベットへのコール' : 'ポットの67%ベットへのコール';
  return {
    question: `${fracText}で必要勝率は約何%？`,
    choices, answerIndex,
    explanation: `必要勝率 ＝ コール額 ÷（ポット＋ベット＋コール額）。ベットが小さいほど必要勝率は下がり、広く守れます。今回は約${pctChoice(eq)}です。`
  };
}

const DRILL_CATEGORIES = [
  { id: 'odds', name: '必要勝率' },
  { id: 'outs', name: 'アウツ' },
  { id: 'preflop', name: 'プリフロップ' },
  { id: 'pushfold', name: 'プッシュ/フォールド' },
  { id: 'gto', name: 'GTO基礎' }
];

const api = {
  RANKS, SUITS, card, cardStr, newDeck, shuffle, handClass,
  CATEGORY_NAMES, evaluate5, evaluate, compareScore, categoryOf,
  expandRange, rangePercent, OPEN_RANGES, OPEN_RANGE_SETS, pushRange,
  requiredEquity, outsToEquity, estimateOuts, estimateEquity, preflopStrength,
  gradeDecision, genDrill, DRILL_CATEGORIES
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
global.PokerCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
