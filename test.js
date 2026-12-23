'use strict';
/* Nodeで実行: node test.js */
const C = require('./core.js');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.error('FAIL:', name); }
}
function cards(str) { // "As Kd Qh" 形式
  const suitMap = { s: 0, h: 1, d: 2, c: 3 };
  return str.split(' ').map(t => C.card(C.RANKS.indexOf(t[0]) + 2, suitMap[t[1]]));
}
function beats(a, b) { return C.compareScore(C.evaluate(cards(a)), C.evaluate(cards(b))) > 0; }
function ties(a, b) { return C.compareScore(C.evaluate(cards(a)), C.evaluate(cards(b))) === 0; }

// 役判定
ok(C.categoryOf(cards('As Ks Qs Js Ts')) === 8, 'ロイヤル=ストレートフラッシュ');
ok(C.categoryOf(cards('5s 4s 3s 2s As')) === 8, 'ホイールSF');
ok(beats('6s 5s 4s 3s 2s', '5h 4h 3h 2h Ah'), '6ハイSF > ホイールSF');
ok(beats('As 2d 3h 4c 5s', 'Ah Ad Kc Qs Jh'), 'ホイールストレート > ワンペア');
ok(beats('6s 5d 4h 3c 2s', 'As 2d 3h 4c 5s'), '6ハイストレート > ホイール');
ok(beats('As Ah Ad Ks Kh', 'As Ks Qs Js 9s'), 'フルハウス > フラッシュ');
ok(beats('As Ah Ad Ac Ks', 'Ks Kh Kd Qs Qh'), 'フォーカード > フルハウス');
ok(beats('As Ah Ks Kh Qd', 'As Ah Qs Qh Kd'), 'ツーペアのキッカー比較');
ok(beats('As Ah Kd Qc Js', 'As Ah Qd Jc Ts'), 'ワンペアのキッカー比較');
ok(beats('As Ks Qs Js 9s', 'Ah Kh Qh Jh 8h'), 'フラッシュのハイカード比較');
ok(ties('As Kd Qh Jc Ts 2d 3h', 'Ah Ks Qd Jh Tc 4s 5d'), 'ボードプレーのタイ（7枚）');
ok(beats('As Ah Ad Ks Kh 2c 3d', 'Ks Kh Kd As Ah 2c 3d'), '7枚フルハウス比較');
ok(C.categoryOf(cards('As Ah Kd Qc Js 9h 4d')) === 1, '7枚ワンペア');
ok(C.categoryOf(cards('As Ks Qs Js 2s 3d 4h')) === 5, '7枚フラッシュ');
ok(beats('7s 6s 5s 4s 3s 2d Ah', 'As Ah Ad Ks Kh Qc Jd'), '7枚SF > フルハウス');

// レンジパーサ
const r = C.expandRange('22+, A2s+, KQo');
ok(r.has('AA') && r.has('22') && r.has('A2s') && r.has('AKs') && r.has('KQo') && !r.has('KQs') && !r.has('72o'), 'レンジ展開');
const utg = C.rangePercent(C.OPEN_RANGE_SETS.UTG);
const btn = C.rangePercent(C.OPEN_RANGE_SETS.BTN);
ok(utg > 10 && utg < 22, 'UTGレンジ%妥当: ' + utg.toFixed(1));
ok(btn > 35 && btn < 55, 'BTNレンジ%妥当: ' + btn.toFixed(1));
ok(C.OPEN_RANGE_SETS.BTN.has('A2o') && !C.OPEN_RANGE_SETS.UTG.has('A2o'), 'ポジションで広さが変わる');
ok(C.pushRange('BTN', 5).size > C.pushRange('UTG', 15).size, 'プッシュレンジ: 浅い+後ろが広い');

// オッズ
ok(Math.abs(C.requiredEquity(1500, 500) - 0.25) < 1e-9, '必要勝率 500/(1500+500)=25%');
ok(Math.abs(C.outsToEquity(9, 2) - 0.35) < 0.02, 'フラッシュドロー2枚約35%');
ok(Math.abs(C.outsToEquity(8, 1) - 0.174) < 0.01, '両面ドロー1枚約17%');

// アウツ推定
const fd = C.estimateOuts(cards('As Ks'), cards('Qs 7s 2d'));
ok(fd.outs === 9, 'フラッシュドロー9アウツ: ' + fd.outs);
const oesd = C.estimateOuts(cards('9h 8d'), cards('7s 6c 2d'));
ok(oesd.outs === 8, '両面ストレート8アウツ: ' + oesd.outs);
const gut = C.estimateOuts(cards('9h 8d'), cards('7s 5c 2d'));
ok(gut.outs === 4, 'ガットショット4アウツ: ' + gut.outs);

// 勝率推定（決定的シード風に回数多め）
let seed = 42;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const aaEq = C.estimateEquity(cards('As Ah'), [], 1, 600, rng);
ok(aaEq > 0.78 && aaEq < 0.92, 'AA vs ランダム1人 約85%: ' + aaEq.toFixed(2));
const nutsEq = C.estimateEquity(cards('As Ks'), cards('Qs Js Ts 2d'), 3, 200, rng);
ok(nutsEq > 0.97, 'ロイヤル確定はほぼ100%: ' + nutsEq.toFixed(2));

