
// 高さはCSSの100dvh+safe-areaで完結させる (JS補正は空き帯の原因になるため廃止)
'use strict';
const C = window.PokerCore;
const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];
const fmt = n => Math.round(n).toLocaleString('ja-JP');
const pct = x => Math.round(x * 100) + '%';
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

// ---------- 保存（localStorage・プロフィール別） ----------
function profileList() {
  try { return JSON.parse(localStorage.getItem('pokerPWA.profiles')) || [{ id: 'main', name: 'メイン' }]; }
  catch (e) { return [{ id: 'main', name: 'メイン' }]; }
}
function currentProfileId() {
  try { return localStorage.getItem('pokerPWA.currentProfile') || 'main'; } catch (e) { return 'main'; }
}
const store = {
  prefix() { const id = currentProfileId(); return id === 'main' ? 'pokerPWA.' : 'pokerPWA.' + id + '.'; },
  get(key, def) {
    try { const v = localStorage.getItem(this.prefix() + key); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  },
  set(key, val) {
    try { localStorage.setItem(this.prefix() + key, JSON.stringify(val)); } catch (e) { /* 保存不可でも動作継続 */ }
  }
};
function renderProfileBar() {
  const list = profileList();
  const cur = currentProfileId();
  $('#home-profile').innerHTML = `
    <div class="card profile-card">
      <span class="profile-label">プレイヤー</span>
      <select id="profile-select" class="profile-select">
        ${list.map(pr => `<option value="${pr.id}" ${pr.id === cur ? 'selected' : ''}>${esc(pr.name)}</option>`).join('')}
      </select>
      <button class="chip-btn" id="profile-add">＋追加</button>
      ${cur !== 'main' ? '<button class="chip-btn" id="profile-del">削除</button>' : ''}
    </div>`;
  $('#profile-select').addEventListener('change', e => {
    localStorage.setItem('pokerPWA.currentProfile', e.target.value);
    renderHome();
  });
  $('#profile-add').addEventListener('click', () => {
    const name = prompt('プレイヤー名を入力');
    if (!name || !name.trim()) return;
    const list2 = profileList();
    const id = 'p' + Date.now().toString(36);
    list2.push({ id, name: name.trim().slice(0, 12) });
    localStorage.setItem('pokerPWA.profiles', JSON.stringify(list2));
    localStorage.setItem('pokerPWA.currentProfile', id);
    renderHome();
  });
  const del = $('#profile-del');
  if (del) del.addEventListener('click', () => {
    if (!confirm('このプレイヤーのデータを削除しますか？')) return;
    const id = currentProfileId();
    Object.keys(localStorage).filter(k => k.startsWith('pokerPWA.' + id + '.')).forEach(k => localStorage.removeItem(k));
    localStorage.setItem('pokerPWA.profiles', JSON.stringify(profileList().filter(pr => pr.id !== id)));
    localStorage.setItem('pokerPWA.currentProfile', 'main');
    renderHome();
  });
}
const nowStr = () => new Date().toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// ---------- ナビゲーション ----------
let currentTab = 'home';
function showTab(tab) {
  currentTab = tab;
  $$('#tabbar .tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $('#view-home').hidden = tab !== 'home';
  $('#view-study').hidden = tab !== 'study';
  $('#view-records').hidden = tab !== 'records';
  $('#view-training').hidden = tab !== 'training';
  $('#view-game').hidden = tab !== 'play';
  if (tab === 'home') renderHome();
  if (tab === 'study') renderStudy();
  if (tab === 'records') renderRecords();
  if (tab === 'training') { resetGameState(); enterTraining(); }
  if (tab === 'play') enterGameMode(tab);
  document.querySelectorAll('.view,#study-body,#records-body,#game-setup,#view-home').forEach(v => { v.scrollTop = 0; });
  window.scrollTo(0, 0);
}
$$('#tabbar .tab').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
$$('[data-goto]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.goto)));

const RANKS = [
  { name: 'ブロンズ', min: 0 },
  { name: 'シルバー', min: 300 },
  { name: 'ゴールド', min: 700 },
  { name: 'プラチナ', min: 1200 },
  { name: 'レジェンド', min: 2000 }
];
const RANK_POINTS = [100, 60, 30, 0, -20, -40];
function rankState() {
  const now = new Date();
  const season = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  let st = store.get('rank', null);
  if (!st || st.season !== season) {
    const prev = st && st.season !== season ? { season: st.season, points: st.points } : (st ? st.prev : null);
    st = { season, points: 0, games: 0, wins: 0, prev };
    store.set('rank', st);
  }
  return st;
}
function rankTier(points) {
  let t = 0;
  RANKS.forEach((r, i) => { if (points >= r.min) t = i; });
  return t;
}
function startRanked() {
  const st = rankState();
  gameMode = 'play';
  showTab('play');
  startSession('tourney', false, { ranked: true, rankTier: rankTier(st.points) });
  logLine(`ランク戦開始（${RANKS[G.rankTier].name}帯）`);
}
function renderHome() {
  const drills = store.get('drills', []);
  const lessonsDone = store.get('lessonsDone', []);
  const reviews = store.get('reviews', []);
  const totalQ = drills.reduce((a, d) => a + d.total, 0);
  const totalC = drills.reduce((a, d) => a + d.correct, 0);
  $('#home-stats').innerHTML = `
    <div class="stat"><div class="num">${lessonsDone.length}/5</div><div class="lbl">レッスン完了</div></div>
    <div class="stat"><div class="num">${totalQ ? Math.round(totalC / totalQ * 100) + '%' : '—'}</div><div class="lbl">ドリル正答率</div></div>
    <div class="stat"><div class="num">${reviews.length}</div><div class="lbl">振り返りハンド</div></div>`;
  // グレード計算
  const results = store.get('gameResults', []);
  const drillAcc = totalQ ? totalC / totalQ : 0;
  const understand = Math.round(lessonsDone.length / 5 * 40 + drillAcc * 60 * Math.min(1, totalQ / 50));
  const allDec = reviews.flatMap(r => r.decisions || []);
  const scen = store.get('scenarioStats', { total: 0, ok: 0, mid: 0, ng: 0 });
  const judgeN = allDec.length + (scen.total || 0);
  const judgeScore = allDec.reduce((a, d) => a + (d.grade === '○' ? 1 : d.grade === '△' ? 0.5 : 0), 0) + (scen.ok || 0) + (scen.mid || 0) * 0.5;
  const judge = judgeN ? Math.round(judgeScore / judgeN * 100) : 0;
  const wins = results.filter(r => r.net > 0).length;
  const profit = results.reduce((a, r) => a + r.net, 0);
  const battle = results.length ? Math.round(Math.min(100, Math.max(0, wins / results.length * 120 + Math.max(-20, Math.min(20, profit / 500))))) : 0;
  const overall = Math.round(understand * 0.35 + judge * 0.4 + battle * 0.25);
  const grade = overall >= 85 ? 'S' : overall >= 70 ? 'A' : overall >= 55 ? 'B' : overall >= 40 ? 'C' : 'D';
  const bar = (label, v, note) => `<div class="grade-row"><span class="grade-label">${label}</span><div class="grade-bar"><div style="width:${v}%"></div></div><b>${v}</b></div><div class="grade-note">${note}</div>`;
  $('#home-grade').innerHTML = `
    <div class="card grade-card">
      <div class="grade-head"><div class="grade-badge">${grade}</div>
        <div><div class="grade-title">総合グレード ${overall}点</div>
        <div class="note">${results.length}ハンド・収支 ${profit >= 0 ? '+' : ''}${fmt(profit)}・勝ちハンド率 ${results.length ? Math.round(wins / results.length * 100) + '%' : '—'}</div></div>
      </div>
      ${bar('理解度', understand, `レッスン${lessonsDone.length}/5・ドリル正答率${totalQ ? Math.round(drillAcc * 100) + '%' : '—'}（${totalQ}問）`)}
      ${bar('判断力', judge, judgeN ? `○△×評価 ${judgeN}判断の平均（場面切り抜き${scen.total || 0}問含む）` : '練習の場面切り抜きで判断すると測れる')}
      ${bar('実戦力', battle, results.length ? '勝ちハンド率と収支から算出' : '対戦すると測れる')}
    </div>`;
  const rst = rankState();
  const tier = rankTier(rst.points);
  const next = RANKS[tier + 1];
  $('#home-rank').innerHTML = `
    <div class="card grade-card">
      <div class="grade-head"><img class="rank-emblem" src="${window.ASSETS.shield}" alt="">
        <div><div class="grade-title">${RANKS[tier].name}　${rst.points}pt</div>
        <div class="note">${rst.season}シーズン・${rst.games}戦${rst.wins}勝${next ? `・${next.name}まであと${next.min - rst.points}pt` : '・最高ランク'}${rst.prev ? `・前シーズン ${rst.prev.points}pt` : ''}</div></div>
      </div>
      <div class="note">6人トナメ順位でpt変動：1位+100／2位+60／3位+30／4位±0／5位-20／6位-40。上のランクほどCPUが強い。毎月1日に新シーズン。</div>
      <button class="btn btn-primary" id="rank-start" style="width:100%;margin-top:10px">ランク戦を始める</button>
    </div>`;
  $('#rank-start').addEventListener('click', startRanked);
  renderBonus();
}


// ---------- ログインボーナス・所持チップ ----------
const BONUS_TABLE = [1000, 1200, 1500, 2000, 2500, 3000, 5000];
function dateKey(d) {
  const x = d || new Date();
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
function bonusState() {
  return store.get('loginBonus', { lastClaim: '', streak: 0, total: 0, bankroll: 10000 });
}
function bonusInfo() {
  const st = bonusState();
  const today = dateKey();
  const yesterday = dateKey(new Date(Date.now() - 86400000));
  const claimedToday = st.lastClaim === today;
  const nextStreak = claimedToday ? st.streak : (st.lastClaim === yesterday ? st.streak + 1 : 1);
  const amount = BONUS_TABLE[(nextStreak - 1) % 7];
  const tomorrowAmount = BONUS_TABLE[nextStreak % 7];
  return { st, claimedToday, nextStreak, amount, tomorrowAmount };
}
function renderBonus() {
  const el = $('#bonus-card');
  if (!el) return;
  const { st, claimedToday, nextStreak, amount, tomorrowAmount } = bonusInfo();
  el.innerHTML = `
    <div class="bonus-inner">
      <div class="bonus-coin">道</div>
      <div class="bonus-body">
        <div class="bonus-title">所持チップ ${fmt(st.bankroll)}</div>
        <div class="bonus-sub">${claimedToday
          ? `連続ログイン${st.streak}日目・受取済み（明日 +${fmt(tomorrowAmount)}）`
          : `連続ログイン${nextStreak}日目のボーナス`}</div>
      </div>
      <button class="bonus-btn" id="bonus-claim" ${claimedToday ? 'disabled' : ''}>${claimedToday ? '受取済み' : '+' + fmt(amount) + ' 受取る'}</button>
    </div>`;
  const btn = $('#bonus-claim');
  if (btn && !claimedToday) btn.addEventListener('click', claimBonus);
}
function claimBonus() {
  const { st, claimedToday, nextStreak, amount } = bonusInfo();
  if (claimedToday) return;
  st.lastClaim = dateKey();
  st.streak = nextStreak;
  st.total += amount;
  st.bankroll += amount;
  store.set('loginBonus', st);
  renderHome();
  const modal = $('#bonus-modal');
  const dayInCycle = ((nextStreak - 1) % 7) + 1;
  modal.innerHTML = `
    <div class="bonus-sheet">
      <div class="big-coin">道</div>
      <div class="bonus-title">ログインボーナス</div>
      <div class="bonus-amount">+${fmt(amount)}</div>
      <div class="bonus-sub">連続ログイン${nextStreak}日目／所持チップ ${fmt(st.bankroll)}</div>
      <div class="bonus-days">${BONUS_TABLE.map((v, i) =>
        `<div class="bonus-day ${i < dayInCycle ? 'done' : ''}">${i + 1}日</div>`).join('')}</div>
      <button class="btn btn-primary" id="bonus-close">受け取る</button>
    </div>`;
  modal.hidden = false;
  $('#bonus-close').addEventListener('click', () => { modal.hidden = true; });
}

// ---------- 勉強モード ----------
const LESSONS = [
  {
    id: 'odds', title: '必要勝率とポットオッズ', desc: 'コールしていいかは計算で決まる',
    body: `
      <p>コールの判断は「勘」ではなく、<b>必要勝率</b>と自分の<b>推定勝率</b>の比較で決まります。</p>
      <div class="formula">必要勝率 ＝ コール額 ÷（ポット総額＋コール額）</div>
      <p>例：ポット1,000に相手が500ベット（ポットは1,500）。コール500の必要勝率は 500÷2,000＝<b>25%</b>。自分の手が25%以上勝てるならコールは長期的にプラスです。</p>
      <h3>ベットサイズと必要勝率の早見表</h3>
      <table><tr><th>相手のベット</th><th>必要勝率</th></tr>
      <tr><td>ポットの33%</td><td>約20%</td></tr>
      <tr><td>ポットの50%</td><td>約25%</td></tr>
      <tr><td>ポットの75%</td><td>約30%</td></tr>
      <tr><td>ポットと同額</td><td>約33%</td></tr>
      <tr><td>ポットの150%</td><td>約38%</td></tr></table>
      <p>大事なのは、<b>「勝てるかどうか」ではなく「必要勝率を超えているか」</b>。勝率30%しかなくても、必要勝率25%ならコールが正解です。逆に勝率45%でも必要勝率50%ならフォールドが正解。</p>
      <p>ただし推定勝率は相手のレンジ次第で変わります。相手が強いレンジでベットしているほど、自分の勝率は下がります。まずはこの計算を反射でできるようにしましょう。</p>`
  },
  {
    id: 'outs', title: 'アウツと2-4の法則', desc: 'ドローの勝率を暗算する',
    body: `
      <p><b>アウツ</b>とは、引けば勝てそうなカードの枚数です。完成確率は暗算できます。</p>
      <div class="formula">残り1枚（ターンorリバー）：アウツ×2％　／　残り2枚：アウツ×4％</div>
      <table><tr><th>ドロー</th><th>アウツ</th><th>1枚</th><th>2枚</th></tr>
      <tr><td>フラッシュドロー</td><td>9</td><td>約19%</td><td>約35%</td></tr>
      <tr><td>両面ストレートドロー</td><td>8</td><td>約17%</td><td>約32%</td></tr>
      <tr><td>ガットショット</td><td>4</td><td>約9%</td><td>約17%</td></tr>
      <tr><td>オーバーカード2枚</td><td>6</td><td>約13%</td><td>約24%</td></tr></table>
      <p>使い方：フロップでフラッシュドロー（9アウツ）、相手がポットの50%ベット。必要勝率25%に対して、2枚引けるなら約35%でコール可。ただし「次の1枚だけ」の値段として見るなら約19%で不足し、ターンでもう一度ベットされる分（インプライドオッズ／リバースインプライド）まで考える必要があります。</p>
      <p>注意点は<b>汚れたアウツ</b>。引いても相手の方が強いカード（例：相手が上のフラッシュドロー）は数えすぎないこと。</p>`
  },
  {
    id: 'preflop', title: 'プリフロップレンジ', desc: 'ポジションで参加範囲が変わる',
    body: `
      <p>プリフロップは<b>ポジション</b>で参加できる手の範囲（レンジ）が決まります。後ろのポジションほど、相手の行動を見てから決められるため広く参加できます。</p>
      <table><tr><th>ポジション</th><th>オープン目安</th></tr>
      <tr><td>UTG</td><td>約15%</td></tr>
      <tr><td>MP</td><td>約19%</td></tr>
      <tr><td>CO</td><td>約27%</td></tr>
      <tr><td>BTN</td><td>約43%</td></tr>
      <tr><td>SB</td><td>約35%（レイズ中心）</td></tr></table>
      <p>原則は3つ。<b>(1) リンプしない</b>（参加するならレイズして主導権を取る）。<b>(2) 前のポジションでは強い手だけ</b>。<b>(3) BTNでは広くスティール</b>してブラインドを奪う。</p>
      <p>レンジ表タブで13×13の形を眺めて、「ペアは対角線、スーテッドは右上、オフスートは左下」という形のパターンで覚えましょう。完璧な暗記より、境界の手（K9s、A7oなど）が入るかどうかをポジションごとに掴むのが先です。</p>
      <p>相手のオープンへの対応は、3ベット（強い手＋たまにブラフ）とコール（中程度でポジションがある時）に分け、弱い手は降ります。</p>`
  },
  {
    id: 'tournament', title: 'トーナメント：スタック深さとプッシュ/フォールド', desc: 'BB数で戦略が切り替わる',
    body: `
      <p>トーナメントでは<b>残りスタック÷BB（ビッグブラインド）</b>で戦略が変わります。</p>
      <table><tr><th>スタック</th><th>基本戦略</th></tr>
      <tr><td>40BB以上</td><td>キャッシュに近い。ポストフロップで戦える</td></tr>
      <tr><td>20〜40BB</td><td>オープンサイズを小さく、3ベットはオールイン寄り</td></tr>
      <tr><td>10〜20BB</td><td>プッシュ/フォールドが中心になり始める</td></tr>
      <tr><td>10BB以下</td><td>基本はオールインかフォールドの二択</td></tr></table>
      <p>浅いスタックでミニレイズしてフロップで降りるのは最悪手。チップを無駄に減らします。<b>入るなら最後まで、入らないなら降りる</b>を徹底しましょう。</p>
      <h3>ICMの考え方</h3>
      <p>賞金圏が近づくと、チップの価値は「増やす」より「失わない」方が重くなります（ICM）。バブル付近では、必要勝率が通常より高くないとコールできません。逆に、相手が降りやすい状況ではプッシュで圧力をかけられます。</p>
      <p>JOPTのような大会では、序盤はチップを増やす、中盤は浅いスタックの判断を正確に、終盤はICMを意識する、という切り替えがインマネへの鍵です。</p>`
  },
  {
    id: 'gto', title: 'GTO基礎：サイズ・頻度・バリュー/ブラフ', desc: '搾取されないための原理',
    body: `
      <p>GTO（ゲーム理論最適）は「相手がどう対応しても搾取されない均衡戦略」。丸暗記ではなく、原理を掴むのが目的です。</p>
      <h3>1. ベットサイズと守る頻度（MDF）</h3>
      <div class="formula">MDF ＝ ポット ÷（ポット＋ベット）</div>
      <p>ポットの50%ベットに対してはレンジの約67%を守らないと、相手はどんな手でもブラフで利益が出てしまいます。逆に自分がブラフする時は、相手が降りすぎる場面を狙います。</p>
      <h3>2. バリューとブラフの比率</h3>
      <p>リバーでポットと同額をベットするレンジは、バリュー：ブラフ ≒ 2：1 が均衡の目安。ベットが大きいほどブラフを多く混ぜられます。小さいベットはバリュー寄り（薄いバリュー中心）にします。</p>
      <h3>3. 頻度で考える</h3>
      <p>「この手はベットかチェックか」ではなく「この種の手は○%ベットする」と考えます。強い手だけベットすると相手に読まれ、弱い手で降りられ、強い手にだけコールされます。ドローのセミブラフを混ぜるのはこのためです。</p>
      <p>実戦（特にライブの小規模トーナメント）では、相手の癖に合わせる<b>エクスプロイト</b>の方が利益は大きいことが多いです。GTOは「自分の漏れを塞ぐ土台」として使いましょう。</p>`
  }
];

let studyTab = 'lessons';
$$('#study-tabs .seg').forEach(b => b.addEventListener('click', () => {
  studyTab = b.dataset.study;
  const _sv = document.querySelector('#study-body'); if (_sv) _sv.scrollTop = 0;
  $$('#study-tabs .seg').forEach(x => x.classList.toggle('active', x === b));
  renderStudy();
}));

function renderStudy() {
  const body = $('#study-body');
  if (studyTab === 'lessons') renderLessonList(body);
  else if (studyTab === 'drills') renderDrillMenu(body);
  else if (studyTab === 'range') renderRange(body);
  else if (studyTab === 'glossary') renderGlossary(body);
  else renderCalc(body);
}


// ---------- 用語解説 ----------
const GLOSSARY = [
  // ポジション・基本
  ['ポジション', 'UTG（アンダー・ザ・ガン）', 'プリフロップで最初に行動する席。後ろに全員いるので、強い手だけ参加する（目安15%）。'],
  ['ポジション', 'MP（ミドルポジション）', 'UTGの次あたりの席。まだ後ろが多いので参加範囲は狭め（目安19%）。'],
  ['ポジション', 'CO（カットオフ）', 'ボタンの1つ前の席。後ろは3人だけなので、広めにオープンできる（目安27%）。'],
  ['ポジション', 'BTN（ボタン）', '最後に行動できる一番有利な席。広くオープンしてブラインドを奪う（目安43%）。'],
  ['ポジション', 'SB（スモールブラインド）', 'ボタンの次。強制ベットを半分置く。ポストフロップは最初に行動する不利な席。'],
  ['ポジション', 'BB（ビッグブラインド）', '強制ベットを置く席。既にチップを入れている分、安くコールできる場面が多い。'],
  ['ポジション', 'インポジション／アウトオブポジション', '相手より後に行動できる＝インポジション（有利）。先に行動する＝アウトオブポジション（不利）。'],
  // プリフロップ
  ['プリフロップ', 'オープン', 'プリフロップで最初にレイズして参加すること。'],
  ['プリフロップ', 'リンプ', 'コールだけで参加すること。主導権が取れず、基本は避ける。'],
  ['プリフロップ', '3ベット', 'オープンに対するリレイズ。強い手＋たまにブラフで構成する。'],
  ['プリフロップ', '4ベット', '3ベットに対するリレイズ。かなり強いレンジを表す。'],
  ['プリフロップ', 'スクイーズ', 'オープンとコールが入った後に大きく3ベットすること。コーラーの弱さに圧力をかける。'],
  ['プリフロップ', 'アイソレート', 'リンパーをレイズで追い払い、1対1にすること。'],
  ['プリフロップ', 'スティール', '後ろのポジションから広くオープンして、ブラインドを奪いにいくこと。'],
  ['プリフロップ', 'レンジ', '相手が持ちうる手の範囲全体。「この手か」ではなく「範囲全体に対してどうか」で考える。'],
  ['プリフロップ', 'スーテッド／オフスート', '手札2枚が同じスート＝スーテッド（s）、違う＝オフスート（o）。AKs、AKoのように書く。'],
  ['プリフロップ', 'VPIP', '自主的にポットへ参加した割合。参加率の指標。6人卓で20〜30%が目安。'],
  ['プリフロップ', 'PFR', 'プリフロップでレイズした割合。VPIPとの差が大きい＝コール参加が多いサイン。'],
  // ポストフロップ
  ['ポストフロップ', 'Cベット（コンティニュエーションベット）', 'プリフロップでレイズした人が、フロップでも続けてベットすること。'],
  ['ポストフロップ', 'ドンクベット', '前のストリートで受け身だった人が、先にベットすること。'],
  ['ポストフロップ', 'チェックレイズ', 'チェックして相手のベットを誘い、レイズで返すこと。強い手とドローで使う。'],
  ['ポストフロップ', 'バリューベット', '相手の弱い手からコールをもらってチップを増やすためのベット。'],
  ['ポストフロップ', 'ブラフ', '弱い手で相手を降ろすためのベット。'],
  ['ポストフロップ', 'セミブラフ', '今は弱いがドローで強くなりうる手のベット。降ろす＋引く、の2つの勝ち筋がある。'],
  ['ポストフロップ', 'ナッツ', 'そのボードで可能な最強の手。'],
  ['ポストフロップ', 'キッカー', '同じ役同士で勝敗を分ける、役に使われていないカード。Aペア同士なら2枚目の強さで決まる。'],
  ['ポストフロップ', 'セット／トリップス', '手札のペアで作るスリーカード＝セット（見えにくい）。ボードのペアで作る＝トリップス。'],
  ['ポストフロップ', 'ドライ／ウェットなボード', 'ドローが少ないボード＝ドライ（例 K72レインボー）。ドローが多い＝ウェット（例 J♠T♠9♥）。'],
  ['ポストフロップ', 'ブロッカー', '相手の強い手を「持ちにくくする」カード。例：A♠を持っていれば相手のナッツフラッシュは存在しない。'],
  // ドロー・確率
  ['確率・計算', 'アウツ', '引けば勝てそうなカードの枚数。フラッシュドローは9枚、両面ストレートドローは8枚。'],
  ['確率・計算', 'ガットショット', '真ん中1枚で完成するストレートドロー（4アウツ）。例：9-8-6-5で7待ち。'],
  ['確率・計算', 'OESD（両面ストレートドロー）', '両端どちらでも完成するストレートドロー（8アウツ）。例：9-8-7-6でTか5待ち。'],
  ['確率・計算', '必要勝率（ポットオッズ）', 'コールが損益分岐する勝率。コール額÷（ポット＋コール額）。これを超える勝率があればコール可。'],
  ['確率・計算', 'エクイティ（推定勝率）', '今の手が最終的に勝つ確率の見積もり。必要勝率と比較して判断する。'],
  ['確率・計算', 'インプライドオッズ', '引けた後に相手から追加で取れる分まで含めた採算。セットマイニング等で重要。'],
  ['確率・計算', 'SPR', 'ポットに対する残りスタックの比率。小さいほどオールインまで進みやすい。'],
  ['確率・計算', 'MDF（最低防衛頻度）', '相手のブラフを自動で儲けさせないために、最低限コール／レイズすべき割合の目安。'],
  // トーナメント
  ['トーナメント', 'スタック（BB換算）', '残りチップをBBの何倍かで表す。戦略はこの数字で切り替わる（10BB以下はプッシュ/フォールド中心）。'],
  ['トーナメント', 'プッシュ／フォールド', '浅いスタックでオールインかフォールドの二択にすること。'],
  ['トーナメント', 'バブル', '賞金圏に入る直前の段階。あと1人脱落すれば全員インマネ、という緊張感のある局面。'],
  ['トーナメント', 'インマネ', '賞金圏に入ること（in the money）。'],
  ['トーナメント', 'ICM', 'チップ量を賞金の期待値に換算する考え方。終盤は「失うチップ」の方が重くなり、コール範囲が締まる。'],
  ['トーナメント', 'アンティ', '全員が毎ハンド強制的に出すチップ。ポットが大きくなり、参加の価値が上がる。'],
  // GTO・考え方
  ['GTO・考え方', 'GTO', '相手がどう対応しても搾取されない均衡戦略。自分の漏れを塞ぐ土台として使う。'],
  ['GTO・考え方', 'エクスプロイト', '相手の癖（降りすぎ・コールしすぎ等）に合わせて戦略をずらし、利益を取りにいくこと。'],
  ['GTO・考え方', 'ソルバー', 'GTO解を計算するツール。答えの丸暗記ではなく「なぜそうなるか」を読むために使う。'],
  ['GTO・考え方', 'ポラライズ', 'ベットするレンジが「強い手かブラフか」の二極に分かれている状態。大きなベットで起きやすい。'],
  ['GTO・考え方', 'マージド（マージされたレンジ）', '中程度の強さの手まで含むベットレンジ。小さなベットで起きやすい。'],
  ['GTO・考え方', '頻度', '同じ状況でそのアクションを取る割合。GTOではコールとレイズを混ぜる場面が多い。'],
];
const GLOSSARY_CATS = ['すべて', 'ポジション', 'プリフロップ', 'ポストフロップ', '確率・計算', 'トーナメント', 'GTO・考え方'];
function renderGlossary(body) {
  body.innerHTML = `
    <div class="field" style="margin-bottom:10px">
      <input id="gloss-search" type="search" placeholder="用語を検索（例：ICM、3ベット）" autocomplete="off">
    </div>
    <div class="pos-row" id="gloss-cats">
      ${GLOSSARY_CATS.map((c, i) => `<button class="chip-btn ${i === 0 ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}
    </div>
    <div id="gloss-list"></div>`;
  let cat = 'すべて';
  const draw = () => {
    const q = ($('#gloss-search').value || '').trim().toLowerCase();
    const items = GLOSSARY.filter(([c, term, def]) =>
      (cat === 'すべて' || c === cat) &&
      (!q || term.toLowerCase().includes(q) || def.toLowerCase().includes(q)));
    $('#gloss-list').innerHTML = items.length ? items.map(([c, term, def]) => `
      <div class="card" style="padding:12px 14px;margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
          <b style="font-size:16px">${esc(term)}</b><span class="badge">${esc(c)}</span>
        </div>
        <div style="font-size:14px;color:var(--sub);margin-top:4px;line-height:1.55">${esc(def)}</div>
      </div>`).join('')
      : '<p class="note">見つかりませんでした。別の言葉で検索してみてください。</p>';
  };
  $('#gloss-search').addEventListener('input', draw);
  $$('#gloss-cats .chip-btn').forEach(b => b.addEventListener('click', () => {
    cat = b.dataset.cat;
    $$('#gloss-cats .chip-btn').forEach(x => x.classList.toggle('active', x === b));
    draw();
  }));
  draw();
}

function renderLessonList(body) {
  const done = store.get('lessonsDone', []);
  body.innerHTML = '<p class="note" style="margin-bottom:12px">上から順に読むのがおすすめ。読み終わったら完了にしよう。</p>' +
    LESSONS.map((l, i) => `
    <button class="list-item" data-lesson="${l.id}">
      <span class="grow"><span class="t">${i + 1}. ${l.title}</span><br><span class="d">${l.desc}</span></span>
      <span class="badge ${done.includes(l.id) ? 'done' : ''}">${done.includes(l.id) ? '完了' : '未読'}</span>
    </button>`).join('');
  body.querySelectorAll('[data-lesson]').forEach(b =>
    b.addEventListener('click', () => renderLesson(body, b.dataset.lesson)));
}
function renderLesson(body, id) {
  const l = LESSONS.find(x => x.id === id);
  const done = store.get('lessonsDone', []);
  body.innerHTML = `
    <div class="card lesson-body">
      <h2 class="sec">${l.title}</h2>
      ${l.body}
    </div>
    <button class="btn btn-primary" id="lesson-done">${done.includes(id) ? '完了済み ✓' : '読み終わった（完了にする）'}</button>
    <div style="height:10px"></div>
    <button class="btn" id="lesson-back">レッスン一覧に戻る</button>`;
  $('#lesson-done').addEventListener('click', () => {
    const d = store.get('lessonsDone', []);
    if (!d.includes(id)) { d.push(id); store.set('lessonsDone', d); }
    renderLessonList(body);
  });
  $('#lesson-back').addEventListener('click', () => renderLessonList(body));
}

// ---------- ドリル ----------
function renderDrillMenu(body) {
  const drills = store.get('drills', []);
  body.innerHTML = '<p class="note" style="margin-bottom:12px">各10問、毎回ランダム生成。解説つき。</p>' +
    C.DRILL_CATEGORIES.map(cat => {
      const mine = drills.filter(d => d.category === cat.id);
      const best = mine.length ? Math.max(...mine.map(d => d.correct)) : null;
      return `<button class="list-item" data-drill="${cat.id}">
        <span class="grow"><span class="t">${cat.name}ドリル</span><br>
        <span class="d">${mine.length ? `挑戦${mine.length}回・ベスト${best}/10` : 'まだ挑戦なし'}</span></span>
        <span class="mode-arrow">›</span></button>`;
    }).join('');
  body.querySelectorAll('[data-drill]').forEach(b =>
    b.addEventListener('click', () => startDrill(body, b.dataset.drill)));
}
function startDrill(body, category) {
  const questions = Array.from({ length: 10 }, () => C.genDrill(category));
  let idx = 0, correct = 0;
  const catName = C.DRILL_CATEGORIES.find(c => c.id === category).name;
  function show() {
    if (idx >= questions.length) {
      const drills = store.get('drills', []);
      drills.push({ category, correct, total: questions.length, at: nowStr() });
      store.set('drills', drills.slice(-100));
      body.innerHTML = `<div class="card center">
        <div class="q-progress">${catName}ドリル 結果</div>
        <div class="big-score">${correct} / ${questions.length}</div>
        <p>${correct >= 9 ? '完璧に近い。この調子。' : correct >= 7 ? '良い感じ。間違えた問題の解説をもう一度見よう。' : 'レッスンを読み直してから再挑戦しよう。'}</p>
      </div>
      <button class="btn btn-primary" id="drill-again">もう一度（新しい問題）</button>
      <div style="height:10px"></div>
      <button class="btn" id="drill-back">ドリル一覧に戻る</button>`;
      $('#drill-again').addEventListener('click', () => startDrill(body, category));
      $('#drill-back').addEventListener('click', () => renderDrillMenu(body));
      return;
    }
    const q = questions[idx];
    body.innerHTML = `<div class="card">
      <div class="q-progress">${catName}ドリル　${idx + 1} / ${questions.length}問目　正解 ${correct}</div>
      <div class="q-text">${esc(q.question)}</div>
      <div id="choices">${q.choices.map((ch, i) =>
        `<button class="choice" data-i="${i}">${esc(ch)}</button>`).join('')}</div>
      <div id="drill-explain"></div>
    </div>`;
    body.querySelectorAll('.choice').forEach(btn => btn.addEventListener('click', () => {
      const i = Number(btn.dataset.i);
      const isRight = i === q.answerIndex;
      if (isRight) correct++;
      body.querySelectorAll('.choice').forEach((b2, j) => {
        b2.disabled = true;
        if (j === q.answerIndex) b2.classList.add('correct');
        else if (j === i) b2.classList.add('wrong');
      });
      $('#drill-explain').innerHTML = `
        <div class="explain"><b>${isRight ? '正解！' : '不正解'}</b><br>${esc(q.explanation)}</div>
        <button class="btn btn-primary" id="drill-next">${idx + 1 >= questions.length ? '結果を見る' : '次の問題'}</button>`;
      $('#drill-next').addEventListener('click', () => { idx++; show(); });
    }));
  }
  show();
}

// ---------- レンジ表 ----------
function renderRange(body) {
  let pos = 'BTN';
  function draw() {
    const set = C.OPEN_RANGE_SETS[pos];
    let cells = '';
    for (let r = 14; r >= 2; r--) {
      for (let c = 14; c >= 2; c--) {
        let cls;
        if (r === c) cls = C.RANKS[r - 2] + C.RANKS[c - 2];
        else if (r > c) cls = C.RANKS[r - 2] + C.RANKS[c - 2] + 's';
        else cls = C.RANKS[c - 2] + C.RANKS[r - 2] + 'o';
        cells += `<div class="range-cell ${set.has(cls) ? 'in' : ''} ${r === c ? 'pair' : ''}">${cls}</div>`;
      }
    }
    body.innerHTML = `
      <div class="pos-row">${['UTG', 'MP', 'CO', 'BTN', 'SB'].map(p =>
        `<button class="chip-btn ${p === pos ? 'active' : ''}" data-pos="${p}">${p}</button>`).join('')}</div>
      <div class="card">
        <div style="font-size:18px;font-weight:800">${pos} オープンレンジ（目安・約${Math.round(C.rangePercent(set))}%）</div>
        <div class="range-grid">${cells}</div>
        <p class="note">対角線＝ペア、右上＝スーテッド、左下＝オフスート。色付きがレイズでオープンする目安の範囲です。相手やスタックで調整してください。</p>
      </div>`;
    body.querySelectorAll('[data-pos]').forEach(b => b.addEventListener('click', () => { pos = b.dataset.pos; draw(); }));
  }
  draw();
}

// ---------- 計算機 ----------
function renderCalc(body) {
  body.innerHTML = `
    <div class="card">
      <h2 class="sec">ポットオッズ計算機</h2>
      <div class="field"><label>ポット総額（相手のベット込み）</label>
        <input id="calc-pot" type="number" inputmode="numeric" value="1500"></div>
      <div class="field"><label>コール額</label>
        <input id="calc-call" type="number" inputmode="numeric" value="500"></div>
      <div class="calc-result" id="calc-out"></div>
    </div>
    <div class="card">
      <h2 class="sec">アウツ計算機</h2>
      <div class="field"><label>アウツ枚数</label>
        <input id="calc-outs" type="number" inputmode="numeric" value="9"></div>
      <div class="calc-result" id="outs-out"></div>
    </div>`;
  function update() {
    const pot = Number($('#calc-pot').value) || 0;
    const call = Number($('#calc-call').value) || 0;
    const req = C.requiredEquity(pot, call);
    $('#calc-out').innerHTML = call > 0
      ? `必要勝率 <span class="big">${pct(req)}</span><br><span class="note">これ以上の勝率が見込めればコールは長期的にプラス。</span>`
      : '<span class="note">コール額を入れてください。</span>';
    const outs = Math.max(0, Math.min(21, Number($('#calc-outs').value) || 0));
    $('#outs-out').innerHTML =
      `残り1枚で完成 <span class="big">${pct(C.outsToEquity(outs, 1))}</span><br>` +
      `残り2枚で完成 <span class="big">${pct(C.outsToEquity(outs, 2))}</span>`;
  }
  ['calc-pot', 'calc-call', 'calc-outs'].forEach(id => $('#' + id).addEventListener('input', update));
  update();
}

// ---------- 対戦 ----------
const BOT_DEFS = [
  { name: 'タロウ', avatar: 'タ', loose: 1.05, agg: 1.05 },
  { name: 'ハナ', avatar: 'ハ', loose: 0.95, agg: 0.95 },
  { name: 'ゴロー', avatar: 'ゴ', loose: 1.1, agg: 1.1 },
  { name: 'ミキ', avatar: 'ミ', loose: 0.95, agg: 1.0 },
  { name: 'シン', avatar: 'シ', loose: 0.92, agg: 0.95 }
];
const POS_NAMES = ['BTN', 'SB', 'BB', 'UTG', 'MP', 'CO']; // ボタンからの相対
const TOURNEY_LEVELS = [[25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [600, 1200], [800, 1600]];
let G = null; // ゲーム状態
let gameMode = 'training';

function enterGameMode(mode) {
  gameMode = mode;
  if (!G || G.mode !== mode || G.sessionOver) { resetGameState(); renderGameSetup(); }
}
function renderGameSetup() {
  $('#game-table').hidden = true;
  $('#game-result').hidden = true;
  const isTraining = gameMode === 'training';
  $('#game-setup').hidden = false;
  $('#game-setup').innerHTML = `
    <div class="card">
      <h2 class="sec">${isTraining ? 'トレーニング' : 'プレイ'}モード</h2>
      <p>${isTraining
        ? 'ボット5人と6人卓で対戦。学習表示をONにすると、自分の番に必要勝率・推定勝率・アウツが見えます。1ハンドごとに判断へ○△×評価と目安の最適解を解説します。'
        : 'ヒントなしの実戦。終了時に参加率・攻撃性・コール率などの傾向と、大きなミス、次に意識すべき点を総評します。'}</p>
      <div class="field"><label>形式</label>
        <div class="pos-row" id="format-row">
          <button class="chip-btn active" data-format="cash">キャッシュ（50/100）</button>
          <button class="chip-btn" data-format="tourney">ミニトーナメント</button>
        </div>
      </div>
      ${isTraining ? `<div class="toggle-row" style="margin:14px 0">
        <div><b>学習表示</b><div class="note">OFFにすると自力判断→振り返りで答え合わせ</div></div>
        <label class="switch"><input type="checkbox" id="learn-toggle" checked><span class="track"></span></label>
      </div>` : ''}
      <button class="btn btn-primary" id="start-session">対戦スタート（持ち点10,000）</button>
      <p class="note" style="margin-top:10px">※ 評価は簡易モデルの目安です。ソルバーの厳密なGTO解ではありません。</p>
    </div>`;
  let format = 'cash';
  $$('#format-row .chip-btn').forEach(b => b.addEventListener('click', () => {
    format = b.dataset.format;
    $$('#format-row .chip-btn').forEach(x => x.classList.toggle('active', x === b));
  }));
  $('#start-session').addEventListener('click', () => {
    startSession(format, isTraining ? $('#learn-toggle').checked : false);
  });
}

function resetGameState() {
  if (G) { clearTimeout(G.timer); G._botDueAt = 0; G.nextHandAt = 0; }
  G = null;
  $('#game-result').hidden = true;
  $('#game-result').innerHTML = '';
  $('#seats').innerHTML = '';
  $('#board').innerHTML = '';
  $('#hero-area').innerHTML = '';
  $('#action-panel').innerHTML = '';
  $('#learn-panel').hidden = true;
  $('#learn-panel').innerHTML = '';
  $('#game-log').innerHTML = '';
  $('#pot-label').textContent = '';
  const ci = $('#cutin'); if (ci) { ci.hidden = true; ci.onclick = null; }
}
function startSession(format, learnOn, opts) {
  resetGameState();
  G = {
    mode: gameMode, format, learnOn, sessionOver: false,
    players: [{ name: 'あなた', avatar: 'あ', stack: 10000, isHero: true, loose: 1, agg: 1 }]
      .concat(BOT_DEFS.map(b => ({ ...b, stack: 10000, isHero: false }))),
    button: Math.floor(Math.random() * 6),
    handNum: 0, board: [], pot: 0, street: 'preflop',
    decisions: [], sessionDecisions: [], log: [],
    stats: { hands: 0, vpip: 0, pfr: 0, calls: 0, folds: 0, bets: 0, raises: 0, checks: 0, facingBet: 0, startStack: 10000 },
    timer: null, ranked: !!(opts && opts.ranked), rankTier: opts ? opts.rankTier : undefined, cutin: true
  };
  $('#game-setup').hidden = true;
  $('#game-result').hidden = true;
  $('#game-table').hidden = false;
  $('#action-panel').innerHTML = '';
  $('#learn-panel').hidden = true;
  $('#game-log').innerHTML = '';
  showCutin();
}
function showCutin() {
  const label = G.ranked ? 'ランク戦' : (G.mode === 'training' ? '練習' : 'プレイ') + '・' + (G.format === 'tourney' ? 'トナメ' : 'キャッシュ');
  const sub = G.ranked ? RANKS[G.rankTier].name + '帯' : (G.format === 'tourney' ? 'ブラインド上昇あり' : '50/100');
  let el = $('#cutin');
  if (!el) { el = document.createElement('div'); el.id = 'cutin'; document.body.appendChild(el); }
  el.innerHTML = `<div class="cutin-inner"><div class="cutin-mode">${esc(label)}</div><div class="cutin-sub">${esc(sub)}</div><div class="cutin-start">GAME START</div></div>`;
  el.hidden = false;
  const session = G;
  const begin = () => {
    if (G !== session || !G.cutin) return;
    G.cutin = false;
    el.hidden = true;
    el.onclick = null;
    if (G.ranked) logLine(`ランク戦開始（${RANKS[G.rankTier].name}帯）`);
    startHand();
  };
  el.onclick = begin;
  G.timer = setTimeout(begin, 1200);
}
function blinds() {
  if (G.format === 'cash') return [50, 100];
  const level = Math.min(TOURNEY_LEVELS.length - 1, Math.floor((G.handNum - 1) / 6));
  return TOURNEY_LEVELS[level];
}
function activePlayers() { return G.players.filter(p => p.stack > 0 || p.committed > 0); }
function inHand() { return G.players.filter(p => !p.folded); }
function positionOf(seat) {
  // 飛んだ（持ち点0）プレイヤーはポジションから除外する
  if (G.players[seat].stack <= 0 && G.players[seat].committed <= 0) return G.players[seat].bustRank ? G.players[seat].bustRank + '位' : '脱落';
  const aliveOrder = seatOrderFrom(G.button).filter(i => G.players[i].stack > 0 || G.players[i].committed > 0);
  const idx = aliveOrder.indexOf(seat);
  if (idx < 0) return G.players[seat].bustRank ? G.players[seat].bustRank + '位' : '脱落';
  if (aliveOrder.length === 2) return idx === 0 ? 'BTN' : 'BB';
  const names = ['BTN', 'SB', 'BB', 'UTG', 'MP', 'CO'].slice(0, aliveOrder.length);
  // 残り人数が少ない時はUTG側から詰める（例: 5人ならBTN/SB/BB/UTG/CO）
  const full = ['BTN', 'SB', 'BB', 'UTG', 'MP', 'CO'];
  const picked = aliveOrder.length === 6 ? full : full.filter(n => n !== 'MP').slice(0, aliveOrder.length);
  return picked[idx] || names[idx];
}
function logLine(s) {
  G.log.unshift(s);
  G.log = G.log.slice(0, 30);
  $('#game-log').innerHTML = G.log.map(l => `<div>${esc(l).replace(/([♥♦])/g, '<span class="suit-red">$1</span>')}</div>`).join('');
}

function startHand() {
  clearTimeout(G.timer);
  // トーナメント: 脱落処理 / キャッシュ: ボット補充
  G.players.forEach(p => {
    if (p.stack <= 0 && G.format === 'cash' && !p.isHero) p.stack = 10000;
  });
  const alive = G.players.filter(p => p.stack > 0);
  const hero = G.players[0];
  if (hero.stack <= 0) { endSession(G.format === 'tourney' ? '脱落しました' : '持ち点がなくなりました'); return; }
  if (G.format === 'tourney' && alive.length === 1) { endSession('優勝！'); return; }
  G.handNum++;
  G.stats.hands++;
  // ボタンを次の生存者へ
  do { G.button = (G.button + 1) % 6; } while (G.players[G.button].stack <= 0);
  const [sb, bb] = blinds();
  const levelNow = G.format === 'tourney' ? Math.min(TOURNEY_LEVELS.length - 1, Math.floor((G.handNum - 1) / 6)) : 0;
  const blindUp = G.format === 'tourney' && G.level !== undefined && levelNow > G.level;
  G.level = levelNow;
  G.sb = sb; G.bb = bb;
  const deck = C.shuffle(C.newDeck());
  G.deck = deck;
  G.board = [];
  G.pot = 0;
  G.street = 'preflop';
  G.decisions = [];
  G.handOver = false;
  G.pendingCollect = null;
  G.vpipCounted = false; G.pfrCounted = false;
  G.players.forEach(p => {
    p.hole = p.stack > 0 ? [deck.pop(), deck.pop()] : [];
    p.folded = p.stack <= 0;
    p.allin = false;
    p.bet = 0; p.committed = 0; p.acted = false; p.lastAction = '';
  });
  // ブラインド（生存者だけで回す簡易処理）
  const order = seatOrderFrom(G.button); // BTN,SB,BB,UTG...
  const aliveOrder = order.filter(i => G.players[i].stack > 0);
  const sbSeat = alive.length === 2 ? G.button : aliveOrder[1];
  const bbSeat = alive.length === 2 ? aliveOrder[1] : aliveOrder[2];
  postBlind(sbSeat, sb, 'SB');
  postBlind(bbSeat, bb, 'BB');
  G.currentBet = bb;
  G.minRaise = bb;
  G.toAct = nextActor(bbSeat);
  logLine(`--- ハンド${G.handNum}（${sb}/${bb}）あなたは${positionOf(0)} ---`);
  renderGame();
  if (blindUp) showBlindUp(levelNow + 1, sb, bb);
  advance();
}
function seatOrderFrom(button) { return [0, 1, 2, 3, 4, 5].map(i => (button + i) % 6); }
function postBlind(seat, amount, label) {
  const p = G.players[seat];
  const pay = Math.min(amount, p.stack);
  p.stack -= pay; p.bet += pay; p.committed += pay;
  if (p.stack === 0) p.allin = true;
  p.lastAction = label + ' ' + fmt(pay);
}
function needsAction(p) {
  return !p.folded && !p.allin && p.stack > 0 && (!p.acted || p.bet < G.currentBet);
}
function nextActor(fromSeat) {
  for (let i = 1; i <= 6; i++) {
    const seat = (fromSeat + i) % 6;
    if (needsAction(G.players[seat])) return seat;
  }
  return -1;
}
function totalPot() { return G.pot + G.players.reduce((a, p) => a + p.bet, 0); }

function advance() {
  if (G.handOver) return;
  const remaining = inHand();
  if (remaining.length === 1) { finishHand([remaining[0]], '全員フォールド'); return; }
  const actor = G.toAct;
  if (actor === -1 || !needsAction(G.players[actor])) {
    const nxt = nextActor(actor === -1 ? G.button : actor);
    if (nxt === -1) { nextStreet(); return; }
    G.toAct = nxt;
  }
  renderGame();
  const p = G.players[G.toAct];
  if (p.isHero) { renderHeroActions(); return; }
  G._botDueAt = Date.now() + 750;
  G.timer = setTimeout(() => { G._botDueAt = 0; botAct(G.toAct); }, 750);
}

function applyAction(seat, action, raiseTo) {
  const p = G.players[seat];
  const toCall = Math.max(0, G.currentBet - p.bet);
  p.acted = true;
  if (action === 'fold') {
    p.folded = true; p.lastAction = 'フォールド';
    logLine(`${p.name}: フォールド`);
  } else if (action === 'check') {
    p.lastAction = 'チェック';
    logLine(`${p.name}: チェック`);
  } else if (action === 'call') {
    const pay = Math.min(toCall, p.stack);
    p.stack -= pay; p.bet += pay; p.committed += pay;
    if (p.stack === 0) p.allin = true;
    p.lastAction = (p.allin ? 'オールイン ' : 'コール ') + fmt(p.bet);
    logLine(`${p.name}: ${p.lastAction}`);
  } else { // bet / raise / allin
    const target = Math.min(raiseTo, p.bet + p.stack);
    const pay = target - p.bet;
    const raiseSize = target - G.currentBet;
    p.stack -= pay; p.bet = target; p.committed += pay;
    if (p.stack === 0) p.allin = true;
    if (target > G.currentBet) {
      if (raiseSize >= G.minRaise) G.minRaise = raiseSize;
      G.currentBet = target;
      G.players.forEach(q => { if (q !== p && !q.folded && !q.allin) q.acted = q.bet >= G.currentBet ? q.acted : false; });
    }
    p.lastAction = (p.allin ? 'オールイン ' : (toCall > 0 ? 'レイズ ' : 'ベット ')) + fmt(p.bet);
    logLine(`${p.name}: ${p.lastAction}`);
  }
  G.toAct = nextActor(seat);
  advance();
}

function nextStreet() {
  // ベットをポットへ（回収演出つき）
  animateCollectToPot();
  G.players.forEach(p => { G.pot += p.bet; p.bet = 0; p.acted = false; if (!p.folded) p.lastAction = ''; });
  G.currentBet = 0; G.minRaise = G.bb;
  const canAct = inHand().filter(p => !p.allin && p.stack > 0);
  if (G.street === 'river' || canAct.length <= 1 && inHand().length > 1 && G.board.length === 5) {
    showdown(); return;
  }
  if (G.street === 'preflop') { G.street = 'flop'; G.board.push(G.deck.pop(), G.deck.pop(), G.deck.pop()); G.justDealt = 3; }
  else if (G.street === 'flop') { G.street = 'turn'; G.board.push(G.deck.pop()); G.justDealt = 1; }
  else if (G.street === 'turn') { G.street = 'river'; G.board.push(G.deck.pop()); G.justDealt = 1; }
  else { showdown(); return; }
  logLine(`${streetName()} ${G.board.map(C.cardStr).join(' ')}（ポット${fmt(G.pot)}）`);
  renderGame();
  if (canAct.length <= 1) { // 全員オールイン等: ボードを流す
    G.timer = setTimeout(nextStreet, 900);
    return;
  }
  G.toAct = nextActor(G.button);
  advance();
}
function streetName() {
  return { preflop: 'プリフロップ', flop: 'フロップ', turn: 'ターン', river: 'リバー' }[G.street];
}

function showdown() {
  G.pendingCollect = G.players.map((p, seat) => seat).filter(seat => G.players[seat].bet > 0);
  G.players.forEach(p => { G.pot += p.bet; p.bet = 0; });
  // サイドポット計算
  const contenders = inHand();
  const levels = [...new Set(G.players.map(p => p.committed).filter(x => x > 0))].sort((a, b) => a - b);
  let prev = 0;
  const wins = new Map();
  levels.forEach(level => {
    const contributors = G.players.filter(p => p.committed >= level);
    const potPart = (level - prev) * contributors.length;
    prev = level;
    const eligible = contenders.filter(p => p.committed >= level);
    if (!eligible.length || potPart <= 0) return;
    let best = null;
    eligible.forEach(p => {
      const s = C.evaluate(p.hole.concat(G.board));
      if (!best || C.compareScore(s, best) > 0) best = s;
    });
    const winners = eligible.filter(p => C.compareScore(C.evaluate(p.hole.concat(G.board)), best) === 0);
    winners.forEach(w => wins.set(w, (wins.get(w) || 0) + Math.floor(potPart / winners.length)));
  });
  const winnerList = [...wins.keys()];
  const desc = contenders.map(p =>
    `${p.name} ${p.hole.map(C.cardStr).join(' ')}（${C.CATEGORY_NAMES[C.categoryOf(p.hole.concat(G.board))]}）`).join(' / ');
  wins.forEach((amount, p) => { p.stack += amount; });
  logLine('ショーダウン: ' + desc);
  finishHand(winnerList, desc, wins);
}

function finishHand(winners, desc, winsMap) {
  const collectSeats = G.pendingCollect || G.players.map((p, seat) => seat).filter(seat => G.players[seat].bet > 0);
  G.pendingCollect = null;
  const potTotal = totalPot();
  G.handOver = true;
  clearTimeout(G.timer);
  const hero = G.players[0];
  const heroWon = winsMap ? (winsMap.get(hero) || 0) : (winners.includes(hero) ? totalPot() : 0);
  if (!winsMap && winners.includes(hero)) hero.stack += totalPot();
  else if (!winsMap) winners[0].stack += totalPot();
  G.pot = 0;
  G.players.forEach(p => p.bet = 0);
  if (G.format === 'tourney') {
    const aliveCount = G.players.filter(p => p.stack > 0).length;
    const newlyBusted = G.players.filter(p => p.stack <= 0 && !p.bustRank)
      .sort((a, b) => b.committed - a.committed);
    newlyBusted.forEach((p, i) => { p.bustRank = aliveCount + 1 + i; });
    if (aliveCount === 1) {
      const champ = G.players.find(p => p.stack > 0);
      if (champ) champ.bustRank = 1;
    }
    if (G.ranked && G.players[0].bustRank) applyRankedPoints();
  }
  const net = heroWon - hero.committed;
  logLine(winners.includes(hero) ? `あなたが${fmt(heroWon)}獲得` : `${winners.map(w => w.name).join('・')}が獲得`);
  renderGame();
  // 回収→配布の演出中はポット表示を残す（renderGameで0表示になるため）
  const potEl = $('#pot-label');
  if (potEl && potTotal > 0) {
    potEl.textContent = 'ポット ' + fmt(potTotal);
    const handAtFinish = G.handNum;
    setTimeout(() => { if (G.handOver && G.handNum === handAtFinish) potEl.textContent = ''; }, 650);
  }
  if (collectSeats.length) animateCollectToPot(collectSeats);
  animateChipsToWinners(winners, winsMap, potTotal);
  // 記録保存
  const results = store.get('gameResults', []);
  results.push({ mode: G.mode, format: G.format, net, at: nowStr() });
  store.set('gameResults', results.slice(-200));
  if (G.mode === 'training' && G.decisions.length) {
    const reviews = store.get('reviews', []);
    reviews.push({
      at: nowStr(), hole: hero.hole.map(C.cardStr).join(' '),
      board: G.board.map(C.cardStr).join(' '), net,
      decisions: G.decisions
    });
    store.set('reviews', reviews.slice(-50));
  }
  showHandResult(winners, desc, net);
}

function showBlindUp(level, sb, bb) {
  const table = $('#game-table');
  if (!table) return;
  const el = document.createElement('div');
  el.className = 'blind-up';
  el.innerHTML = `<div class="bu-title">ブラインドアップ</div><div class="bu-sub">Lv${level}　${fmt(sb)} / ${fmt(bb)}</div>`;
  table.appendChild(el);
  el.animate([
    { transform: 'translate(-50%,-50%) scale(0.7)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: 0.18 },
    { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
    { transform: 'translate(-50%,-58%) scale(0.96)', opacity: 0 }
  ], { duration: 2300, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
  logLine(`ブラインドアップ Lv${level}（${sb}/${bb}）`);
}

function animateCollectToPot(seats) {
  const table = $('#game-table');
  const potEl = $('#pot-label');
  if (!table || !potEl) return;
  const bettors = (seats || G.players.map((p, seat) => seat).filter(seat => G.players[seat].bet > 0))
    .map(seat => ({ p: G.players[seat], seat }));
  if (!bettors.length) return;
  const tRect = table.getBoundingClientRect();
  const pRect = potEl.getBoundingClientRect();
  const toX = pRect.left + pRect.width / 2 - tRect.left;
  const toY = pRect.top + pRect.height / 2 - tRect.top;
  bettors.forEach(({ seat }, bi) => {
    const seatEl = table.querySelector('.seat.s' + seat);
    if (!seatEl) return;
    const sRect = (seat === 0 ? $('#hero-area') : seatEl).getBoundingClientRect();
    const fromX = sRect.left + sRect.width / 2 - tRect.left;
    const fromY = sRect.top + sRect.height / 2 - tRect.top;
    for (let i = 0; i < 6; i++) {
      const chip = document.createElement('div');
      chip.className = 'fly-chip collect';
      chip.style.left = fromX + 'px';
      chip.style.top = fromY + 'px';
      table.appendChild(chip);
      const jx = (Math.random() - 0.5) * 26, jy = (Math.random() - 0.5) * 14;
      chip.animate([
        { transform: `translate(calc(-50% + ${jx}px), calc(-50% + ${jy}px)) scale(0.9)`, opacity: 1 },
        { transform: `translate(calc(-50% + ${(toX - fromX) * 0.55 + jx * 0.5}px), calc(-50% + ${(toY - fromY) * 0.55 - 18}px)) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${toX - fromX + jx * 0.4}px), calc(-50% + ${toY - fromY + jy * 0.4}px)) scale(0.55)`, opacity: 0 }
      ], { duration: 620, delay: bi * 70 + i * 40, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' })
        .onfinish = () => chip.remove();
    }
  });
}

function animateChipsToWinners(winners, winsMap, potTotal) {
  const table = $('#game-table');
  const potEl = $('#pot-label');
  if (!table || !potEl) return;
  const tRect = table.getBoundingClientRect();
  const pRect = potEl.getBoundingClientRect();
  const fromX = pRect.left + pRect.width / 2 - tRect.left;
  const fromY = pRect.top + pRect.height / 2 - tRect.top;
  winners.forEach((w, wi) => {
    const seatEl = table.querySelector('.seat.s' + G.players.indexOf(w));
    if (!seatEl) return;
    seatEl.classList.add('winner-glow');
    const sRect = (w.isHero ? $('#hero-area') : seatEl).getBoundingClientRect();
    const toX = sRect.left + sRect.width / 2 - tRect.left;
    const toY = sRect.top + 24 - tRect.top;
    const amount = winsMap ? (winsMap.get(w) || 0) : potTotal;
    for (let i = 0; i < 12; i++) {
      const chip = document.createElement('div');
      chip.className = 'fly-chip';
      chip.style.left = fromX + 'px';
      chip.style.top = fromY + 'px';
      table.appendChild(chip);
      const jx = (Math.random() - 0.5) * 36, jy = (Math.random() - 0.5) * 20;
      chip.animate([
        { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0 },
        { transform: `translate(calc(-50% + ${jx * 0.4}px), calc(-50% + ${jy - 26}px)) scale(1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${toX - fromX + jx}px), calc(-50% + ${toY - fromY + jy}px)) scale(0.85)`, opacity: 1, offset: 0.85 },
        { transform: `translate(calc(-50% + ${toX - fromX + jx * 0.5}px), calc(-50% + ${toY - fromY + jy * 0.5}px)) scale(0.5)`, opacity: 0 }
      ], { duration: 950, delay: 550 + wi * 150 + i * 45, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' })
        .onfinish = () => chip.remove();
    }
    if (amount) {
      const label = document.createElement('div');
      label.className = 'win-amount';
      label.textContent = '+' + fmt(amount);
      label.style.left = toX + 'px';
      label.style.top = (toY - 34) + 'px';
      table.appendChild(label);
      label.animate([
        { transform: 'translate(-50%, 6px) scale(0.8)', opacity: 0 },
        { transform: 'translate(-50%, 0) scale(1.1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%, -14px) scale(1)', opacity: 1, offset: 0.8 },
        { transform: 'translate(-50%, -22px)', opacity: 0 }
      ], { duration: 1500, delay: 950 + wi * 150, easing: 'ease-out', fill: 'forwards' })
        .onfinish = () => label.remove();
    }
  });
}

function gradeBadge(g) {
  const cls = g === '○' ? 'grade-ok' : g === '△' ? 'grade-mid' : 'grade-ng';
  return `<span class="grade ${cls}">${g}</span>`;
}
function showHandResult(winners, desc, net) {
  const hero = G.players[0];
  const result = $('#game-result');
  result.hidden = false;
  let reviewHtml = '';
  if (G.mode === 'training') {
    reviewHtml = `<div class="card"><h3 class="sec" style="margin-top:0">このハンドの振り返り（目安）</h3>` +
      (G.decisions.length ? G.decisions.map(d => `
        <div class="review-item">${gradeBadge(d.grade)}
          <div><div class="rt">${esc(d.streetLabel)}・${esc(d.position)} ${esc(d.holeClass)} → ${esc(d.actionLabel)}</div>
          <div class="ro">目安の最適解：${esc(d.optimal)}</div>
          <div class="rd">${esc(d.reason)}</div></div>
        </div>`).join('') : '<p class="note">このハンドでは判断がありませんでした。</p>') +
      `<p class="note">※ 簡易モデルによる目安の評価です。ソルバーの厳密なGTO解ではありません。</p></div>`;
  }
  const heroBust = hero.stack <= 0;
  const tourneyWin = G.format === 'tourney' && G.players.filter(p => p.stack > 0).length === 1 && !heroBust;
  if (G.mode === 'play' && !heroBust && !tourneyWin) {
    result.hidden = true;
    logLine(`${winners.includes(hero) ? 'あなたの勝ち' : winners.map(w => w.name).join('・') + 'の勝ち'}（${net >= 0 ? '+' : ''}${fmt(net)}）${desc}`);
    G.nextHandAt = Date.now() + 2600;
    G.timer = setTimeout(() => { if (!G.sessionOver && G.handOver) startHand(); }, 2600);
    return;
  }
  result.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true">
      <div class="modal-body">
        <div class="card center">
          <div class="result-hero">
            <div>${winners.includes(hero) ? 'あなたの勝ち' : esc(winners.map(w => w.name).join('・')) + ' の勝ち'}</div>
            <div class="rh-num">${net >= 0 ? '+' : ''}${fmt(net)}</div>
            <div class="note">${esc(desc)}</div>
          </div>
        </div>
        ${reviewHtml}
      </div>
      <div class="modal-foot">
        ${heroBust || tourneyWin
          ? `<button class="btn btn-primary" id="to-summary">総評を見る</button>`
          : `<button class="btn btn-primary" id="next-hand">次のハンドへ</button>
             <button class="btn" id="to-summary">ここで終了して総評を見る</button>`}
      </div>
    </div>`;
  const next = $('#next-hand');
  if (next) next.addEventListener('click', () => { result.hidden = true; startHand(); });
  $('#to-summary').addEventListener('click', () => endSession(tourneyWin ? '優勝！' : heroBust ? '持ち点がなくなりました' : 'セッション終了'));
  const mb = result.querySelector('.modal-body'); if (mb) mb.scrollTop = 0;
}

// 次ハンド自動開始の見張り（タイマーが止まっても進める）
function watchdogTick() {
  if (typeof G === 'undefined' || !G || G.sessionOver || G.cutin) return;
  if (G.mode === 'play' && G.handOver && G.nextHandAt && Date.now() >= G.nextHandAt) {
    G.nextHandAt = 0; startHand(); return;
  }
  if (!G.handOver && G._botDueAt && Date.now() >= G._botDueAt + 1500) {
    G._botDueAt = 0;
    const p = G.players[G.toAct];
    if (p && !p.isHero && needsAction(p)) botAct(G.toAct);
    else advance();
  }
}
setInterval(watchdogTick, 600);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) watchdogTick();
});

