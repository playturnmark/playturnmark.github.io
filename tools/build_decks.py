"""Refreshes site/presets.json: every deck of the newest set with 10 or more entries (at least 30 decks), each with its best tournament list.
Uses the Limitless TCG tournament API (docs.limitlesstcg.com/developer), which asks every site to use its own access key.
Set it as LIMITLESS_KEY. Without a key, or if anything looks wrong, the decks already saved stay as they are."""
import collections, datetime, json, os, re, time, urllib.request
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(here, 'site', 'presets.json')
TOP, MOST, MIN_PLAYED, MIN_EVENT, MIN_LISTS = 30, 40, 10, 30, 200
db = json.load(open(os.path.join(here, 'data', 'cards.json'), encoding='utf8'))
ORDER = ['grass', 'fire', 'water', 'lightning', 'psychic', 'fighting', 'darkness', 'metal']
ordinal = lambda n: f'{n}{"th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")}'
def cards_of(x):
    """Every {count, set, number} in a decklist, whatever it is grouped by."""
    if isinstance(x, dict):
        if {'count', 'set', 'number'} <= set(x): return [[f'{x["set"]}-{int(x["number"]):03d}', int(x['count'])]]
        return [c for v in x.values() for c in cards_of(v)]
    return [c for v in x for c in cards_of(v)] if isinstance(x, list) else []
FROM = {c['name']: c.get('evolvesFrom') for c in db['cards'].values()}
def before(name):
    """Everything a Pokémon evolves from."""
    out = []
    while (name := FROM.get(name)): out.append(name)
    return out
def energy_of(cards):
    """The Energy a list runs: what its Pokémon ex attack with, or its other attackers if they need none."""
    n = collections.Counter()
    steps = {b for p, _ in cards for b in before(db['cards'][db['prints'][p]['card']]['name'])}   # only there to evolve
    for p, k in cards:
        c = db['cards'][db['prints'][p]['card']]
        if c['name'] in steps: continue
        for a in c.get('attacks', []):
            for t in set(a['cost']) - {'colorless'}: n[t] += k * a['cost'].count(t) * (3 if c['ex'] else 1)
    if not n: return []
    main = n.most_common(1)[0][0]
    for p, _ in cards:   # Dragon-type ex attack with several types at once
        c = db['cards'][db['prints'][p]['card']]
        if c.get('type') == 'dragon' and c.get('ex'):
            t = {e for a in c['attacks'] for e in a['cost']} - {'colorless'}
            if main in t: return [e for e in ORDER if e in t]
    return [main]
def title(name, cards):
    """"Hydreigon Mega Absol ex" to "Hydreigon + Mega Absol ex", going by the Pokémon in the list."""
    have = {db['cards'][db['prints'][p]['card']]['name'] for p, _ in cards}
    return next((f'{a} + {name[len(a) + 1:]}' for a in sorted(have, key=len, reverse=True) if name.startswith(a + ' ') and name[len(a) + 1:] in have), name)
def good(cards): return sum(n for _, n in cards) == 20 and all(p in db['prints'] for p, _ in cards)
def pick(events):
    """events: [{name, date, players, standings: [...]}] to preset decks, most played first."""
    seen = {}; total = 0
    for e in events:
        for s in e['standings']:
            d = s.get('deck') or {}; name = d.get('name'); r = s.get('record') or {}
            if not name or name == 'Other': continue
            # Limitless lists A + B and B + A apart; here they are one deck, named the way most players' lists are
            total += 1; x = seen.setdefault(tuple(sorted(re.split(r'[-\s]+', (d.get('id') or name).lower()))), dict(names=collections.Counter(), played=0, w=0, l=0, t=0, best=None)); x['played'] += 1; x['names'][name] += 1
            for k, f in (('w', 'wins'), ('l', 'losses'), ('t', 'ties')): x[k] += r.get(f) or 0
            cards = cards_of(s.get('decklist') or {}); place = s.get('placing')
            if place and good(cards) and energy_of(cards):
                rank = (e['players'] < MIN_EVENT, place / e['players'])
                if not x['best'] or rank < x['best'][0]: x['best'] = (rank, place, e, cards)
    out = []
    for x in sorted(seen.values(), key=lambda x: -x['played']):
        if not x['best'] or len(out) >= MOST or (len(out) >= TOP and x['played'] < MIN_PLAYED): continue
        _, place, e, cards = x['best']; games = x['w'] + x['l'] + x['t']
        out.append(dict(name=title(x['names'].most_common(1)[0][0], cards), played=x['played'], share=round(100 * x['played'] / total, 2), win=round(100 * x['w'] / games, 2) if games else None,
                        source=f'{ordinal(place)} of {e["players"]}, {e["name"]}', date=e['date'][:10], energy=energy_of(cards), cards=cards))
    return out, total
def main():
    key = os.environ.get('LIMITLESS_KEY')
    if not key: return print('No LIMITLESS_KEY, so the top decks stay as they are.')
    def get(path):
        time.sleep(.6); q = urllib.request.Request('https://play.limitlesstcg.com/api' + path, headers={'X-Access-Key': key, 'User-Agent': 'Turnmark (playturnmark.github.io)'})
        return json.load(urllib.request.urlopen(q, timeout=30))
    today = datetime.date.today().isoformat(); sets = [s for s in db['sets'] if s['released'] and s['released'] <= today and not s['id'].startswith(('P-', 'SP'))]
    new = max(sets, key=lambda s: s['released']); events = []
    for page in range(1, 6):
        l = get(f'/tournaments?game=POCKET&limit=50&page={page}')
        events += [e for e in l if e['date'][:10] > new['released'] and (e.get('format') or 'STANDARD') == 'STANDARD' and e['players'] >= 8]
        if not l or min(e['date'] for e in l)[:10] <= new['released']: break
    for e in events: e['standings'] = get(f'/tournaments/{e["id"]}/standings')
    decks, total = pick(events)
    if total < MIN_LISTS or len(decks) < 10: return print(f'Only {total} lists for {new["id"]} so far. The top decks stay as they are.')
    save(decks, new['id'], today, len(events), total)
def save(decks, sid, day, events, lists):
    old = json.load(open(OUT, encoding='utf8')); more = [d for d in old['decks'] if not d.get('played')]   # picked by hand, so they stay
    J = lambda x: json.dumps(x, ensure_ascii=False)
    head = J({'updated': day, 'from': 'Limitless TCG tournaments', 'set': sid, 'events': events, 'lists': lists})[:-1]
    open(OUT, 'w', encoding='utf8').write(head + ', "decks": [\n' + ',\n'.join(J(d) for d in decks + more) + '\n]}\n'); print(f'{len(decks)} top decks from {lists} lists')
if __name__ == '__main__':
    try: main()
    except Exception as e: print(f'Top decks not refreshed ({type(e).__name__}: {e}). The saved ones stay.')
