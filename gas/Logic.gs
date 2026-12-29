// ===== 純粋な関数だけ（GASでもNodeでも動く。外部サービスは呼ばない） =====
// 契約書に差し込む値の作り方・入力チェック・和暦・金額表示をここに集める。

var COMPANY_TEL = '0800-123-4150';

// 現地（その場）署名ができる最低日数：契約日から作業開始日までの差（日）。
// クーリングオフ8日間（書面受領日を1日目と数える）に作業が重ならないための基準。
// 行政書士の確認で「9」にする場合はここだけ変える（画面・GASの両方に効く）。
var ONSITE_MIN_DAYS = 8;

var WORK_KEYS = ['遺品整理', '家財整理', '特殊清掃', '消臭・除菌', '空き家片付け', 'ゴミ屋敷清掃', 'その他'];
var PAY_KEYS = { '現金': '支払現金', '振込': '支払振込', '分割': '支払分割' };
var INST_MIN = 2, INST_MAX = 10; // 分割払いの回数
var HOW_KEYS = ['現金', '振込'];
var DELIVER_KEYS = { 'LINE': '受取LINE', 'メール': '受取メール', '紙': '受取紙' };

// ひな形ドキュメントに書く「差し込みの印」の一覧。ひな形の点検（checkTemplate）もこれを使う。
var PLACEHOLDERS = [
  '《契約番号》', '《契約日》',
  '《甲住所》', '《甲氏名》', '《甲電話》', '《甲メール》', '《乙電話》', '《乙担当者》',
  '《その他内容》', '《作業範囲》', '《作業場所》', '《作業開始日》', '《作業終了日》', '《鍵返却日》',
  '《作業費》', '《買取額》', '《合計》', '《振込期限日数》',
  '《分割条項》', '《支払注記》', '《探してほしい品物》', '《備考》', '《承諾メール》',
  '《甲署名日》', '《乙署名日》',
  '《チェック:立会あり》', '《チェック:立会なし》', '《チェック:鍵あり》', '《チェック:鍵なし》',
  '《チェック:支払現金》', '《チェック:支払振込》',
  '《チェック:受取LINE》', '《チェック:受取メール》', '《チェック:受取紙》'
].concat(WORK_KEYS.map(function (k) { return '《チェック:' + k + '》'; }));

// "2026-11-01" → {y,m,d}（読めなければ null）
function parseYmd(s) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim());
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

// "2026-11-01" → "令和8年11月1日"（令和元年＝2019年）
function wareki(s) {
  var p = parseYmd(s);
  if (!p) return '';
  var yr = p.y - 2018;
  return '令和' + (yr === 1 ? '元' : yr) + '年' + p.m + '月' + p.d + '日';
}

// 250000 → "250,000"
function yen(n) {
  n = Math.floor(Number(n) || 0);
  var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (n < 0 ? '-' : '') + s;
}

function calcTotal(fee, buy) {
  return (Math.floor(Number(fee) || 0)) - (Math.floor(Number(buy) || 0));
}

// 月フォルダ名の先頭部分 "2026年11月"（税理士のフォルダは月が2桁）
function monthPrefix(s) {
  var p = parseYmd(s);
  if (!p) return '';
  return p.y + '年' + ('0' + p.m).slice(-2) + '月';
}

// 契約番号＝現場写真アプリの案件番号（YY-NNNN、例 26-0152）。再契約のときは末尾に -2 など
var CASE_NO_RE = /^\d{2}-\d{4}(-\d{1,2})?$/;
// 全角数字・全角ハイフン・前後の空白をそろえる（iPadで貼り付けたときの揺れ対策）
function normalizeCaseNo(s) {
  return String(s == null ? '' : s).trim()
    .replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
    .replace(/[‐－―ー−‒–—]/g, '-').replace(/\s+/g, '');
}