function applyRankedPoints() {
  if (!G.ranked || G.rankApplied) return G.rankResult || null;
  const alive = G.players.filter(p => p.stack > 0).length;
  const placement = G.players[0].bustRank || (G.players[0].stack > 0 ? alive : alive + 1);
  const delta = RANK_POINTS[Math.min(5, placement - 1)];
  const st = rankState();
  const before = rankTier(st.points);
  st.points = Math.max(0, st.points + delta);
  st.games++; if (placement === 1) st.wins++;
  store.set('rank', st);
  G.rankApplied = true;
  G.rankResult = { placement, delta, points: st.points, before, after: rankTier(st.points) };
  return G.rankResult;
}
function endSession(title) {
  clearTimeout(G.timer);
  G.sessionOver = true;
  let rankLine = '';
  if (G.ranked) {
    const r = applyRankedPoints();
    if (r) rankLine = `<div class="result-hero"><div class="rh-num">${r.placement}位　${r.delta >= 0 ? '+' : ''}${r.delta}pt</div>
      <div class="note">${RANKS[r.after].name} ${r.points}pt${r.after > r.before ? '　ランクアップ！' : r.after < r.before ? '　ランクダウン…' : ''}</div></div>`;
  }
  const s = G.stats;
  const hero = G.players[0];
  const profit = hero.stack - s.startStack;
  const vpip = s.hands ? s.vpip / s.hands : 0;
  const pfr = s.hands ? s.pfr / s.hands : 0;
  const aggression = (s.bets + s.raises) / Math.max(1, s.calls);
  const callRate = s.facingBet ? s.calls / s.facingBet : 0;
  const mistakes = G.sessionDecisions.filter(d => d.grade === '×');
  const points = [];
  if (vpip > 0.42) points.push('参加率が高めです。特に前のポジションではレンジを締めましょう（UTGは約15%目安）。');
  if (vpip < 0.18 && s.hands >= 10) points.push('参加率が低めです。BTN・COではもっと広くオープンしてブラインドを奪いましょう。');
  if (pfr < vpip * 0.5 && s.vpip >= 5) points.push('コール参加が多くレイズが少なめです。入るならレイズで主導権を取る意識を。');
  if (aggression < 0.8 && s.calls >= 5) points.push('受け身寄りです。強い手とドローではベット／レイズで圧力をかけましょう。');
  if (callRate > 0.55 && s.facingBet >= 8) points.push('ベットへのコールが多めです。必要勝率と推定勝率を比べて、合わない場面は降りましょう。');
  if (mistakes.length >= 3) points.push(`大きなミス（×評価）が${mistakes.length}回ありました。練習の場面切り抜きで必要勝率を計算しながら復習しましょう。`);
  if (!points.length) points.push('大きな崩れはありません。この調子で、迷ったハンドを振り返り履歴で見直しましょう。');
  if (!G.bankrollApplied) {
    G.bankrollApplied = true;
    const bst = bonusState();
    bst.bankroll = Math.max(0, bst.bankroll + profit);
    store.set('loginBonus', bst);
  }
  const summaries = store.get('playSummaries', []);
  summaries.push({ mode: G.mode, format: G.format, hands: s.hands, profit, at: nowStr() });
  store.set('playSummaries', summaries.slice(-50));
  const result = $('#game-result');
  result.hidden = false;
  result.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true">
    <div class="modal-body">
    <div class="card">
      <h2 class="sec center">${esc(title)}</h2>${rankLine}
      <div class="result-hero"><div class="rh-num">${profit >= 0 ? '+' : ''}${fmt(profit)}</div>
      <div class="note">${s.hands}ハンド／最終持ち点 ${fmt(hero.stack)}／所持チップ ${fmt(bonusState().bankroll)}</div></div>
      <h3 class="sec">傾向</h3>
      <div class="record-row"><span>参加率（VPIP）</span><b>${pct(vpip)}</b></div>
      <div class="record-row"><span>プリフロップレイズ率</span><b>${pct(pfr)}</b></div>
      <div class="record-row"><span>攻撃性（ベット+レイズ）÷コール</span><b>${aggression.toFixed(1)}</b></div>
      <div class="record-row"><span>ベットへのコール率</span><b>${pct(callRate)}</b></div>
      <h3 class="sec">大きなミス（×評価 ${mistakes.length}回）</h3>
      ${mistakes.length ? mistakes.slice(0, 5).map(d => `
        <div class="review-item">${gradeBadge('×')}<div>
          <div class="rt">${esc(d.streetLabel)}・${esc(d.position)} ${esc(d.holeClass)} → ${esc(d.actionLabel)}</div>
          <div class="ro">目安の最適解：${esc(d.optimal)}</div>
          <div class="rd">${esc(d.reason)}</div></div></div>`).join('')
        : '<p class="note">大きなミスはありませんでした。</p>'}
      <h3 class="sec">次に意識すべき点</h3>
      <ul class="tight">${points.slice(0, 3).map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      <p class="note">※ 簡易モデルによる目安の評価です。ソルバーの厳密なGTO解ではありません。</p>
    </div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-primary" id="again-session">もう一度対戦する</button>
      <button class="btn" id="back-home">ホームに戻る</button>
    </div>
    </div>`;
  $('#again-session').addEventListener('click', () => { resetGameState(); renderGameSetup(); });
  $('#back-home').addEventListener('click', () => { resetGameState(); showTab('home'); });
}

// ---------- ボット ----------
function botEquity(p) {
  if (G.street === 'preflop') return C.preflopStrength(p.hole);
  const cat = C.categoryOf(p.hole.concat(G.board));
  const outs = C.estimateOuts(p.hole, G.board).outs;
  const base = [0.18, 0.42, 0.62, 0.74, 0.82, 0.86, 0.93, 0.97, 0.99][cat];
  return Math.min(0.99, base + outs * 0.012);
}
function botAct(seat) {
  if (G.handOver || G.toAct !== seat) return;
  const p = G.players[seat];
  const toCall = Math.max(0, G.currentBet - p.bet);
  const pot = totalPot();
  const opponents = Math.max(1, inHand().filter(q => q !== p).length);
  // 多人数では勝率を割り引く（GTO近似）
  const rawEq = botEquity(p);
  const skill = G.ranked ? G.rankTier : 2;
  const noise = [0.16, 0.10, 0.04, 0.02, 0.01][skill];
  const eq = Math.pow(rawEq, Math.sqrt(opponents)) + (Math.random() - 0.5) * 2 * noise;
  const pos = positionOf(seat);
  const cls = C.handClass(p.hole[0], p.hole[1]);
  const maxRaiseTo = p.bet + p.stack;
  const raiseTo = target => applyAction(seat, 'raise', Math.min(maxRaiseTo, Math.max(G.currentBet + G.minRaise, Math.round(target / 25) * 25)));

  if (G.street === 'preflop' && G.currentBet <= G.bb && toCall <= G.bb) {
    const inRange = (C.OPEN_RANGE_SETS[pos] || C.OPEN_RANGE_SETS.BTN).has(cls);
    if ((inRange || (skill <= 1 && Math.random() < 0.3)) && Math.random() < 0.9) raiseTo(G.bb * 2.5);
    else if (toCall === 0) applyAction(seat, 'check');
    else applyAction(seat, 'fold');
    return;
  }
  if (G.street === 'preflop' && toCall > 0) {
    // レイズに直面：3ベットはプレミアム中心＋少量ブラフ、コールはレンジ内のみ
    const premium = ['AA', 'KK', 'QQ', 'JJ', 'AKs', 'AKo'].includes(cls);
    const bluff3 = ['A5s', 'A4s', 'KQs', 'QJs', 'JTs'].includes(cls);
    const inRange = (C.OPEN_RANGE_SETS[pos] || C.OPEN_RANGE_SETS.BTN).has(cls);
    if (premium && Math.random() < 0.85) raiseTo(G.currentBet * 3);
    else if (bluff3 && Math.random() < [0.05, 0.1, 0.18, 0.25, 0.3][skill]) raiseTo(G.currentBet * 3);
    else if ((inRange || skill === 0) && eq > [0.3, 0.36, 0.42, 0.45, 0.47][skill]) applyAction(seat, 'call');
    else applyAction(seat, 'fold');
    return;
  }
  if (toCall > 0) {
    const req = C.requiredEquity(pot, toCall);
    const outs = C.estimateOuts(p.hole, G.board).outs;
    // レイズは強いバリュー＋強いドローのブラフのみ
    if (eq > 0.78 && Math.random() < 0.75) raiseTo(G.currentBet + (pot + toCall) * 0.75);
    else if (outs >= 9 && Math.random() < 0.15) raiseTo(G.currentBet + (pot + toCall) * 0.75);
    // コールは必要勝率を満たすとき（MDF近似で少しだけ緩める）
    else if (eq >= req * [0.7, 0.85, 0.95, 1.0, 1.02][skill]) applyAction(seat, 'call');
    else applyAction(seat, 'fold');
    return;
  }
  // ベットに直面していない：バリュー中心、ブラフはドロー持ちのみ少量
  const outs = C.estimateOuts(p.hole, G.board).outs;
  const bluff = outs >= 6 && Math.random() < [0.2, 0.16, 0.12, 0.14, 0.16][skill];
  if (eq > 0.68 || bluff) {
    const frac = eq > 0.8 ? 0.75 : 0.33;
    const size = Math.min(maxRaiseTo, Math.max(G.bb, Math.round(pot * frac / 25) * 25));
    applyAction(seat, 'bet', size);
  } else applyAction(seat, 'check');
}

// ---------- ヒーローのアクション ----------
function heroSnapshot() {
  const hero = G.players[0];
  const toCall = Math.max(0, G.currentBet - hero.bet);
  const pot = totalPot();
  const opponents = Math.max(1, inHand().filter(p => !p.isHero).length);
  const estEq = C.estimateEquity(hero.hole, G.board, opponents, 250);
  const outsInfo = C.estimateOuts(hero.hole, G.board);
  const pos = positionOf(0);
  const cls = C.handClass(hero.hole[0], hero.hole[1]);
  return {
    street: G.street, streetLabel: streetName(), position: pos, holeClass: cls,
    pot, toCall, reqEq: C.requiredEquity(pot, toCall), estEq,
    outs: outsInfo.outs, outsNotes: outsInfo.notes,
    inRange: (C.OPEN_RANGE_SETS[pos] || C.OPEN_RANGE_SETS.BTN).has(cls),
    stackBB: Math.round(hero.stack / G.bb)
  };
}
function renderHeroActions() {
  const hero = G.players[0];
  const snap = heroSnapshot();
  G.currentSnap = snap;
  // 学習パネル
  const panel = $('#learn-panel');
  if (G.mode === 'training' && G.learnOn) {
    panel.hidden = false;
    panel.innerHTML = `
      <div class="lp-title">${snap.position}・${snap.holeClass}・${snap.stackBB}BB${snap.toCall > 0 ? '・コール' + fmt(snap.toCall) : ''}</div>
      <div class="learn-grid">
        <div class="learn-item"><div class="lv">${snap.toCall > 0 ? pct(snap.reqEq) : '—'}</div><div class="ll">必要勝率</div></div>
        <div class="learn-item"><div class="lv">${pct(snap.estEq)}</div><div class="ll">推定勝率</div></div>
        <div class="learn-item"><div class="lv">${snap.outs}枚</div><div class="ll">アウツ</div></div>
        <div class="learn-item"><div class="lv">${snap.inRange ? 'レンジ内' : 'レンジ外'}</div><div class="ll">レンジ判定</div></div>
      </div>
      ${snap.outsNotes.length ? `<div class="learn-notes">${esc(snap.outsNotes.join('、'))}</div>` : ''}`;
  } else if (G.mode === 'training') {
    panel.hidden = false;
    panel.innerHTML = `<div class="lp-title">学習表示OFF</div>
      <div class="learn-notes">自力で判断しよう。答え合わせはハンド終了後の振り返りで。</div>`;
  } else panel.hidden = true;

  const toCall = snap.toCall;
  const minRaiseTo = Math.min(hero.bet + hero.stack, G.currentBet + G.minRaise);
  const maxRaiseTo = hero.bet + hero.stack;
  const canRaise = maxRaiseTo > G.currentBet;
  const multAmt = m => Math.max(minRaiseTo, Math.min(maxRaiseTo, Math.round((G.currentBet > 0 ? G.currentBet : blinds()[1]) * m / 25) * 25));
  const isPre = G.street === 'preflop';
  const potAmt = f => Math.max(minRaiseTo, Math.min(maxRaiseTo, Math.round((G.currentBet + (snap.pot + toCall) * f) / 25) * 25));
  $('#action-panel').innerHTML = `
    <div class="fan">
      ${canRaise ? (isPre
        ? [2, 2.5, 3].map((m, i) => `<button class="fan-mult fm${i}" data-mult="${m}">×${m}<br>${fmt(multAmt(m))}</button>`).join('')
        : [0.33, 0.5, 0.75].map((f, i) => `<button class="fan-mult fm${i}" data-pot="${f}">${Math.round(f * 100)}%<br>${fmt(potAmt(f))}</button>`).join('')) : ''}
      <div class="fan-main">
        ${toCall > 0 ? `<button class="fan-half fan-fold" id="act-fold">FOLD<br><small>フォールド</small></button>` : ''}
        ${toCall === 0
          ? `<button class="fan-half fan-call" id="act-check">CHECK<br><small>チェック</small></button>`
          : `<button class="fan-half fan-call" id="act-call">CALL<br><small>コール ${fmt(Math.min(toCall, hero.stack))}</small></button>`}
      </div>
      ${canRaise ? `<button class="fan-raise" id="act-raise-open">∧<br>${toCall > 0 ? 'レイズ' : 'ベット'}</button>` : ''}
      <div class="fan-confirm" id="raise-box" hidden>
        <div class="raise-track-wrap"><div class="raise-track"><div class="raise-fill" id="raise-fill"></div><div class="raise-thumb" id="raise-thumb"></div></div><div class="raise-track-labels"><span>オールイン</span><span>最小</span></div></div>
        <div class="raise-amount" id="raise-amount"></div>
        <div class="btn-row">
          <button class="btn btn-primary" id="act-raise-go">確定</button>
          <button class="btn" id="act-raise-back">戻る</button>
          <button class="btn" id="act-allin" style="background:linear-gradient(180deg,#c62f3b,#9c2230);color:#fff">オールイン</button>
        </div>
      </div>
    </div>`;
  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  let raiseAmt = Math.max(minRaiseTo, Math.min(maxRaiseTo, window._raiseAmt || minRaiseTo));
  const showAmt = () => {
    window._raiseAmt = raiseAmt;
    const el = $('#raise-amount');
    if (el) el.textContent = raiseAmt >= maxRaiseTo ? fmt(raiseAmt) + ' オールイン' : fmt(raiseAmt);
    const pctFill = maxRaiseTo > minRaiseTo ? (raiseAmt - minRaiseTo) / (maxRaiseTo - minRaiseTo) * 100 : 100;
    const fill = $('#raise-fill'); if (fill) fill.style.height = pctFill + '%';
    const thumb = $('#raise-thumb'); if (thumb) thumb.style.bottom = `calc(${pctFill}% - 11px)`;
  };
  bind('#act-fold', () => heroAct('fold'));
  bind('#act-check', () => heroAct('check'));
  bind('#act-call', () => heroAct('call'));
  bind('#act-raise-go', () => heroAct(toCall > 0 ? 'raise' : 'bet', raiseAmt));
  bind('#act-raise-back', () => { $('#raise-box').hidden = true; });
  const track = $('.raise-track');
  if (track) {
    const fromY = e => {
      const r = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
      raiseAmt = Math.max(minRaiseTo, Math.min(maxRaiseTo, Math.round((minRaiseTo + (maxRaiseTo - minRaiseTo) * ratio) / 25) * 25));
      showAmt();
    };
    let tracking = false;
    track.addEventListener('pointerdown', e => { tracking = true; track.setPointerCapture(e.pointerId); fromY(e); e.preventDefault(); });
    track.addEventListener('pointermove', e => { if (tracking) fromY(e); });
    track.addEventListener('pointerup', () => { tracking = false; });
    track.addEventListener('pointercancel', () => { tracking = false; });
  }
  bind('#act-allin', () => heroAct('allin', maxRaiseTo));
  $$('#action-panel [data-mult]').forEach(b => b.addEventListener('click', () => {
    heroAct(toCall > 0 ? 'raise' : 'bet', multAmt(Number(b.dataset.mult)));
  }));
  $$('#action-panel [data-pot]').forEach(b => b.addEventListener('click', () => {
    heroAct(toCall > 0 ? 'raise' : 'bet', potAmt(Number(b.dataset.pot)));
  }));
  const handle = $('#act-raise-open');
  if (handle) {
    let startY = null, startAmt = minRaiseTo, moved = false;
    handle.addEventListener('pointerdown', e => {
      startY = e.clientY; startAmt = raiseAmt; moved = false;
      handle.setPointerCapture(e.pointerId);
      $('#raise-box').hidden = false; showAmt();
      e.preventDefault();
    });
    handle.addEventListener('pointermove', e => {
      if (startY === null) return;
      const dy = startY - e.clientY;
      if (Math.abs(dy) > 4) moved = true;
      const range = maxRaiseTo - minRaiseTo;
      raiseAmt = Math.max(minRaiseTo, Math.min(maxRaiseTo, Math.round((startAmt + range * dy / 320) / 25) * 25));
      showAmt();
    });
    const endDrag = () => { startY = null; };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
  }
}
function heroAct(action, raiseTo) {
  const snap = G.currentSnap || heroSnapshot();
  const graded = C.gradeDecision({ ...snap, action });
  const labels = { fold: 'フォールド', check: 'チェック', call: 'コール', bet: 'ベット', raise: 'レイズ', allin: 'オールイン' };
  const record = { ...snap, action, actionLabel: labels[action] + (raiseTo ? ' ' + fmt(raiseTo) : ''), ...graded };
  G.decisions.push(record);
  G.sessionDecisions.push(record);
  // 統計
  const s = G.stats;
  if (snap.toCall > 0) s.facingBet++;
  if (action === 'call') s.calls++;
  if (action === 'fold') s.folds++;
  if (action === 'check') s.checks++;
  if (action === 'bet') s.bets++;
  if (action === 'raise' || action === 'allin') s.raises++;
  if (G.street === 'preflop') {
    if (['call', 'raise', 'allin'].includes(action) && !G.vpipCounted) { s.vpip++; G.vpipCounted = true; }
    if (['raise', 'allin'].includes(action) && !G.pfrCounted) { s.pfr++; G.pfrCounted = true; }
  }
  $('#action-panel').innerHTML = '';
  $('#learn-panel').hidden = true;
  applyAction(0, action === 'allin' ? 'raise' : action, raiseTo);
}

// ---------- 描画 ----------
function cardHtml(c, small) {
  if (!c) return `<div class="pcard ${small ? 'small' : ''} empty"></div>`;
  const red = c.s === 1 || c.s === 2;
  return `<div class="pcard ${small ? 'small' : ''} ${red ? 'red' : ''}"${red ? ' style="color:#d32f2f"' : ''}><span>${C.RANKS[c.r - 2]}</span><span class="suit">${C.SUITS[c.s]}</span></div>`;
}
const SEAT_POS = [[14, 84], [11, 57], [15, 31], [50, 11], [85, 31], [89, 57]];
function renderGame() {
  if (!G) return;
  const [sb, bb] = blinds();
  $('#game-info').innerHTML = `
    <span class="game-menu-wrap"><button id="game-menu-btn" aria-label="メニュー">⋮</button>
      <span class="game-menu" id="game-menu" hidden>
        <button id="gm-exit">退出して総評を見る</button>
        ${G.mode === 'training' ? `<button id="gm-learn">学習表示 ${G.learnOn ? 'OFF' : 'ON'}にする</button>` : ''}
        <button id="gm-home">ホームに戻る</button>
      </span>
    </span>
    <span>${G.mode === 'training' ? '練習' : 'プレイ'}${G.format === 'tourney' ? '・トナメ' : ''}</span>
    <span class="gold">ハンド${G.handNum}　${sb}/${bb}${G.format === 'tourney' ? `　Lv${Math.min(TOURNEY_LEVELS.length, Math.floor((G.handNum - 1) / 6) + 1)}${Math.floor((G.handNum - 1) / 6) < TOURNEY_LEVELS.length - 1 ? `（あと${6 - ((G.handNum - 1) % 6)}ハンド）` : '（最終）'}` : ''}</span>`;
  const gmBtn = $('#game-menu-btn');
  if (gmBtn) gmBtn.addEventListener('click', () => { $('#game-menu').hidden = !$('#game-menu').hidden; });
  const gmExit = $('#gm-exit');
  if (gmExit) gmExit.addEventListener('click', () => endSession('セッション終了'));
  const gmLearn = $('#gm-learn');
  if (gmLearn) gmLearn.addEventListener('click', () => { G.learnOn = !G.learnOn; renderGame(); });
  const gmHome = $('#gm-home');
  if (gmHome) gmHome.addEventListener('click', () => { resetGameState(); showTab('home'); });
  $('#pot-label').textContent = totalPot() > 0 ? 'ポット ' + fmt(totalPot()) : '';
  $('#street-label').textContent = G.handOver ? '' : streetName();
  // ボードは差分だけ更新（既存カードを描き直すと変わったように見えるため）
  const boardEl = $('#board');
  if (boardEl.children.length !== 5) {
    boardEl.innerHTML = [0, 1, 2, 3, 4].map(() => '<div class="pcard empty"></div>').join('');
    G._boardCards = [null, null, null, null, null];
  }
  const dealtFrom = G.board.length - (G.justDealt || 0);
  for (let i = 0; i < 5; i++) {
    const sig = G.board[i] ? C.cardStr(G.board[i]) + '@' + G.handNum : 'empty@' + G.handNum;
    if (G._boardCards[i] === sig) continue;
    G._boardCards[i] = sig;
    let html = cardHtml(G.board[i]);
    if (G.board[i] && i >= dealtFrom && G.justDealt) {
      const delay = `animation-delay:${(i - dealtFrom) * 380}ms`;
      html = html.replace('class="pcard', 'class="pcard deal-in');
      html = html.includes('style="') ? html.replace('style="', `style="${delay};`) : html.replace('><span>', ` style="${delay}"><span>`);
    }
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    boardEl.replaceChild(tmp.firstChild, boardEl.children[i]);
  }
  G.justDealt = 0;
  $('#seats').innerHTML = G.players.map((p, seat) => {
    const [x, y] = SEAT_POS[seat];
    const showCards = !p.isHero && p.hole.length && !p.folded;
    const reveal = G.handOver && showCards;
    return `<div class="seat s${seat} ${p.isHero ? 'hero-seat' : ''} ${p.folded ? 'folded' : ''} ${G.toAct === seat && !G.handOver ? 'acting' : ''}"
      style="left:${x}%;top:${y}%">
      <div class="scards">${showCards
        ? (reveal ? p.hole.map(c => cardHtml(c, true)).join('') : '<div class="pcard small back"></div><div class="pcard small back"></div>')
        : ''}</div>
      <div class="avatar"><img src="${window.ASSETS[['hero','tarou','hana','goro','miki','shin'][seat]]}" alt=""></div>
      <div class="sname">${esc(p.name)}<span class="spos">${positionOf(seat)}</span></div>
      <div class="sstack">${fmt(p.stack)}</div>
      ${p.bet > 0 ? `<div class="chip-stack">${'<span></span>'.repeat(Math.min(6, 1 + Math.floor(p.bet / Math.max(1, G.bb))))}</div><div class="sbet">${fmt(p.bet)}</div>` : (p.lastAction ? `<div class="sbet">${esc(p.lastAction)}</div>` : '')}
    </div>`;
  }).join('');
  const hero = G.players[0];
  const made = hero.hole.length && G.board.length >= 3 && !hero.folded
    ? C.CATEGORY_NAMES[C.categoryOf(hero.hole.concat(G.board))] : '';
  $('#hero-area').innerHTML = `
    <div id="hero-cards">${hero.hole.map(c => cardHtml(c)).join('')}</div>
    <div id="hero-meta">
      <div class="hm-name">あなた（${positionOf(0)}）${hero.folded ? '・フォールド済み' : ''}</div>
      <div class="hm-stack">${fmt(hero.stack)}</div>
      <div class="hm-hand">${hero.hole.length ? C.handClass(hero.hole[0], hero.hole[1]) : ''}${made ? '・現在 ' + made : ''}</div>
    </div>`;
  if (G.toAct !== 0 || G.handOver) {
    $('#action-panel').innerHTML = G.handOver ? '' :
      `<div class="center note" style="padding:14px">${esc(G.players[G.toAct] ? G.players[G.toAct].name : '')} の番…</div>`;
    if (G.mode !== 'training' || G.handOver) $('#learn-panel').hidden = true;
  }
}


