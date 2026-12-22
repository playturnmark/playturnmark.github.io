"""Builds data/cards.json (and site/cards.json). No images, no game files.
  --deckgym  checkout of github.com/bcollazo/deckgym-core (AGPL-3.0): stats and text for every card
  --tcgdex   checkout of github.com/tcgdex/cards-database (MIT): printed damage signs, e.g. 30×
  --stats    folder with sets.json from github.com/flibustier/pokemon-tcg-pocket-database (MIT): set names, dates"""
import argparse, glob, json, os, re
import pyjson5
a = argparse.ArgumentParser()
for x in ('deckgym', 'tcgdex', 'stats'): a.add_argument('--' + x, required=True)
o = a.parse_args(); here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SET = {'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C'}
low = lambda x: x.lower() if x else None
txt = lambda s: re.sub(r'\[([GRWLPFDMNC])\]', r'{\1}', s or '').strip()

signs = {}
root = os.path.join(o.tcgdex, 'data', 'Pokémon TCG Pocket')
for sf in glob.glob(root + '/*.ts'):
    sid = re.search(r'id:\s*["\']([^"\']+)', open(sf, encoding='utf8').read()).group(1)
    for f in glob.glob(glob.escape(sf[:-3]) + '/*.ts'):
        body = re.search(r'const card: Card = (\{.*\})\s*;?\s*export default', open(f, encoding='utf8').read(), re.S).group(1)
        d = pyjson5.decode(re.sub(r'set:\s*\w+,', '', body, count=1))
        signs[f'{sid}-{os.path.basename(f)[:-3]}'] = [str(x.get('damage', '')) for x in d.get('attacks') or []]

def damage(pid, i, at):
    n, t = at['fixed_damage'], at['effect'] or ''
    printed = signs.get(pid, [])
    if i < len(printed) and re.match(rf'{n}\D?$', printed[i]): return printed[i].replace('x', '×')
    if not n: return ''
    if re.search(rf'does {n} damage (for each|times)', t): return f'{n}×'
    return f'{n}+' if 'more damage' in t and 'next turn' not in t else str(n)

# The oldest print names the card, so ids in scripts and replays stay put when it is reprinted.
dates = {SET.get(x['code'], x['code']): x['releaseDate'] for g in json.load(open(os.path.join(o.stats, 'sets.json'))).values() for x in g}
def age(w):
    s, n = next(iter(w.values()))['id'].split(' '); return dates.get(s, '9999'), s, int(n)
old = {}   # card ids already in use never change, even if an older-dated promo print turns up later
try: old = {k: v['card'] for k, v in json.load(open(os.path.join(here, 'data', 'cards.json'), encoding='utf8'))['prints'].items()}
except FileNotFoundError: pass
cards, prints, ids, taken = {}, {}, {}, set()
for w in sorted(json.load(open(os.path.join(o.deckgym, 'database.json'), encoding='utf8')), key=age):
    kind, v = next(iter(w.items())); sid, no = v['id'].split(' ')
    pid = f'{sid}-{int(no) if int(no) > 0 else 31 + int(no):03d}'   # DeckGym numbers the First Partners Mews -3 to -1; everyone else uses 28 to 30
    if kind == 'Pokemon':
        c = dict(name=v['name'], kind='pokemon', hp=v['hp'], type=low(v['energy_type']), stage=['basic', 'stage1', 'stage2'][v['stage']],
                 evolvesFrom=v['evolves_from'], ex=v['name'].endswith(' ex'), mega=v['name'].startswith('Mega '), retreat=len(v['retreat_cost']), weakness=low(v['weakness']),
                 abilities=[dict(name=v['ability']['title'], text=txt(v['ability']['effect']))] if v['ability'] else [],
                 attacks=[dict(name=x['title'], cost=[low(e) for e in x['energy_required']], damage=damage(pid, i, x), text=txt(x['effect'])) for i, x in enumerate(v['attacks'])])
        if v.get('secondary_energy_type'): c['type2'] = low(v['secondary_energy_type'])
    else:
        c = dict(name=v['name'], kind='trainer', trainer=low(v['trainer_card_type']), effect=txt(v['effect']))
    # printed damage signs are derived, so they don't decide whether two prints are the same card
    k = json.dumps({**c, 'attacks': [{**x, 'damage': re.sub(r'\D', '', x['damage'])} for x in c.get('attacks', [])]}, sort_keys=True)
    cid = ids.get(k)
    if not cid:
        cid = old.get(pid, pid); cid = ids[k] = pid if cid in taken else cid; taken.add(cid)
    cards.setdefault(cid, c); prints[pid] = dict(card=cid, rarity=v['rarity'])
sets = [dict(id=SET.get(x['code'], x['code']), name=x['name']['en'], released=x['releaseDate']) for g in json.load(open(os.path.join(o.stats, 'sets.json'))).values() for x in g]
for sid in dict.fromkeys(p.rsplit('-', 1)[0] for p in prints):
    if sid not in {s['id'] for s in sets}: sets.append(dict(id=sid, name='First Partners' if sid == 'SP1' else sid, released=None))
head = dict(format='turnmark-cards', v=2, sources=['DeckGym (AGPL-3.0)', 'TCGdex cards-database (MIT)', 'flibustier/pokemon-tcg-pocket-database (MIT)'],
            images=[  # tried in order, straight from the visitor's browser. {n} is the 3-digit card number.
                dict(name='TCGdex', small='https://assets.tcgdex.net/en/tcgp/{set}/{n}/low.webp', large='https://assets.tcgdex.net/en/tcgp/{set}/{n}/high.webp', widths=[245, 600]),
                dict(name='Limitless TCG', small='https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/{set}/{set}_{n}_EN_SM.webp', large='https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/{set}/{set}_{n}_EN.webp', widths=[367, 367])], sets=sets)
# A new set gets the next free link number by itself. Existing numbers never move.
dk = os.path.join(here, 'src', 'deck.ts'); src = open(dk, encoding='utf8').read()
line = re.search(r'export const SETS = (\[.*?\]);', src); have = json.loads(line.group(1)); new = [s['id'] for s in sets if s['id'] not in have]
if new: open(dk, 'w', encoding='utf8').write(src.replace(line.group(1), json.dumps(have + new, separators=(',', ':')))); print('new sets:', ', '.join(new))
J = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
block = lambda d: '{\n' + ',\n'.join(f'{J(k)}:{J(v)}' for k, v in d.items()) + '\n}'
s = J(head)[:-1] + ',\n"cards":' + block(cards) + ',\n"prints":' + block(prints) + '}\n'
for p in ('data', 'site'): open(os.path.join(here, p, 'cards.json'), 'w', encoding='utf8').write(s)
print(f'{len(prints)} prints, {len(cards)} playable cards, {len(sets)} sets, {len(s)//1024} KB')
