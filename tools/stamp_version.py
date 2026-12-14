#!/usr/bin/env python3
# 公開の前に実行：版番号（日時）を docs/version.json と両画面に入れる。
# 画面は開くたびに version.json を見て、版が違えば自動で読み込み直す（端末に古い画面が残らない）。
import re, json, datetime, pathlib
root = pathlib.Path(__file__).resolve().parent.parent / 'docs'
v = datetime.datetime.now().strftime('%Y%m%d-%H%M')
for name in ['index.html', 'sign.html']:
    p = root / name; s = p.read_text()
    s, n1 = re.subn(r"var APP_VER = '[^']*';", "var APP_VER = '%s';" % v, s)
    s, n2 = re.subn(r"logic\.js\?v=[0-9A-Za-z-]+", "logic.js?v=%s" % v, s)
    assert n1 == 1 and n2 == 1, (name, n1, n2)
    p.write_text(s)
(root / 'version.json').write_text(json.dumps({'v': v}) + '\n')
print('版', v)