// ---------- 練習（場面切り抜き） ----------
let T = null; // {types:[], idx, sc, answered, results:[], format, street}
function scenarioStats() {
  return store.get('scenarioStats', { total: 0, ok: 0, mid: 0, ng: 0, byType: {} });
}
const SCEN_FORMATS = [
  { id: 'ring', label: 'リング', sub: '100BB前後・EV' },
  { id: 'tourney', label: 'トナメ', sub: '浅め・ICM意識' },
  { id: 'mix', label: 'ミックス', sub: '両方まぜる' }
];
const SCEN_STREETS = [
  { id: 'preflop', label: 'プリフロップ' },
  { id: 'flop', label: 'フロップ' },
  { id: 'turn', label: 'ターン' },
  { id: 'river', label: 'リバー' },
  { id: 'mix', label: 'ミックス' }
];
function scenarioPrefs() {
  const p = store.get('scenarioPrefs', { format: 'mix', street: 'mix' });
  if (!SCEN_FORMATS.some(f => f.id === p.format)) p.format = 'mix';
  if (!SCEN_STREETS.some(s => s.id === p.street)) p.street = 'mix';
  return p;
}
function enterTraining() {
  if (!T) renderScenarioSetup();
  else renderScenario();
}
function renderScenarioSetup() {
  T = null;
  const prefs = scenarioPrefs();
  const st = scenarioStats();
  const optBtn = (group, o) => `<button class="scen-opt ${prefs[group] === o.id ? 'active' : ''}" data-scen-${group}="${o.id}">${o.label}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`;
  $('#training-body').innerHTML = `
    <div class="card scen-setup">
      <h2 class="sec">練習（場面切り抜き）</h2>
      <p>対戦ではなく、判断が分かれる場面だけを1問ずつ切り抜いて出題します。選んだ瞬間に○△×評価と、必要勝率・推定勝率・アウツ・レンジ判定の解説が出ます。1セッション10問です。</p>
      <div class="field"><label>形式</label>
        <div class="scen-opt-grid scen-opt-grid-3">${SCEN_FORMATS.map(o => optBtn('format', o)).join('')}</div>
      </div>
      <div class="field"><label>ストリート</label>
        <div class="scen-opt-grid scen-opt-grid-3">${SCEN_STREETS.map(o => optBtn('street', o)).join('')}</div>
      </div>
      ${st.total ? `<div class="record-row"><span>通算</span><b>${st.total}問</b><span class="sub">○${st.ok}・△${st.mid}・×${st.ng}</span></div>` : ''}
      <button class="btn btn-primary" id="scen-start" style="width:100%">10問スタート</button>
      <p class="note" style="margin-top:10px">※ 評価は簡易モデルの目安です。ソルバーの厳密なGTO解ではありません。</p>
    </div>`;
  const bind = group => $$(`#training-body [data-scen-${group}]`).forEach(b => b.addEventListener('click', () => {
    prefs[group] = b.dataset['scen' + group[0].toUpperCase() + group.slice(1)];
    store.set('scenarioPrefs', prefs);
    $$(`#training-body [data-scen-${group}]`).forEach(x => x.classList.toggle('active', x === b));
  }));
  bind('format'); bind('street');
  $('#scen-start').addEventListener('click', () => startScenarioSession(prefs));
  $('#view-training').scrollTop = 0;
}
function startScenarioSession(prefs) {
  prefs = prefs || scenarioPrefs();
  store.set('scenarioPrefs', prefs);
  const pool = C.scenarioTypesFor(prefs.format, prefs.street);
  // プールを繰り返しシャッフルして10問（同じタイプの連続は避ける）
  const types = [];
  while (types.length < 10) {
    for (const id of C.shuffle(pool.slice())) {
      if (types.length >= 10) break;
      if (types[types.length - 1] === id && pool.length > 1) continue;
      types.push(id);
    }
  }
  T = { types, idx: 0, sc: null, answered: null, results: [], format: prefs.format, street: prefs.street };
  nextScenario();
}
function nextScenario() {
  T.sc = C.genScenario(T.types[T.idx], null, { format: T.format });
  T.answered = null;
  renderScenario();
}
function quitTraining() {
  renderScenarioSetup();
}
function renderScenario() {
  const sc = T.sc, m = sc.metrics;
  const boardHtml = [0, 1, 2, 3, 4].map(i => cardHtml(sc.board[i])).join('');
  const villainAvatar = { 'タロウ': 'tarou', 'ハナ': 'hana', 'ゴロー': 'goro', 'ミキ': 'miki', 'シン': 'shin' }[sc.villain];
  const choiceBtn = c => {
    const cls = c.action === 'fold' ? 'scen-fold' : (c.action === 'call' || c.action === 'check') ? 'scen-call' : 'scen-raise';
    let mark = '';
    if (T.answered) {
      const g = C.gradeScenario(sc, c.id).grade;
      mark = `<span class="scen-mark">${gradeBadge(g)}</span>`;
    }
    return `<button class="scen-choice ${cls} ${T.answered && T.answered.choiceId === c.id ? 'chosen' : ''}" data-choice="${c.id}" ${T.answered ? 'disabled' : ''}>
      ${mark}<span class="scen-choice-label">${esc(c.label)}</span>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</button>`;
  };
  let answerHtml = '';
  if (T.answered) {
    const a = T.answered;
    answerHtml = `
    <div class="card scen-answer" id="scen-answer">
      <div class="scen-answer-head">${gradeBadge(a.grade)}<div>
        <div class="rt">${a.grade === '○' ? 'いい判断' : a.grade === '△' ? '許容範囲（目安では次点）' : '見直したい判断'}</div>
        <div class="ro">目安の最適解：${esc(a.optimal)}</div></div></div>
      <div class="learn-grid">
        <div class="learn-item"><div class="lv">${sc.toCall > 0 ? pct(m.reqEq) : '—'}</div><div class="ll">必要勝率</div></div>
        <div class="learn-item"><div class="lv">${pct(m.estEq)}</div><div class="ll">推定勝率</div></div>
        <div class="learn-item"><div class="lv">${m.outs}枚</div><div class="ll">アウツ</div></div>
        <div class="learn-item"><div class="lv">${m.inRange ? 'レンジ内' : 'レンジ外'}</div><div class="ll">レンジ判定</div></div>
      </div>
      <p class="scen-reason">${esc(a.reason)}</p>
      <p class="note">※ レンジ表・必要勝率・推定勝率による簡易モデルの目安です。ソルバーの厳密なGTO解ではありません。</p>
      <button class="btn btn-primary" id="scen-next" style="width:100%">${T.idx >= 9 ? '結果を見る' : '次の問題へ'}</button>
    </div>`;
  }
  $('#training-body').innerHTML = `
    <div class="scen-head">
      <span class="game-menu-wrap"><button id="scen-menu-btn" aria-label="メニュー">⋮</button>
        <span class="game-menu" id="scen-menu" hidden>
          <button id="scen-quit">条件を変える</button>
          <button id="scen-home">ホームに戻る</button>
        </span></span>
      <span class="scen-title">練習・${esc(SCEN_FORMATS.find(f => f.id === T.format).label)}／${esc(SCEN_STREETS.find(s => s.id === T.street).label)}</span>
      <span class="scen-count">${T.idx + 1} / 10問</span>
    </div>
    <div class="scen-progress"><div style="width:${(T.idx + (T.answered ? 1 : 0)) * 10}%"></div></div>
    <div class="card scen-history" data-scen-type="${sc.type}" data-scen-street="${sc.street}" data-scen-format="${sc.format}" data-scen-stackbb="${sc.stackBB}">
      <span class="scen-type">${esc(sc.typeName)}</span><span class="scen-street">${esc(sc.formatLabel)}</span><span class="scen-street">${esc(sc.streetLabel)}</span>
      <p>${esc(sc.history)}</p>
    </div>
    <div class="scen-table">
      <div class="scen-villain">
        <div class="avatar"><img src="${window.ASSETS[villainAvatar]}" alt=""></div>
        <div class="sname">${esc(sc.villain)}</div>
        ${sc.toCall > 0 ? `<div class="sbet">ベット ${fmt(sc.toCall)}</div>` : ''}
      </div>
      <div class="scen-board-area">
        <div class="scen-pot">ポット ${fmt(sc.pot)}${sc.toCall > 0 ? `・コール ${fmt(sc.toCall)}` : ''}</div>
        <div class="scen-board">${boardHtml}</div>
      </div>
      <div class="scen-hero">
        <div class="scen-hero-cards">${sc.hole.map(c => cardHtml(c)).join('')}</div>
        <div class="scen-hero-meta">
          <div class="hm-name">あなた（${sc.position}）</div>
          <div class="hm-stack">${fmt(sc.stack)}<small>（${sc.stackBB}BB）</small></div>
          <div class="hm-hand">${m.holeClass}${m.made ? '・現在 ' + m.made : ''}</div>
        </div>
      </div>
    </div>
    <div class="scen-choices">${sc.choices.map(choiceBtn).join('')}</div>
    ${answerHtml}`;
  $('#scen-menu-btn').addEventListener('click', () => { $('#scen-menu').hidden = !$('#scen-menu').hidden; });
  $('#scen-quit').addEventListener('click', quitTraining);
  $('#scen-home').addEventListener('click', () => { T = null; showTab('home'); });
  $$('#training-body [data-choice]').forEach(b => b.addEventListener('click', () => answerScenario(b.dataset.choice)));
  const next = $('#scen-next');
  if (next) next.addEventListener('click', () => {
    if (T.idx >= 9) finishScenarioSession();
    else { T.idx++; nextScenario(); $('#view-training').scrollTop = 0; }
  });
  if (T.answered) {
    const el = $('#scen-answer');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}
function answerScenario(choiceId) {
  if (T.answered) return;
  const sc = T.sc;
  const graded = C.gradeScenario(sc, choiceId);
  T.answered = { choiceId, ...graded };
  T.results.push({ type: sc.type, typeName: sc.typeName, grade: graded.grade });
  // 成績は回答のたびに即保存（途中で閉じても残る）
  const st = scenarioStats();
  st.total++;
  if (graded.grade === '○') st.ok++; else if (graded.grade === '△') st.mid++; else st.ng++;
  const bt = st.byType[sc.type] || { n: 0, score: 0 };
  bt.n++; bt.score += graded.grade === '○' ? 1 : graded.grade === '△' ? 0.5 : 0;
  st.byType[sc.type] = bt;
  store.set('scenarioStats', st);
  renderScenario();
}
function finishScenarioSession() {
  const res = T.results;
  const ok = res.filter(r => r.grade === '○').length;
  const mid = res.filter(r => r.grade === '△').length;
  const ng = res.filter(r => r.grade === '×').length;
  const byType = {};
  res.forEach(r => {
    const b = byType[r.typeName] || { n: 0, score: 0 };
    b.n++; b.score += r.grade === '○' ? 1 : r.grade === '△' ? 0.5 : 0;
    byType[r.typeName] = b;
  });
  const weak = Object.entries(byType).filter(([, b]) => b.score / b.n < 1)
    .sort((a, b) => a[1].score / a[1].n - b[1].score / b[1].n);
  const sessions = store.get('scenarioSessions', []);
  sessions.push({ at: nowStr(), ok, mid, ng });
  store.set('scenarioSessions', sessions.slice(-50));
  T = null;
  $('#training-body').innerHTML = `
    <div class="card center">
      <h2 class="sec">10問おわり</h2>
      <div class="result-hero"><div class="rh-num">○ ${ok} / 10</div>
      <div class="note">○${ok}・△${mid}・×${ng}（○率 ${ok * 10}%）</div></div>
      ${weak.length ? `<h3 class="sec" style="text-align:left">弱かった場面</h3>` +
        weak.map(([name, b]) => `<div class="record-row"><span>${esc(name)}</span><b>${b.n}問中スコア${b.score}</b></div>`).join('') +
        `<p class="note" style="text-align:left">次はこの場面タイプで、必要勝率と推定勝率の差を先に計算してから選んでみよう。</p>`
        : '<p>全問○。この調子でプレイ／ランク戦でも同じ判断を。</p>'}
      <button class="btn btn-primary" id="scen-again" style="width:100%;margin-top:12px">同じ条件でもう10問</button>
      <button class="btn" id="scen-change" style="width:100%;margin-top:8px">条件を変える</button>
      <button class="btn" id="scen-back-home" style="width:100%;margin-top:8px">ホームに戻る</button>
      <p class="note" style="margin-top:10px">成績はホームの「判断力」に反映されています。</p>
    </div>`;
  $('#scen-again').addEventListener('click', () => startScenarioSession());
  $('#scen-change').addEventListener('click', renderScenarioSetup);
  $('#scen-back-home').addEventListener('click', () => showTab('home'));
  $('#view-training').scrollTop = 0;
}

// ---------- 記録 ----------
function renderRecords() {
  const drills = store.get('drills', []);
  const done = store.get('lessonsDone', []);
  const reviews = store.get('reviews', []).slice().reverse();
  const summaries = store.get('playSummaries', []).slice().reverse();
  const results = store.get('gameResults', []);
  const totalNet = results.reduce((a, r) => a + r.net, 0);
  const drillRows = C.DRILL_CATEGORIES.map(cat => {
    const mine = drills.filter(d => d.category === cat.id);
    if (!mine.length) return `<div class="record-row"><span>${cat.name}</span><span class="sub">未挑戦</span></div>`;
    const acc = Math.round(mine.reduce((a, d) => a + d.correct, 0) / mine.reduce((a, d) => a + d.total, 0) * 100);
    return `<div class="record-row"><span>${cat.name}</span><b>正答率${acc}%</b><span class="sub">${mine.length}回・ベスト${Math.max(...mine.map(d => d.correct))}/10</span></div>`;
  }).join('');
  $('#records-body').innerHTML = `
    <div class="card">
      <h2 class="sec">学習の記録</h2>
      <div class="record-row"><span>レッスン完了</span><b>${done.length} / 5</b></div>
      ${drillRows}
    </div>
    <div class="card">
      <h2 class="sec">対戦の記録</h2>
      <div class="record-row"><span>通算ハンド</span><b>${results.length}</b></div>
      <div class="record-row"><span>通算収支（チップ）</span><b>${totalNet >= 0 ? '+' : ''}${fmt(totalNet)}</b></div>
      ${summaries.slice(0, 8).map(s => `
        <div class="record-row"><span>${s.mode === 'training' ? 'トレーニング' : 'プレイ'}・${s.format === 'cash' ? 'キャッシュ' : 'トーナメント'} ${s.hands}ハンド</span>
        <b>${s.profit >= 0 ? '+' : ''}${fmt(s.profit)}</b><span class="sub">${esc(s.at)}</span></div>`).join('')}
    </div>
    <div class="card">
      <h2 class="sec">練習の記録（場面切り抜き）</h2>
      ${(() => { const st = store.get('scenarioStats', { total: 0, ok: 0, mid: 0, ng: 0, byType: {} });
        if (!st.total) return '<p class="note">まだ記録がありません。練習タブで場面切り抜きに答えると、ここに残ります。</p>';
        const rows = C.SCENARIO_TYPES.map(t => { const b = (st.byType || {})[t.id];
          return b ? `<div class="record-row"><span>${t.name}</span><b>${Math.round(b.score / b.n * 100)}点</b><span class="sub">${b.n}問</span></div>` : ''; }).join('');
        return `<div class="record-row"><span>通算</span><b>${st.total}問</b><span class="sub">○${st.ok}・△${st.mid}・×${st.ng}</span></div>` + rows; })()}
    </div>
    <div class="card">
      <h2 class="sec">振り返り履歴（旧トレーニング対戦）</h2>
      ${reviews.length ? reviews.slice(0, 10).map(r => `
        <div class="record-row"><span>${esc(r.hole)}${r.board ? ' ／ ' + esc(r.board) : ''}</span>
        <b>${r.net >= 0 ? '+' : ''}${fmt(r.net)}</b><span class="sub">${esc(r.at)}</span></div>
        ${r.decisions.map(d => `<div class="review-item">${gradeBadge(d.grade)}<div>
          <div class="rt">${esc(d.streetLabel)}・${esc(d.position)} ${esc(d.holeClass)} → ${esc(d.actionLabel)}</div>
          <div class="ro">目安の最適解：${esc(d.optimal)}</div>
          <div class="rd">${esc(d.reason)}</div></div></div>`).join('')}`).join('')
        : '<p class="note">旧形式の振り返りはありません。</p>'}
    </div>
    <div class="card">
      <h2 class="sec">データ</h2>
      <p class="note">戦績・ランク・所持チップ・学習記録を全部消して、最初から始めます。</p>
      <button class="btn" id="reset-data" style="border-color:#b03a3a;color:#ff9a9a">データをリセットする</button>
    </div>`;
  const rb = $('#reset-data');
  if (rb) rb.addEventListener('click', async () => {
    if (!confirm('戦績・ランク・所持チップ・学習記録を全部消して最初から始めます。よろしいですか？')) return;
    Object.keys(localStorage).filter(k => k.startsWith('pokerPWA')).forEach(k => localStorage.removeItem(k));
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (e) { /* キャッシュ削除失敗でもデータは消えている */ }
    location.reload();
  });
}

// ---------- 起動 ----------
renderHome();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!sessionStorage.getItem('swReloaded')) { sessionStorage.setItem('swReloaded','1'); location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { /* オフライン対応なしでも動作 */ });
  });
}

var _ht=document.getElementById('hero-trophy'); if(_ht&&window.ASSETS) _ht.src=window.ASSETS.trophy;