// 契約日→作業開始日の日数差（どちらか読めなければ null）
function daysUntilWork(contractDate, dateFrom) {
  var a = parseYmd(contractDate), b = parseYmd(dateFrom);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
}
// その場で署名してよいか（作業開始日が近いときは遠隔署名のみ）
function onsiteAllowed(contractDate, dateFrom) {
  var n = daysUntilWork(contractDate, dateFrom);
  return n !== null && n >= ONSITE_MIN_DAYS;
}

// Googleドキュメントを文字（HTML）に変換すると《印》の途中にタグが挟まることがある。
// 《 と 》 の間のタグ・数値文字参照を取り除き、印を1つの文字列に戻す（確認画面の差し込み用）
function normalizeTemplateHtml(html) {
  html = String(html || '').replace(/&#12298;/g, '《').replace(/&#12299;/g, '》').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); });
  return html.replace(/《((?:<[^>]*>|[^《》<])*)》/g, function (m, inner) { return '《' + inner.replace(/<[^>]*>/g, '').replace(/\s+/g, '') + '》'; });
}

// お支払い方法の種類。以前の「2回払い」のデータは分割払い（2回）として扱う
function payKind(d) { return d && d.payMethod === '2回' ? '分割' : (d ? d.payMethod : ''); }
// 分割払いの各回 [{amount, date, how}]（分割でなければ []）。以前の「2回払い」の項目も読み替える
function installments(d) {
  if (!d) return [];
  if (d.payMethod === '2回') {
    var first = Math.floor(Number(d.payFirstAmount)) || 0;
    return [{ amount: first, date: d.payFirstDate, how: d.payFirstHow }, { amount: calcTotal(d.fee, d.buy) - first, date: d.payRestDate, how: d.payRestHow }];
  }
  if (d.payMethod !== '分割' || !Array.isArray(d.inst)) return [];
  return d.inst.map(function (x) { x = x || {}; return { amount: x.amount, date: x.date, how: x.how }; });
}

// 分割の自動割り振り。1回目は任意の金額（空なら全回を均等）。
// 残り（作業費 − 1回目）を残りの回数で均等に割る。割り切れるときはそのまま、割り切れないときは千円単位に切り下げて端数を最終回へ。買取額は最終回から引く。
// 戻り値：各回の金額（長さ n）。合計は必ず 作業費 − 買取額 になる
function splitInstallments(fee, buy, n, first) {
  fee = Math.floor(Number(fee)) || 0; buy = Math.floor(Number(buy)) || 0; n = Math.floor(Number(n)) || 0;
  if (n < 2) return [];
  var share = function (amount, k) { var q = Math.floor(amount / k); return (amount % k === 0 || q < 1000) ? q : Math.floor(q / 1000) * 1000; };
  var f = (first === '' || first == null) ? share(fee, n) : (Math.floor(Number(first)) || 0);
  var q = share(fee - f, n - 1);
  var out = [f];
  for (var i = 1; i < n - 1; i++) out.push(q);
  out.push(fee - f - q * (n - 2) - buy);
  return out;
}

function isInt_(v) { return /^-?\d+$/.test(String(v).trim()); }

// 入力チェック。問題がなければ []、あれば日本語のメッセージの配列
function validateContract(d, opts) {
  d = d || {}; opts = opts || {};
  var e = [];
  var need = function (key, label) { if (!String(d[key] || '').trim()) e.push(label + 'を入力してください'); };
  var no = normalizeCaseNo(d.contractNo);
  if (!no) e.push('契約番号（写真アプリの案件番号）を入力してください');
  else if (!CASE_NO_RE.test(no)) e.push('契約番号は写真アプリの案件番号の形（例 26-0152）で入力してください');
  if (!parseYmd(d.contractDate)) e.push('契約日を入力してください');
  // 遠隔署名ではお客様ご自身がリンク先で入力するので、スタッフ側では空でよい（opts.skipCustomer）
  if (!opts.skipCustomer) {
    need('custAddress', 'お客様のご住所');
    need('custName', 'お客様のお名前');
    need('custTel', 'お客様の電話番号');
  }
  need('staff', 'GOEN担当者');
  var works = Array.isArray(d.works) ? d.works : [];
  if (!works.length) e.push('作業内容を1つ以上選んでください');
  if (works.indexOf('その他') >= 0 && !String(d.worksOther || '').trim()) e.push('作業内容「その他」の内容を入力してください');
  need('scope', '作業の範囲');
  need('place', '作業場所');
  var f = parseYmd(d.dateFrom), t = parseYmd(d.dateTo);
  if (!f) e.push('作業予定日（開始日）を入力してください');
  if (!t) e.push('作業予定日（終了日）を入力してください');
  if (f && t && (t.y * 10000 + t.m * 100 + t.d) < (f.y * 10000 + f.m * 100 + f.d)) e.push('作業の終了日が開始日より前になっています');
  if (d.attend !== 'あり' && d.attend !== 'なし') e.push('立ち会いの有無を選んでください');
  if (d.keyKeep !== 'あり' && d.keyKeep !== 'なし') e.push('鍵のお預かりの有無を選んでください');
  if (d.keyKeep === 'あり' && !parseYmd(d.keyReturn)) e.push('鍵の返却日を入力してください');
  if (!isInt_(d.fee) || Number(d.fee) < 0) e.push('作業費を数字で入力してください');
  if (!isInt_(d.buy) || Number(d.buy) < 0) e.push('買取額を数字で入力してください（なければ0）');
  var pm = payKind(d);
  if (!PAY_KEYS[pm]) e.push('お支払い方法を選んでください');
  if (pm === '振込' && !(isInt_(d.payDays) && Number(d.payDays) > 0)) e.push('振込の期限（日数）を入力してください');
  if (pm === '分割') {
    var ins = installments(d), total = calcTotal(d.fee, d.buy), sum = 0, prev = 0, amountsOk = true;
    if (ins.length < INST_MIN || ins.length > INST_MAX) e.push('分割払いの回数は' + INST_MIN + '〜' + INST_MAX + '回で選んでください');
    ins.forEach(function (x, i) {
      var n = (i + 1) + '回目';
      if (!isInt_(x.amount) || Number(x.amount) <= 0) { e.push(n + 'の金額を数字で入力してください'); amountsOk = false; } else sum += Number(x.amount);
      var p = parseYmd(x.date);
      if (!p) e.push(n + 'の期日を入力してください');
      else { var v = p.y * 10000 + p.m * 100 + p.d; if (prev && v <= prev) e.push(n + 'の期日は前の回より後の日にしてください'); prev = v; }
      if (HOW_KEYS.indexOf(x.how) < 0) e.push(n + 'のお支払い方法（現金／振込）を選んでください');
    });
    if (amountsOk && ins.length && sum !== total) e.push('各回の金額の合計（' + yen(sum) + '円）が、合計お支払い額（' + yen(total) + '円）と合っていません');
  }
  if (opts.skipDeliver) return e;
  if (!DELIVER_KEYS[d.deliver]) e.push('控えの受け取り方法を選んでください');
  if (d.deliver === 'メール' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.custEmail || '').trim())) e.push('メールで送るにはお客様のメールアドレスが必要です');
  return e;
}

