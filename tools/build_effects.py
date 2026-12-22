"""Compiles effects/*.arcana to data/effects.json (syntax trees the TypeScript engine will run).
Uses Arcana Forge's own parser, unchanged, so both projects read exactly the same language."""
import glob, json, os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(here, 'tools'))
from arcana_parser import parse
import subprocess
subprocess.run([sys.executable, os.path.join(here, 'tools', 'translate_effects.py')], check=True)
cards = json.load(open(os.path.join(here, 'data', 'cards.json'), encoding='utf8'))['cards']
def clean(n):
    if isinstance(n, dict): return {k: clean(v) for k, v in n.items() if k != 'line' and v not in ([], {})}
    return [clean(x) for x in n] if isinstance(n, (list, tuple)) else n
out, bad = {}, []
for f in sorted(glob.glob(os.path.join(here, 'effects', '*.arcana'))):
    for s in parse(open(f, encoding='utf8').read()):
        if s['name'] != 'effect': bad.append(f'{f}: line {s["line"]}: expected effect'); continue
        cid, body = s['args'][0][1], s['args'][1][1]
        c = cards.get(cid)
        if not c: bad.append(f'{cid}: no such playable card'); continue
        if cid in out and not f.endswith('more.arcana'): bad.append(f'{cid}: scripted twice')
        have = {x['name'] for x in c.get('attacks', []) + c.get('abilities', [])}
        for m in body:
            if m['name'] in ('move', 'ability') and m['args'][0][1] not in have: bad.append(f'{cid}: {c["name"]} has no "{m["args"][0][1]}"')
        out[cid] = out.get(cid, []) + clean(body)
if bad: sys.exit('\n'.join(bad))
json.dump({'format': 'turnmark-effects', 'v': 1, 'effects': out}, open(os.path.join(here, 'data', 'effects.json'), 'w'), ensure_ascii=False, indent=1)
plain = sum(c['kind'] == 'pokemon' and not c['abilities'] and all(not a['text'] for a in c['attacks']) for c in cards.values())
print(f'{len(out)} scripted, {plain} need no script (plain damage only), {len(cards) - plain - len(out)} to go')
