const test = require('node:test');
const assert = require('node:assert');
const L = require('../gas/Logic.gs');

const base = () => ({
  contractNo: '26-0152', contractDate: '2026-11-01',
  custAddress: '長野市○○1-2-3', custName: 'テスト 太郎', custTel: '090-0000-0000', custEmail: 'taro@example.com',
  staff: '小口（代表）', works: ['遺品整理', 'その他'], worksOther: '仏壇の供養',
  scope: '2階の全部屋。写真は残す', place: '長野市○○1-2-3', dateFrom: '2026-11-05', dateTo: '2026-11-06',
  attend: 'あり', keyKeep: 'あり', keyReturn: '2026-11-07',
  fee: 250000, buy: 30000, payMethod: '振込', payDays: 7, searchItems: '通帳・印鑑', deliver: 'メール'
});

test('wareki', () => {
  assert.strictEqual(L.wareki('2026-11-01'), '令和8年11月1日');
  assert.strictEqual(L.wareki('2019-05-01'), '令和元年5月1日');
  assert.strictEqual(L.wareki(''), '');
});
test('yen', () => {
  assert.strictEqual(L.yen(250000), '250,000');
  assert.strictEqual(L.yen(0), '0');
  assert.strictEqual(L.yen(-5000), '-5,000');
});
test('calcTotal / monthPrefix / caseNo', () => {
  assert.strictEqual(L.calcTotal(250000, 30000), 220000);
  assert.strictEqual(L.monthPrefix('2026-11-01'), '2026年11月');
  assert.strictEqual(L.monthPrefix('2027-02-03'), '2027年02月');
  assert.strictEqual(L.normalizeCaseNo(' ２６－０１５２ '), '26-0152');
  assert.strictEqual(L.normalizeCaseNo('26-0152-2'), '26-0152-2');
  assert.ok(L.CASE_NO_RE.test('26-0152') && L.CASE_NO_RE.test('26-0152-2'));
  assert.ok(!L.CASE_NO_RE.test('GOEN-20261101-001') && !L.CASE_NO_RE.test('260152'));
  assert.ok(L.validateContract(Object.assign(base(), { contractNo: '' })).some(x => x.includes('案件番号')));
  assert.ok(L.validateContract(Object.assign(base(), { contractNo: 'abc' })).some(x => x.includes('26-0152')));
  assert.strictEqual(L.validateContract(Object.assign(base(), { contractNo: '２６-０１５２' })).length, 0);
});
test('onsite vs remote by days', () => {
  assert.strictEqual(L.daysUntilWork('2026-11-15', '2026-11-16'), 1);
  assert.strictEqual(L.daysUntilWork('2026-11-15', '2026-11-23'), 8);
  assert.strictEqual(L.daysUntilWork('2026-11-15', ''), null);
  assert.strictEqual(L.ONSITE_MIN_DAYS, 8);
  assert.strictEqual(L.onsiteAllowed('2026-11-15', '2026-11-22'), false); // 7日後 → 遠隔のみ
  assert.strictEqual(L.onsiteAllowed('2026-11-15', '2026-11-23'), true);  // 8日後 → どちらも可
  assert.strictEqual(L.onsiteAllowed('2026-11-15', ''), false);
});
test('normalizeTemplateHtml joins split placeholders', () => {
  const src = '<p><span class="a">《</span><span class="b">甲氏名</span><span>》 と 《チェック:</span><span>遺品整理》</span> &#12298;合計&#12299; そのまま《作業費》</p>';
  const out = L.normalizeTemplateHtml(src);
  assert.ok(out.includes('《甲氏名》'));
  assert.ok(out.includes('《チェック:遺品整理》'));
  assert.ok(out.includes('《合計》'));
  assert.ok(out.includes('《作業費》'));
  assert.ok(!/《<|<[^>]*>》/.test(out));
});
test('validate ok', () => {
  assert.deepStrictEqual(L.validateContract(base()), []);
});
test('validate required', () => {
  const d = base(); d.custName = ''; d.works = []; d.fee = ''; d.deliver = '';
  const e = L.validateContract(d);
  assert.ok(e.some(m => m.includes('お名前')));
  assert.ok(e.some(m => m.includes('作業内容')));
  assert.ok(e.some(m => m.includes('作業費')));
  assert.ok(e.some(m => m.includes('受け取り')));
});
test('validate skipDeliver (remote)', () => {
  const d = base(); d.deliver = ''; d.custEmail = '';
  assert.deepStrictEqual(L.validateContract(d, { skipDeliver: true }), []);
  assert.ok(L.validateContract(d).some(m => m.includes('受け取り')));
});
test('validate skipCustomer (customer fills in on remote page)', () => {
  const d = base(); d.custAddress = ''; d.custName = ''; d.custTel = ''; d.deliver = '';
  assert.deepStrictEqual(L.validateContract(d, { skipDeliver: true, skipCustomer: true }), []);
  const e = L.validateContract(d, { skipDeliver: true });
  assert.ok(e.some(m => m.includes('ご住所')) && e.some(m => m.includes('お名前')) && e.some(m => m.includes('電話番号')));
});
test('validate conditional', () => {
  let d = base(); d.deliver = 'LINE'; d.custEmail = '';
  assert.deepStrictEqual(L.validateContract(d), []);
  d = base(); d.deliver = 'メール'; d.custEmail = '';
  assert.ok(L.validateContract(d).some(m => m.includes('メール')));
  d = base(); d.keyKeep = 'あり'; d.keyReturn = '';
  assert.ok(L.validateContract(d).some(m => m.includes('返却日')));
  d = base(); d.payMethod = '振込'; d.payDays = 0;
  assert.ok(L.validateContract(d).some(m => m.includes('期限')));
  d = base(); d.works = ['その他']; d.worksOther = '';
  assert.ok(L.validateContract(d).some(m => m.includes('その他')));
  d = base(); d.dateTo = '2026-11-01';
  assert.ok(L.validateContract(d).some(m => m.includes('終了日')));
});
test('replace map', () => {
  const m = L.buildReplaceMap(base(), '2026-11-01', '14:05');
  assert.strictEqual(m['《契約番号》'], '26-0152');
  assert.strictEqual(m['《契約日》'], '令和8年11月1日');
  assert.strictEqual(m['《作業費》'], '250,000');
  assert.strictEqual(m['《合計》'], '220,000');
  assert.strictEqual(m['《チェック:遺品整理》'], '☑');
  assert.strictEqual(m['《チェック:家財整理》'], '☐');
  assert.strictEqual(m['《チェック:ゴミ屋敷清掃》'], '☐');
  assert.strictEqual(m['《チェック:その他》'], '☑');
  assert.strictEqual(m['《チェック:立会あり》'], '☑');
  assert.strictEqual(m['《チェック:鍵なし》'], '☐');
  assert.strictEqual(m['《チェック:支払振込》'], '☑');
  assert.ok(!('《チェック:支払カード》' in m));
  assert.ok(L.validateContract(Object.assign(base(), { payMethod: 'カード' })).some(x => x.includes('お支払い方法')));
  assert.strictEqual(m['《チェック:受取メール》'], '☑');
  assert.strictEqual(m['《振込期限日数》'], '7');
  assert.strictEqual(m['《鍵返却日》'], '令和8年11月7日');
  assert.strictEqual(m['《甲署名日》'], '令和8年11月1日 14:05');
  assert.strictEqual(m['《乙電話》'], '0800-123-4150');
  // every placeholder defined is present in the map
  L.PLACEHOLDERS.forEach(k => assert.ok(k in m, 'missing ' + k));
  Object.keys(m).forEach(k => assert.ok(L.PLACEHOLDERS.includes(k), 'extra ' + k));
});
test('installments (2〜10回)', () => {
  // base(): fee 250000 - buy 30000 = 220000
  const inst3 = [{ amount: 20000, date: '2026-12-16', how: '現金' }, { amount: 100000, date: '2027-01-16', how: '振込' }, { amount: 100000, date: '2027-02-16', how: '振込' }];
  const d = Object.assign(base(), { payMethod: '分割', inst: inst3, payDays: '' });
  assert.deepStrictEqual(L.validateContract(d), []);
  const m = L.buildReplaceMap(d, '2026-12-14', '10:00');
  assert.ok(m['《分割条項》'].includes('☑分割払い'));
  assert.strictEqual(m['《チェック:支払現金》'], '☐');
  assert.strictEqual(m['《分割条項》'], '\n☑分割払い（3回・分割手数料なし）　各回のお支払い：\n　1回目　20,000円　令和8年12月16日まで　現金\n　2回目　100,000円　令和9年1月16日まで　銀行振込（振込手数料は甲の負担）\n　3回目　100,000円　令和9年2月16日まで　銀行振込（振込手数料は甲の負担）　※買取額 30,000円を差し引いた金額');
  assert.strictEqual(m['《振込期限日数》'], '—');
  const mod = (i, patch) => Object.assign({}, d, { inst: inst3.map((x, j) => j === i ? Object.assign({}, x, patch) : x) });
  assert.ok(L.validateContract(mod(1, { amount: 90000 })).some(x => x.includes('合っていません')));
  assert.ok(L.validateContract(mod(0, { amount: '' })).some(x => x.includes('1回目の金額')));
  assert.ok(L.validateContract(mod(2, { date: '' })).some(x => x.includes('3回目の期日を入力')));
  assert.ok(L.validateContract(mod(2, { date: '2027-01-16' })).some(x => x.includes('3回目の期日は前の回より後')));
  assert.ok(L.validateContract(mod(1, { how: '' })).some(x => x.includes('2回目のお支払い方法')));
  assert.ok(L.validateContract(Object.assign({}, d, { inst: inst3.slice(0, 1) })).some(x => x.includes('2〜10回')));
  const eleven = Array.from({ length: 11 }, (_, i) => ({ amount: 20000, date: '2027-' + String(i + 1).padStart(2, '0') + '-10', how: '現金' }));
  assert.ok(L.validateContract(Object.assign({}, d, { inst: eleven })).some(x => x.includes('2〜10回')));
  const ten = Array.from({ length: 10 }, (_, i) => ({ amount: 22000, date: '2027-' + String(i + 1).padStart(2, '0') + '-10', how: '現金' }));
  assert.deepStrictEqual(L.validateContract(Object.assign({}, d, { inst: ten })), []);
  assert.strictEqual(L.buildReplaceMap(Object.assign({}, d, { inst: ten }), '2026-12-14', '10:00')['《分割条項》'].includes('分割払い（10回・'), true);
  const one = L.buildReplaceMap(base(), '2026-12-14', '10:00');
  // 一括の契約書には「分割」の文字がどこにも出ない
  assert.strictEqual(one['《分割条項》'], '');
  assert.strictEqual(one['《支払注記》'], 'お支払いは一括でお願いします。クレジットカード払いはお受けしていません。');
  Object.keys(one).forEach(k => assert.ok(!String(one[k]).includes('分割'), k + ' に「分割」が出ている'));
  assert.ok(!Object.keys(one).some(k => k.includes('支払分割')));
  assert.ok(m['《支払注記》'].includes('分割手数料・利息はかかりません'));
});
test('splitInstallments: 1回目は任意、残りを均等、買取額は最終回から引く', () => {
  // 作業費28万・買取5万・3回・1回目3万 → 残り25万を2回で12.5万ずつ、最終回は買取5万を引いて7.5万
  assert.deepStrictEqual(L.splitInstallments(280000, 50000, 3, 30000), [30000, 125000, 75000]);
  assert.strictEqual(L.splitInstallments(280000, 50000, 3, 30000).reduce((a, b) => a + b, 0), 230000);
  assert.deepStrictEqual(L.splitInstallments(230000, 0, 2, 10000), [10000, 220000]);
  assert.deepStrictEqual(L.splitInstallments(100000, 0, 3, 10000), [10000, 45000, 45000]);
  // 割り切れるときは千円に丸めない：25万÷4＝62,500
  assert.deepStrictEqual(L.splitInstallments(280000, 50000, 5, 30000), [30000, 62500, 62500, 62500, 12500]);
  // 割り切れないときは千円単位に切り下げ、端数は最終回へ
  assert.deepStrictEqual(L.splitInstallments(250000, 0, 4, 20000), [20000, 76000, 76000, 78000]);
  // 1回目が空なら全回を均等（買取は最終回から）
  assert.deepStrictEqual(L.splitInstallments(250000, 30000, 5, ''), [50000, 50000, 50000, 50000, 20000]);
  for (const [fee, buy, n, first] of [[333333, 12345, 10, 7777], [50000, 0, 2, ''], [999, 0, 3, 100]]) {
    const r = L.splitInstallments(fee, buy, n, first);
    assert.strictEqual(r.length, n); assert.strictEqual(r.reduce((a, b) => a + b, 0), fee - buy);
  }
  assert.deepStrictEqual(L.splitInstallments(100000, 0, 1, 1000), []);
});
test('last installment line notes the 買取額 deduction only when 買取額 > 0', () => {
  const inst = [{ amount: 30000, date: '2026-12-20', how: '現金' }, { amount: 125000, date: '2027-01-20', how: '現金' }, { amount: 75000, date: '2027-02-20', how: '現金' }];
  const d = Object.assign(base(), { fee: 280000, buy: 50000, payMethod: '分割', inst });
  assert.deepStrictEqual(L.validateContract(d), []);
  const lines = L.buildReplaceMap(d, '2026-12-14', '10:00')['《分割条項》'].split('\n').filter(x => x.includes('回目'));
  assert.ok(lines[2].endsWith('現金　※買取額 50,000円を差し引いた金額'));
  assert.ok(!lines[0].includes('買取額') && !lines[1].includes('買取額'));
  const d0 = Object.assign(base(), { fee: 230000, buy: 0, payMethod: '分割', inst });
  assert.ok(!L.buildReplaceMap(d0, '2026-12-14', '10:00')['《分割条項》'].includes('買取額'));
});
test('old 2回払い data is read as 分割 2回', () => {
  const d = Object.assign(base(), { payMethod: '2回', payFirstAmount: 10000, payFirstDate: '2026-11-16', payFirstHow: '現金', payRestDate: '2026-12-10', payRestHow: '振込', payDays: '' });
  assert.deepStrictEqual(L.validateContract(d), []);
  const m = L.buildReplaceMap(d, '2026-11-14', '10:00');
  assert.ok(m['《分割条項》'].includes('☑分割払い'));
  assert.ok(m['《分割条項》'].includes('分割払い（2回・'));
  assert.ok(m['《分割条項》'].includes('1回目　10,000円　令和8年11月16日まで　現金') && m['《分割条項》'].includes('2回目　210,000円　令和8年12月10日まで　銀行振込'));
  L.PLACEHOLDERS.forEach(k => assert.ok(k in m, 'missing ' + k));
  assert.ok(L.validateContract(Object.assign({}, d, { payRestDate: '2026-11-16' })).some(x => x.includes('後の日')));
});
test('remarks (備考)', () => {
  assert.strictEqual(L.buildReplaceMap(base(), '2026-12-14', '10:00')['《備考》'], 'なし');
  const d = Object.assign(base(), { remarks: ' 駐車場は隣の空き地を使用。\n仏壇は12/20に寺へ ' });
  assert.strictEqual(L.buildReplaceMap(d, '2026-12-14', '10:00')['《備考》'], '駐車場は隣の空き地を使用。\n仏壇は12/20に寺へ');
  assert.deepStrictEqual(L.validateContract(d), []);
});
test('replace map sanitizes', () => {
  const d = base(); d.scope = 'a$b'; d.keyKeep = 'なし'; d.keyReturn = '2026-11-07'; d.payMethod = '現金';
  const m = L.buildReplaceMap(d, '2026-11-01', '09:00');
  assert.strictEqual(m['《作業範囲》'], 'a＄b');
  assert.strictEqual(m['《鍵返却日》'], '—');
  assert.strictEqual(m['《振込期限日数》'], '—');
});