// 差し込みの印 → 実際の文字。signedYmd="2026-11-01", signedHm="14:05"（サーバー時刻）
function buildReplaceMap(d, signedYmd, signedHm) {
  var clean = function (v) { return String(v == null ? '' : v).trim().replace(/\$/g, '＄'); };
  var or = function (v) { v = clean(v); return v ? v : '—'; };
  var works = Array.isArray(d.works) ? d.works : [];
  var check = function (on) { return on ? '☑' : '☐'; };
  var signed = wareki(signedYmd) + ' ' + clean(signedHm);
  var ins = installments(d);
  var m = {
    '《契約番号》': normalizeCaseNo(d.contractNo),
    '《契約日》': wareki(d.contractDate),
    '《甲住所》': clean(d.custAddress),
    '《甲氏名》': clean(d.custName),
    '《甲電話》': clean(d.custTel),
    '《甲メール》': or(d.custEmail),
    '《乙電話》': COMPANY_TEL,
    '《乙担当者》': clean(d.staff),
    '《その他内容》': works.indexOf('その他') >= 0 ? or(d.worksOther) : '—',
    '《作業範囲》': clean(d.scope),
    '《作業場所》': clean(d.place),
    '《作業開始日》': wareki(d.dateFrom),
    '《作業終了日》': wareki(d.dateTo),
    '《鍵返却日》': d.keyKeep === 'あり' ? wareki(d.keyReturn) : '—',
    '《作業費》': yen(d.fee),
    '《買取額》': yen(d.buy),
    '《合計》': yen(calcTotal(d.fee, d.buy)),
    '《振込期限日数》': d.payMethod === '振込' ? clean(d.payDays) : '—',
    // 分割払いの条項は、分割を選んだ契約にだけ載せる（一括の契約書には「分割」の文字を一切出さない）
    '《分割条項》': ins.length ? '\n☑分割払い（' + ins.length + '回・分割手数料なし）　各回のお支払い：\n' + ins.map(function (x, i) {
      return '　' + (i + 1) + '回目　' + yen(x.amount) + '円　' + wareki(x.date) + 'まで　' + (x.how === '振込' ? '銀行振込（振込手数料は甲の負担）' : '現金') +
        (i === ins.length - 1 && (Math.floor(Number(d.buy)) || 0) > 0 ? '　※買取額 ' + yen(d.buy) + '円を差し引いた金額' : '');
    }).join('\n') : '',
    '《支払注記》': ins.length ? '上記の分割払いに分割手数料・利息はかかりません。クレジットカード払いはお受けしていません。クーリングオフの場合、お支払い済みの金額は全額お返しします。'
      : 'お支払いは一括でお願いします。クレジットカード払いはお受けしていません。',
    '《探してほしい品物》': or(d.searchItems),
    '《備考》': String(d.remarks == null ? '' : d.remarks).trim() ? clean(d.remarks).slice(0, 1000) : 'なし',
    '《承諾メール》': d.deliver === 'メール' ? clean(d.custEmail) : '—',
    '《甲署名日》': signed,
    '《乙署名日》': signed,
    '《チェック:立会あり》': check(d.attend === 'あり'),
    '《チェック:立会なし》': check(d.attend === 'なし'),
    '《チェック:鍵あり》': check(d.keyKeep === 'あり'),
    '《チェック:鍵なし》': check(d.keyKeep === 'なし')
  };
  ['現金', '振込'].forEach(function (k) { m['《チェック:' + PAY_KEYS[k] + '》'] = check(payKind(d) === k); }); // 分割のチェック欄は《分割条項》の中にだけ出す
  Object.keys(DELIVER_KEYS).forEach(function (k) { m['《チェック:' + DELIVER_KEYS[k] + '》'] = check(d.deliver === k); });
  WORK_KEYS.forEach(function (k) { m['《チェック:' + k + '》'] = check(works.indexOf(k) >= 0); });
  return m;
}

// Nodeのテストから読めるようにする（GASではこの行は何もしない）
if (typeof module !== 'undefined') {
  module.exports = { COMPANY_TEL: COMPANY_TEL, WORK_KEYS: WORK_KEYS, HOW_KEYS: HOW_KEYS, INST_MIN: INST_MIN, INST_MAX: INST_MAX, payKind: payKind, installments: installments, splitInstallments: splitInstallments, PLACEHOLDERS: PLACEHOLDERS, parseYmd: parseYmd, wareki: wareki, yen: yen, calcTotal: calcTotal, monthPrefix: monthPrefix, normalizeTemplateHtml: normalizeTemplateHtml, ONSITE_MIN_DAYS: ONSITE_MIN_DAYS, daysUntilWork: daysUntilWork, onsiteAllowed: onsiteAllowed, CASE_NO_RE: CASE_NO_RE, normalizeCaseNo: normalizeCaseNo, validateContract: validateContract, buildReplaceMap: buildReplaceMap };
}