// 判断評価
ok(C.gradeDecision({ street: 'flop', position: 'BTN', holeClass: 'AKs', pot: 1500, toCall: 500, reqEq: 0.25, estEq: 0.55, action: 'call', outs: 0 }).grade === '○', '評価: 合うコールは○');
ok(C.gradeDecision({ street: 'flop', position: 'BTN', holeClass: '72o', pot: 1500, toCall: 500, reqEq: 0.25, estEq: 0.1, action: 'call', outs: 0 }).grade === '×', '評価: 合わないコールは×');
ok(C.gradeDecision({ street: 'flop', position: 'BTN', holeClass: 'AKs', pot: 1500, toCall: 500, reqEq: 0.25, estEq: 0.55, action: 'fold', outs: 0 }).grade === '×', '評価: 合う場面のフォールドは×');
ok(C.gradeDecision({ street: 'preflop', position: 'UTG', holeClass: 'AA', pot: 150, toCall: 0, reqEq: 0, estEq: 0.85, action: 'raise', inRange: true }).grade === '○', '評価: レンジ内オープン○');
ok(C.gradeDecision({ street: 'preflop', position: 'UTG', holeClass: '72o', pot: 150, toCall: 0, reqEq: 0, estEq: 0.3, action: 'fold', inRange: false }).grade === '○', '評価: レンジ外フォールド○');

// ドリル生成の妥当性（各カテゴリ200問）
for (const cat of C.DRILL_CATEGORIES) {
  let valid = true;
  for (let i = 0; i < 200; i++) {
    const q = C.genDrill(cat.id, rng);
    if (!q.question || !q.explanation) valid = false;
    if (q.choices.length < 3) valid = false;
    if (new Set(q.choices).size !== q.choices.length) valid = false;
    if (q.answerIndex < 0 || q.answerIndex >= q.choices.length) valid = false;
    if (q.choices.some(c => /NaN|undefined/.test(c))) valid = false;
  }
  ok(valid, 'ドリル生成妥当: ' + cat.name);
}

// 場面切り抜き生成の妥当性（各タイプ100問）
for (const t of C.SCENARIO_TYPES) {
  let valid = true;
  for (let i = 0; i < 100; i++) {
    const sc = C.genScenario(t.id, rng);
    if (sc.choices.length !== 3) valid = false;
    if (!sc.history || !sc.position || !sc.metrics.holeClass) valid = false;
    const all = sc.hole.concat(sc.board).map(c => c.r * 4 + c.s);
    if (new Set(all).size !== all.length) valid = false;
    const grades = sc.choices.map(c => C.gradeScenario(sc, c.id));
    if (grades.some(g => !['○','△','×'].includes(g.grade) || !g.optimal || !g.reason)) valid = false;
    if (/NaN|undefined/.test(JSON.stringify(sc.metrics))) valid = false;
  }
  ok(valid, '場面生成妥当: ' + t.name);
}
ok(C.SCENARIO_TYPES.length >= 6, '場面タイプ6種以上');

// 出題条件（形式×ストリート）
for (const street of ['preflop', 'flop', 'turn', 'river']) {
  const pool = C.scenarioTypesFor('mix', street);
  ok(pool.length >= 2 && pool.every(id => C.SCENARIO_TYPES.find(t => t.id === id).street === street),
    'ストリート絞り込み: ' + street + ' (' + pool.join(',') + ')');
}
ok(!C.scenarioTypesFor('ring', 'mix').includes('pushfold'), 'リングではプッシュ判断が出ない');
ok(C.scenarioTypesFor('tourney', 'preflop').includes('pushfold'), 'トナメ・プリフロではプッシュ判断が出る');
for (const t of C.SCENARIO_TYPES) {
  let ringOk = true, tourneyOk = true;
  for (let i = 0; i < 30; i++) {
    const r = C.genScenario(t.id, rng, { format: 'ring' });
    if (r.format !== 'ring' || r.stackBB < 80 || !/リング/.test(r.history)) ringOk = false;
    if (t.id !== 'pushfold' && r.type !== t.id) ringOk = false;
    const tn = C.genScenario(t.id, rng, { format: 'tourney' });
    if (tn.format !== 'tourney' || tn.stackBB > 60 || !/トーナメント/.test(tn.history)) tourneyOk = false;
    if (tn.type !== t.id) tourneyOk = false;
  }
  ok(ringOk, 'リング文脈・深いスタック: ' + t.name);
  ok(tourneyOk, 'トナメ文脈・浅めスタック: ' + t.name);
}
ok(/チップEV/.test(C.gradeScenario(C.genScenario('cbet', rng, { format: 'ring' }), 'check').reason), 'リング解説はEV寄り');
ok(/ICM/.test(C.gradeScenario(C.genScenario('cbet', rng, { format: 'tourney' }), 'check').reason), 'トナメ解説はICM寄り');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
