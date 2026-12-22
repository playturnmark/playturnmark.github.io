"""Turns card text into effects/auto.arcana. Wording it doesn't recognise completely is left out, never guessed.
Hand-written files in effects/ always win over this one. effects/more.arcana wins part by part, so a card can use both."""
import glob, json, os, re, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(here, 'tools'))
from arcana_parser import parse
cards = json.load(open(os.path.join(here, 'data', 'cards.json'), encoding='utf8'))['cards']
T = dict(G='Grass', R='Fire', W='Water', L='Lightning', P='Psychic', F='Fighting', D='Darkness', M='Metal', N='Dragon', C='Colorless')
OPP = "your opponent's Active Pokémon"; ty = lambda z: T[z]
def q(s): return '"' + s + '"'
def names(s): return [x.strip() for x in re.split(r', or |, and |, | or | and ', s) if x.strip()]
NAMES = {c['name'] for c in cards.values()}
def who(s):
    """A description of a Pokémon ("Benched {W} Pokémon" without the Benched) to a filter, '' for any, None if unknown."""
    s = s.strip()
    if s in ('Pokémon', ''): return ''
    m = re.fullmatch(r'(?:(Basic|Stage 1|Stage 2) )?(?:\{(\w)\} )?Pokémon( ex)?(.*)', s)
    if m:
        o = []
        if m[1]: o.append({'Basic': 'isBasic', 'Stage 1': 'isStage1', 'Stage 2': 'isStage2'}[m[1]])
        if m[2]: o.append(f'typeIs({q(ty(m[2]))})')
        if m[3]: o.append('isEx')
        r = m[4].strip()
        if r:
            for a, b in ((r'that (?:have|has) damage on (?:it|them)', 'damaged'), (r'that (?:have|has) any Energy attached', 'hasAnyEnergy'), (r'that (?:have|has) any \{(\w)\} Energy attached', None), (r'that (?:have|has) an Ability', 'hasAbility')):
                z = re.fullmatch(a, r)
                if z: o.append(b or f'hasEnergy({q(ty(z[1]))}) >= 1'); break
            else: return None
        return ' && '.join(o)
    n = names(s)
    return '(' + ' || '.join(f'nameIs({q(x)})' for x in n) + ')' if n and all(x in NAMES for x in n) else None
def wh(f): return f', where: {f}' if f else ''
def cards_of(s):
    if s in ('Pokémon',): return 'isPokemon'
    if s in ('Item card', 'Item cards', 'Item'): return 'isItem'
    if s in ('Supporter card', 'Supporter cards'): return 'isSupporter'
    if s in ('Pokémon Tool card', 'Pokémon Tool cards'): return 'isTool'
    if s in ('Trainer card', 'Trainer cards'): return 'isTrainer'
    if s in ('card', 'cards'): return 'isAny'
    m = re.fullmatch(r'cards? that evolves? from (.+)', s)
    if m: return f'evolvesFrom({q(m[1])})' if m[1] in NAMES else None
    m = re.fullmatch(r'cards from among (.+)', s); w = who(m[1] if m else s)
    return None if w is None or 'nergy' in w else ('isPokemon && ' + w if w else 'isPokemon')
SPECIAL = {'Poisoned': 'POISONED', 'Burned': 'BURNED', 'Asleep': 'ASLEEP', 'Confused': 'CONFUSED', 'Paralyzed': 'PARALYZED'}

def cond(c):
    """"If ..." to a yes/no expression."""
    R = [(r'this Pokémon has at least (\d+) extra \{(\w)\} Energy attached', lambda m: f'extraEnergy({q(ty(m[2]))}) >= {m[1]}'), (r'this Pokémon has a Pokémon Tool attached', 'selfHasTool'), (OPP + ' has damage on it', 'oppDamage > 0'),
      (r'any of your Pokémon were Knocked Out by damage from an attack during your opponent\'s last turn', 'koLastTurn'), (r'this Pokémon has damage on it', 'selfDamage > 0'), (r'this Pokémon has no damage on it', 'selfDamage == 0'), (OPP + ' is a Pokémon ex', 'oppActiveIsEx'),
      (OPP + r' is a \{(\w)\} Pokémon', lambda m: f'oppActiveIsType({q(ty(m[1]))})'), (OPP + r' is a \{(\w)\} or \{(\w)\} Pokémon', lambda m: f'oppActiveIsType({q(ty(m[1]) + "|" + ty(m[2]))})'), (OPP + ' is (Poisoned|Burned|Asleep|Confused|Paralyzed)', lambda m: f'oppIs({q(m[1])})'),
      (r'1 of your Pokémon used (.+) during your last turn', lambda m: f'usedLastTurn({q(m[1])})'), (r'this Pokémon moved from your Bench to the Active Spot this turn', 'movedIn'), (r'this Pokémon has any \{(\w)\} Energy attached', lambda m: f'energyOnSelf({q(ty(m[1]))}) >= 1'), (r'a Stadium is in play', 'stadiumInPlay'),
      (OPP + ' is a Basic Pokémon', 'oppActiveBasic'), (OPP + ' is an? (?:Evolution|evolved) Pokémon', 'oppActiveEvolved'), (OPP + ' has an Ability', 'oppActiveHasAbility'), (r'you played a Supporter card from your hand during this turn', 'supporterPlayed'), (OPP + ' has a Pokémon Tool attached', 'oppHasTool'),
      (OPP + ' has more remaining HP than this Pokémon', 'oppHpLeft > selfHpLeft'), (OPP + ' has less remaining HP than this Pokémon', 'oppHpLeft < selfHpLeft'), (r"this Pokémon's remaining HP is (\d+) or less", lambda m: f'selfHpLeft <= {m[1]}'),
      (r'(.+) is on your Bench', lambda m: f'countInPlayWhere(!isActive && nameIs({q(m[1])})) >= 1' if m[1] in NAMES else None), (r'(.+) is in your discard pile', lambda m: f'inDiscard(nameIs({q(m[1])})) >= 1' if m[1] in NAMES else None), (r'this Pokémon has more Energy attached than ' + OPP, 'selfEnergy > oppEnergy'),
      (r'you have (\d+) or more \{(\w)\} Energy in play', lambda m: f'teamEnergy({q(ty(m[2]))}) >= {m[1]}'), (OPP + ' is affected by a Special Condition', 'oppConditions > 0'), (r'any of your Benched Pokémon have damage on them', 'countInPlayWhere(!isActive && damaged) >= 1'), (r'this Pokémon evolved during this turn', 'evolvedNow'),
      (r'this Pokémon evolved from (.+) during this turn', lambda m: f'evolvedFrom({q(m[1])})'), (r'this Pokémon was damaged by an attack during your opponent\'s last turn while it was in the Active Spot', 'hurtLastTurn'), (OPP + r' is ([A-Z]\w+)', lambda m: f'oppActiveWhere(nameIs({q(m[1])}))' if m[1] in NAMES else None),
      (r'this Pokémon has (\d+) or more different types of Energy attached', lambda m: f'selfEnergyTypes >= {m[1]}'), (r'your Pokémon in play have (\d+) or more different types of Energy attached', lambda m: f'teamEnergyTypes >= {m[1]}'), (OPP + r' has “(.+)” in its name', lambda m: f'oppActiveNameHas({q(m[1])})'),
      (r'your opponent has gotten exactly (\d+) points?', lambda m: f'oppPoints == {m[1]}'), (r'the amount of Energy attached to both Active Pokémon is (\d+) or more', lambda m: f'selfEnergy + oppEnergy >= {m[1]}'), (r'you have fewer Pokémon in play than your opponent', 'countInPlay < countOppWhere(isAny)'),
      (r'you have any Stage (\d) Pokémon on your Bench', lambda m: f'countInPlayWhere(!isActive && isStage{m[1]}) >= 1'), (r'your opponent has any \{(\w)\} Pokémon in play', lambda m: f'countOppWhere(typeIs({q(ty(m[1]))})) >= 1'), (r"you haven't gotten any points", 'myPoints == 0'), (r'this is the first time this Pokémon has used an attack after coming into play', 'firstAttack'),
      (r'this Pokémon and ' + OPP + ' have the same amount of Energy attached', 'selfEnergy == oppEnergy'), (r'this Pokémon and ' + OPP + r' have (\d+) or more of the same type of Energy attached', lambda m: f'shareEnergy >= {m[1]}'), (r'you have the same number of cards in your hand as your opponent', 'handSize == oppHandSize'),
      (r'you have exactly (\d+), (\d+), or (\d+) cards in your hand', lambda m: f'(handSize == {m[1]} || handSize == {m[2]} || handSize == {m[3]})'), (r'your opponent has exactly (\d+), (\d+), or (\d+) cards in their hand', lambda m: f'(oppHandSize == {m[1]} || oppHandSize == {m[2]} || oppHandSize == {m[3]})'),
      (r'you have (.+) in play', lambda m: (lambda w: w and f'countInPlayWhere({w}) >= 1')(who(m[1]))), (r'you have another (.+) in play', lambda m: f'countInPlayWhere(nameIs({q(m[1])})) >= 2'), (r'heads', 'h >= 1'), (r'tails', 'h == 0'), (r'both of them are heads', 'h == 2'), (r'this Pokémon is in the Active Spot', 'selfIsActive'), (r'this Pokémon is on your Bench', '!selfIsActive'), (r"this Pokémon didn't move from the Bench to the Active Spot this turn", '!movedIn'), (r'this Pokémon moved from your Bench to the Active Spot', 'movedIn')]
    for a, b in R:
        m = re.fullmatch(a, c)
        z = m and (b(m) if callable(b) else b)
        if z: return z
def count(s):
    """"for each ..." to a number."""
    R = [('heads', 'h'), ('Energy attached to ' + OPP, 'oppEnergy'), (r"of your opponent's Benched Pokémon", 'oppBenchSize'), (r'of your Benched Pokémon', 'benchSize'), (r'Benched Pokémon \(both yours and your opponent\'s\)', 'allBenchSize'), (r'\{(\w)\} Energy attached to this Pokémon', lambda m: f'energyOnSelf({q(ty(m[1]))})'),
      ('Energy attached to this Pokémon', 'selfEnergy'), (r'type of Energy attached to this Pokémon', 'selfEnergyTypes'), (r"Energy in your opponent's Active Pokémon's Retreat Cost", 'oppRetreat'), (r"Energy attached to all of your opponent's Pokémon", 'oppTeamEnergy()'), (r'\{(\w)\} Energy attached to all of your Pokémon', lambda m: f'teamEnergy({q(ty(m[1]))})'),
      (r'Evolution Pokémon on your Bench', 'countInPlayWhere(!isActive && isEvolved)'), (r'Pokémon Tool attached to all of your Pokémon', 'countInPlayWhere(hasTool)'), ('point you have gotten', 'myPoints'), ('point your opponent has gotten', 'oppPoints'), (r'point your opponent got during their last turn', 'oppPointsLastTurn'), (r'(.+) in your discard pile', lambda m: (lambda w: w and f'inDiscard({w})')(cards_of(m[1]))),
      (r"Trainer card in your opponent's deck", 'oppInDeck(isTrainer)'), (r'Pokémon you have in play', 'countInPlay'), (r'(.+) you have in play', lambda m: (lambda w: w and f'countInPlayWhere({w})')(who(m[1]))), (r'of your Benched (.+)', lambda m: (lambda w: w and f'countInPlayWhere(!isActive && {w})')(who(m[1]))), (r"of your opponent's Pokémon in play that has an Ability", 'countOppWhere(hasAbility)'),
      (r'time your Pokémon used (.+) during this game', lambda m: f'timesUsed({q(m[1])})'), ('time your Pokémon have been Knocked Out during this game', 'koCount'), (r'Special Condition affecting ' + OPP, 'oppConditions'), ('card in your hand', 'handSize'), (r"card in your opponent's hand", 'oppHandSize'), (r'Mega Evolution Pokémon ex in play \(both yours and your opponent\'s\)', '(countInPlayWhere(isMegaEx) + countOppWhere(isMegaEx))')]
    for a, b in R:
        m = re.fullmatch(a, s)
        z = m and (b(m) if callable(b) else b)
        if z: return z
num = lambda s: 1 if s in ('a', 'an') else int(s)
def step(s, by='1'):
    """One instruction to script lines. `by` repeats it (for "For each heads, ...")."""
    s = s.strip().rstrip('.'); s = s[0].upper() + s[1:]; O = re.escape
    def st(a, on=''): return '; '.join(f'applyStatus {SPECIAL[x]}{on}' for x in a.split(' and '))
    ST = r'((?:Poisoned|Burned|Asleep|Confused|Paralyzed)(?: and (?:Poisoned|Burned|Asleep|Confused|Paralyzed))*)'
    N = r'(\d+|a|an)'; E = r'(?:(?:Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal)?(\d*) ?)'
    def fx(name, extra='', on='OPP_ACTIVE', turns=1): return f'addEffect {name}, on: {on}, turns: {turns}{extra}'
    def dis(m): return f'discardEnergy {num(m[1])}, energyType: {q(ty(m[2]))}'
    R = [(rf"Your opponent's Active Pokémon is now (?:also )?{ST}", lambda m: st(m[1])), (rf"Make your opponent's Active Pokémon {ST}", lambda m: st(m[1])), (rf'This Pokémon is now {ST}', lambda m: st(m[1], ', on: SELF')), (rf'Both Active Pokémon are now {ST}', lambda m: st(m[1]) + '; ' + st(m[1], ', on: SELF')),
      (r'Heal (\d+) damage from (?:this Pokémon|it)', r'healSelf \1'), (r'Heal from this Pokémon the same amount of damage you did to ' + OPP, 'healSelf dealt'), (r'Heal (\d+) damage from your Active Pokémon', r'healActive \1'), (r'Heal (\d+) damage from ' + OPP, r'healOpp \1'),
      (r'Heal (\d+) damage from your Active (.+)', lambda m: (lambda w: w and f'healEach {m[1]}, where: isActive && {w}')(who(m[2]))),
      (r'Heal (\d+) damage from each of your (Benched )?(.+)', lambda m: (lambda w: None if w is None else f'healEach {m[1]}' + (', from: BENCH' if m[2] else '') + wh(w))(who(m[3]))), (r'Heal (\d+) damage from 1 of your (Benched )?(.+)', lambda m: (lambda w: None if w is None else f'healChosen {m[1]}' + (', from: BENCH' if m[2] else '') + wh(w))(who(m[3]))),
      (r'Discard all Energy (?:from|attached to) this Pokémon', 'discardEnergy ALL'), (r'Discard all \{(\w)\} Energy from this Pokémon', lambda m: f'discardEnergy ALL, energyType: {q(ty(m[1]))}'), (rf'Discard {N} \{{(\w)\}} Energy from this Pokémon', dis), (rf'Discard (?:Fire|Grass|Water)(\d?) ?\{{(\w)\}} Energy from this Pokémon', lambda m: f'discardEnergy {m[1] or 1}, energyType: {q(ty(m[2]))}'),
      (r'Discard an? \{(\w)\}(?:, | and a )\{(\w)\}(?:, and \{(\w)\})? Energy from this Pokémon', lambda m: '; '.join(f'discardEnergy 1, energyType: {q(ty(x))}' for x in m.groups() if x)), (rf'Discard {N} (?:random )?Energy from this Pokémon', lambda m: f'discardRandom {num(m[1])}'),
      (rf'Discard {N} random Energy from ' + OPP, lambda m: f'discardRandom {num(m[1])} * {by}, from: OPP'), (r'Discard a \{(\w)\} Energy from ' + OPP, lambda m: f'discardRandom {by}, from: OPP, energyType: {q(ty(m[1]))}'), (r'Discard a random Energy from both Active Pokémon', 'discardRandom 1; discardRandom 1, from: OPP'),
      (rf"Discard {N} random Energy from among the Energy attached to all Pokémon \(both yours and your opponent's\)", lambda m: f'discardRandom {num(m[1])}, from: ALL'), (rf'Discard {N} random Energy from among the Energy attached to all of your Pokémon', lambda m: f'discardRandom {num(m[1])}, from: TEAM'),
      (r"This attack (?:also )?does (\d+) damage to (\d) of your opponent's (Benched )?(.+)", lambda m: (lambda w: None if w is None else f'damageChosen {m[1]}, from: ' + ('OPP_BENCH' if m[3] else 'OPP_ANY') + (f', count: {m[2]}' if m[2] != '1' else '') + wh(w))(who(m[4]))), (r"(?:This attack (?:also )?does|Do) (\d+) damage to each of your opponent's (Benched )?(.+)", lambda m: (lambda w: None if w is None else f'damageEach {m[1]}, from: ' + ('OPP_BENCH' if m[2] else 'OPP_ANY') + wh(w))(who(m[3]))),
      (r'This attack also does (\d+) damage to each of your Benched Pokémon', r'damageEach \1, from: MY_BENCH'), (r'This attack also does (\d+) damage to 1 of your (Benched )?Pokémon', lambda m: f'damageMine {m[1]}' + (', from: BENCH' if m[2] else '')), (r'Th(?:is|e) Pokémon also does (\d+) damage to itself', r'damageSelf \1'), (r'Do (\d+) damage to this Pokémon', r'damageSelf \1'), (r'Do (\d+) damage to ' + OPP, r'damageOppActive \1'), (r'Do (\d+) damage to the Attacking Pokémon', r'damageAttacker \1'),
      (r"Do (\d+) damage to 1 of your opponent's (Benched )?Pokémon", lambda m: f'damageChosen {m[1]}, from: ' + ('OPP_BENCH' if m[2] else 'OPP_ANY')), (r"This attack does (\d+) damage to 1 of your opponent's Pokémon for each Energy attached to that Pokémon", lambda m: None),
      (r"(\d) of your opponent's (Benched )?Pokémon is chosen at random (\d+) times\. For each time a Pokémon was chosen, (?:also )?do (\d+) damage to it", lambda m: f'damageRandom {m[4]}, {m[3]}, from: ' + ('OPP_BENCH' if m[2] else 'OPP_ANY')), (r"1 of your opponent's (Benched )?Pokémon is chosen at random\. (?:Do (\d+) damage to it|This attack also does (\d+) damage to it)", lambda m: f'damageRandom {m[2] or m[3]}, 1, from: ' + ('OPP_BENCH' if m[1] else 'OPP_ANY')),
      (r"1 of your opponent's Pokémon is chosen at random for each \{(\w)\} Energy attached to this Pokémon\. For each time a Pokémon was chosen, do (\d+) damage to it", lambda m: f'damageRandom {m[2]}, energyOnSelf({q(ty(m[1]))}), from: OPP_ANY'),
      (r"1 other Pokémon \(either yours or your opponent's\) is chosen at random (\d+) times?\. (?:For each time a Pokémon was chosen, do (\d+) damage to it|Do (\d+) damage to the chosen Pokémon)", lambda m: f'damageRandom {m[2] or m[3]}, {m[1]}, from: OTHERS'),
      (r'Switch this Pokémon with 1 of your Benched (.+)', lambda m: (lambda w: None if w is None else 'switchSelf' + ((' where: ' + w) if w else ''))(who(m[1]))), (r"Switch out your opponent's Active (Basic )?Pokémon to the Bench", lambda m: 'if oppActiveBasic { oppSwitch }' if m[1] else 'oppSwitch'), (r"Switch in 1 of your opponent's Benched (.+) to the Active Spot", lambda m: (lambda w: None if w is None else 'gustWhere' + ((' where: ' + w) if w else ''))(who(m[1]))),
      (r'Switch it with your Active Pokémon', 'switchSelfIn'), (r'Switch your Active \{(\w)\} Pokémon with 1 of your Benched Pokémon', lambda m: f'if activeIsType({q(ty(m[1]))}) {{ switchSelf }}'),
      (rf'Take {N} \{{(\w)\}} Energy from your Energy Zone and attach (?:it|them) to this Pokémon', lambda m: f'attachFromZone {num(m[1])}, energyType: {q(ty(m[2]))}'), (r'Take a \{(\w)\} and a \{(\w)\} Energy from your Energy Zone and attach them to this Pokémon', lambda m: '; '.join(f'attachFromZone 1, energyType: {q(ty(x))}' for x in m.groups())), (r'Produce a \{(\w)\} Energy from your Energy Zone and attach it to this Pokémon', lambda m: f'attachFromZone {by}, energyType: {q(ty(m[1]))}'),
      (rf'Take {N} \{{(\w)\}} Energy from your Energy Zone and attach (?:it|them) to 1 of your (Benched )?(.+)', lambda m: (lambda w: None if w is None else f'attachPick {num(m[1])}, energyType: {q(ty(m[2]))}' + (', to: BENCH' if m[3] else '') + wh(w))(who(m[4]))), (r'Take a \{(\w)\} Energy from your Energy Zone and attach it to ([A-Z][\w ]+ or [\w ]+)', lambda m: (lambda w: w and f'attachPick 1, energyType: {q(ty(m[1]))}{wh(w)}')(who(m[2]))),
      (r'Take a \{(\w)\} Energy from your Energy Zone and attach it to (?:the|your Active) \{(\w)\} Pokémon(?: in the Active Spot)?', lambda m: f'if activeIsType({q(ty(m[2]))}) {{ attachFromZone 1, energyType: {q(ty(m[1]))}, to: ACTIVE }}'), (r'Take (\d+) \{(\w)\} Energy from your Energy Zone and attach it to your (Benched )?(.+) in any way you like', lambda m: (lambda w: None if w is None else f'attachPick {m[1]}, energyType: {q(ty(m[2]))}, spread: 1' + (', to: BENCH' if m[3] else '') + wh(w))(who(m[4]))),
      (r'Take an amount of \{(\w)\} Energy from your Energy Zone equal to the number of heads and attach it to your Benched (.+) in any way you like', lambda m: (lambda w: None if w is None else f'attachPick h, energyType: {q(ty(m[1]))}, spread: 1, to: BENCH{wh(w)}')(who(m[2]))), (r'Choose (\d) of your Benched Pokémon\. For each of those Pokémon, take a \{(\w)\} Energy from your Energy Zone and attach it to that Pokémon', lambda m: f'attachPick {m[1]}, energyType: {q(ty(m[2]))}, differ: 1, to: BENCH'),
      (r'Attach a \{(\w)\} Energy from your discard pile to this Pokémon', lambda m: f'fromDiscard 1, energyType: {q(ty(m[1]))}'), (r'Draw (a card|(\d+) cards)', lambda m: f'draw {m[2] or 1}'), (r'Draw a card for each (.+)', lambda m: (lambda c: c and f'draw {c}')(count(m[1]))), (r'Draw cards until you have the same number of cards in your hand as your opponent', 'draw oppHandSize - handSize'),
      (r"Shuffle your hand into your deck\. Draw a card for each card in your opponent's hand", 'shuffleHandDraw oppHandSize'), (rf'Put {N} random (.+) from your deck into your hand', lambda m: (lambda w: w and f'takeRandom {num(m[1])}, where: {w}')(cards_of(m[2]))), (rf'Put {N} random (.+) from your deck onto your Bench', lambda m: (lambda w: w and f'benchRandom {num(m[1])}, where: {w}')(cards_of(m[2]))),
      (rf'Put {N} random (.+) from your discard pile into your hand', lambda m: (lambda w: w and f'fromPile {num(m[1])}, where: {w}')(cards_of(m[2]))), (r'Put an? (.+) from your discard pile into your hand', lambda m: (lambda w: w and f'fromPile 1, pick: 1, where: {w}')(cards_of(m[1]))), (r'Put a random card from your deck that evolves from this Pokémon onto this Pokémon to evolve it', 'evolveRandom'),
      (r"Discard the top (?:(\d+) cards|card) of your opponent's deck", lambda m: f'millOpp {m[1] or 1} * {by}'), (r'Discard the top (?:(\d+) cards|card) of your deck', lambda m: f'millSelf {m[1] or 1}'), (r"Discard the top (\d+) cards of each player's deck", r'millSelf \1; millOpp \1'), (r"Discard a random (.+) from your opponent's hand", lambda m: (lambda w: w and f'oppRandomDiscard 1, where: {w}')(cards_of(m[1]))),
      (r"Your opponent reveals a random card from their hand and shuffles it into their deck", 'oppRandomToDeck 1'), (r"Look at a random card from your opponent's hand and shuffle it into their deck", 'oppRandomToDeck 1'), (r"A card is chosen at random from your opponent's hand\. Your opponent reveals that card and shuffles it into their deck", f'oppRandomToDeck {by}'), (r"Your opponent reveals their hand\. Choose a card you find there and shuffle it into your opponent's deck", 'oppHandToDeck'), (r'Your opponent reveals their hand\. Choose a Supporter card you find there and discard it', 'oppHandDiscard 1, where: isSupporter'),
      (r'Your opponent reveals? their hand|Have your opponent reveal their hand', 'revealHand'), (r'Look at the top card of your deck', 'peek 1'), (r'Discard all Pokémon Tools from ' + OPP, 'discardOppTools'), (r'Discard a Stadium in play', 'discardStadium'), (r'If your opponent has a Stadium in play, discard it', 'if oppStadium { discardStadium }'), (r'Each player draws a card', 'draw 1; oppDraw 1'),
      (r"During your opponent's next turn, this Pokémon takes [-−](\d+) damage from attacks", lambda m: fx('TAKE_LESS', f', n: {m[1]}', 'SELF')), (r"During your opponent's next turn, this Pokémon takes [-−](\d+) damage from attacks from your opponent's Pokémon ex", lambda m: fx('TAKE_LESS_EX', f', n: {m[1]}', 'SELF')), (r"During your opponent's next turn, this Pokémon takes \+(\d+) damage from attacks", lambda m: fx('TAKE_MORE', f', n: {m[1]}', 'SELF')),
      (r"During your opponent's next turn, this Pokémon has no Weakness", fx('NO_WEAK', '', 'SELF')), (r"During your opponent's next turn, this Pokémon takes [-−](\d+) damage from attacks and has no Weakness", lambda m: fx('TAKE_LESS', f', n: {m[1]}', 'SELF') + '; ' + fx('NO_WEAK', '', 'SELF')),
      (r"During your opponent's next turn, prevent all damage from—and effects of—attacks done to this Pokémon", fx('IMMUNE', '', 'SELF')), (r"During your opponent's next turn, prevent all damage done to this Pokémon by attacks", fx('PREVENT', '', 'SELF')), (r"Prevent all damage done to this Pokémon by attacks from Basic Pokémon during your opponent's next turn", fx('PREVENT_BASIC', '', 'SELF')), (r"During your opponent's next turn, prevent all damage done to this Pokémon by attacks if that damage is (\d+) or less", lambda m: fx('SMALL_PROOF', f', n: {m[1]}', 'SELF')),
      (r"During your opponent's next turn, (?:the Defending|that) Pokémon can't retreat", fx('NO_RETREAT')), (r"During your opponent's next turn, the Defending Pokémon can't attack|The Defending Pokémon can't attack during your opponent's next turn", fx('NO_ATTACK')), (r"If the Defending Pokémon is a Basic Pokémon, it can't attack during your opponent's next turn", 'if oppActiveBasic { ' + fx('NO_ATTACK') + ' }'),
      (r"During your opponent's next turn, attacks used by the Defending Pokémon do [-−](\d+) damage", lambda m: fx('WEAKEN', f', n: {m[1]}')), (r"During your opponent's next turn, attacks used by the Defending Pokémon cost (\d+) \{C\} more", lambda m: fx('COST_MORE', f', n: {m[1]}')), (r"During your opponent's next turn, attacks used by the Defending Pokémon cost (\d+) \{C\} more, and its Retreat Cost is (\d+) \{C\} more", lambda m: fx('COST_MORE', f', n: {m[1]}') + '; ' + fx('RETREAT_MORE', f', n: {m[2]}')),
      (r"During your opponent's next turn, if the Defending Pokémon tries to use an attack, your opponent flips a coin\. If tails, that attack doesn't happen", fx('ATTACK_FLIP')), (r"If the Defending Pokémon tries to use an attack, your opponent flips a coin\. If tails, that attack doesn't happen\. This effect lasts until the Defending Pokémon leaves the Active Spot, and it doesn't stack", fx('ATTACK_FLIP', '', 'OPP_ACTIVE', 99)),
      (r"During your opponent's next turn, if this Pokémon is damaged by an attack, do (\d+) damage to the Attacking Pokémon", lambda m: fx('THORNS', f', n: {m[1]}', 'SELF')), (r"Your opponent can't use any Supporter cards from their hand during their next turn", 'lock "supporter"'), (r"During your opponent's next turn, they can't play any Item cards from their hand", 'lock "item"'), (r"During your opponent's next turn, they can't (?:play|use) any Trainer cards from their hand", 'lock "trainer"'),
      (r"During your opponent's next turn, they can't take any Energy from their Energy Zone to attach to their Active Pokémon", 'lock "activeEnergy"'), (r"During your opponent's next turn, they can't play any Pokémon from their hand to evolve their Pokémon", 'lock "evolve"'), (r"During your opponent's next turn, they can't get any points", 'lock "points"'),
      (r"During your next turn, this Pokémon can't attack", fx('NO_ATTACK', '', 'SELF', 2)), (r"During your next turn, this Pokémon can't use (.+)", lambda m: fx('NO_MOVE', f', s: {q(m[1])}', 'SELF', 2)), (r"During your next turn, this Pokémon's (.+) attack does \+(\d+) damage", lambda m: fx('PLUS', f', n: {m[2]}, s: {q(m[1])}', 'SELF', 2)), (r"Until this Pokémon leaves the Active Spot, this Pokémon's (.+) attack does \+(\d+) damage\. This effect stacks", lambda m: fx('PLUS', f', n: {m[2]}, s: {q(m[1])}', 'SELF', 99)),
      (r'During your next turn, attacks used by your (?:\{(\w)\} )?Pokémon do \+(\d+) damage to ' + OPP, lambda m: f'teamNextTurn {m[2]}' + (f', type: {q(ty(m[1]))}' if m[1] else '')), (r'During your next turn, the Defending Pokémon takes \+(\d+) damage from attacks', lambda m: fx('TAKE_MORE', f', n: {m[1]}', 'OPP_ACTIVE', 2)),
      (r'The Defending Pokémon loses all Abilities\. This effect lasts until the Defending Pokémon leaves the Active Spot', fx('NO_ABILITY', '', 'OPP_ACTIVE', 99)), (r"At the end of your opponent's next turn, do (\d+) damage to the Defending Pokémon", r'laterDamage \1'), (r"At the end of your opponent's next turn, Knock Out the Defending Pokémon", 'laterDamage ALL'),
      (r"Choose a spot from among your opponent's Active Spot and Bench\. At the end of your opponent's next turn, do (\d+) damage to the Pokémon in the spot you chose", r'laterDamage \1, pick: 1'), (r"Choose a spot from among your opponent's Active Spot and Bench\. At the end of your opponent's next turn, Knock Out the Pokémon in the spot you chose", 'laterDamage ALL, pick: 1'),
      (r"Choose 1 of your opponent's Active Pokémon's attacks and use it as this attack", 'copyAttack from: OPP'), (r"Choose 1 of your opponent's Pokémon's attacks and use it as this attack\. If this Pokémon doesn't have the necessary Energy to use that attack, this attack does nothing", 'copyAttack from: OPP_ANY, pay: 1'), (r"Choose 1 of your Benched Pokémon's attacks, except any Pokémon ex, and use it as this attack\. If this Pokémon doesn't have the necessary Energy to use that attack, this attack does nothing", 'copyAttack from: BENCH, pay: 1, where: !isEx'),
      (r"Your opponent shuffles their Active Pokémon into their deck", 'shuffleAway from: OPP'), (r"Put your opponent's Active Pokémon into their hand", 'bounce from: OPP'), (r"Discard your opponent's Active Pokémon", 'discardMon from: OPP'), (r"(?:Knock Out your opponent's Active Pokémon|Your opponent's Active Pokémon is Knocked Out|The Attacking Pokémon is Knocked Out)", 'koOpp'), (r"Your opponent's Active Pokémon's remaining HP is now (\d+)", r'hpBecomes \1'),
      (r'You may shuffle this Pokémon and all attached cards into your deck', 'may "Shuffle this Pokémon into your deck?"; if yes == 1 { shuffleAway from: SELF }'), (r'Shuffle this Pokémon(?: and all attached cards)? into your deck', 'shuffleAway from: SELF'), (r'You may switch this Pokémon with 1 of your Benched Pokémon', 'if benchSize >= 1 { may "Switch this Pokémon?"; if yes == 1 { switchSelf } }'),
      (r"Halve your opponent's Active Pokémon's remaining HP, rounded down", 'hpBecomes (oppHpLeft / 20) * 10'), (r"If your opponent's Active Pokémon is an evolved Pokémon, devolve it by putting the highest Stage Evolution card on it into your opponent's hand", 'devolveOpp'), (r'This Pokémon recovers from all Special Conditions', 'cureSelf'), (r'Remove a random Special Condition from your Active Pokémon', 'cureOne'),
      (r'Move all Energy from this Pokémon to 1 of your Benched Pokémon', 'moveToBench ALL'), (r'Move all \{(\w)\} Energy from this Pokémon to 1 of your Benched Pokémon', lambda m: f'moveToBench ALL, energyType: {q(ty(m[1]))}'), (r'Move (\d+) \{(\w)\} Energy from this Pokémon to 1 of your Benched Pokémon', lambda m: f'moveToBench {m[1]}, energyType: {q(ty(m[2]))}'), (r'Move all \{(\w)\} Energy from each of your Pokémon to this Pokémon', lambda m: f'gatherEnergy energyType: {q(ty(m[1]))}'),
      (r'Move all \{(\w)\} Energy from 1 of your Benched \{\w\} Pokémon to your Active Pokémon', lambda m: f'moveToActive energyType: {q(ty(m[1]))}'),
      (r"1 Special Condition from among (.+) is chosen at random, and your opponent's Active Pokémon is now affected by that Special Condition\. Any Special Conditions already affecting that Pokémon will not be chosen", lambda m: 'randomCondition ' + q('|'.join(x.lower() for x in names(m[1])))),
      (r"This attack's damage isn't affected by Weakness or by any effects on " + OPP, 'pure 1'), (r"This attack's damage isn't affected by any effects on " + OPP, 'pure 2')]
    for a, b in R:
        m = re.fullmatch(a, s)
        if m:
            z = b(m) if callable(b) else m.expand(b) if '\\' in b else b
            return z if z else None
FIRST = ('pure', 'discardOppTools', 'gustWhere')
def tidy(t):
    t = re.sub(r'\((?:Your opponent chooses|You still|Existing)[^)]*\)', '', t).replace('’', "'"); t = re.sub(r'([.)])(?=[A-Z])', r'\1 ', t); return re.sub(r'\s+', ' ', t).strip()
def attack(text, dmg):
    text = tidy(text); D = str(int(re.match(r'\d*', dmg)[0] or 0)); pre, post, only, flips = [], [], [], 0; base = D
    # wordings that only make sense as a whole
    m = re.fullmatch(r"Your opponent's Active Pokémon is now Poisoned\. Do (\d+) damage to this Pokémon instead of the usual amount for this Special Condition\.", text)
    if m: return f'damage {D}; applyStatus POISONED; addEffect TOXIC, on: OPP_ACTIVE, turns: 99, n: {int(m[1]) - 10}'
    m = re.fullmatch(r"Switch in 1 of your opponent's Benched Pokémon to the Active Spot\. If you do, this attack does (\d+) damage to the new Active Pokémon\.", text)
    if m: return f'if oppBenchSize >= 1 {{ gustWhere; damage {m[1]} }}'
    m = re.fullmatch(r'Reveal all of your Pokémon in play and in your hand that have the (.+) attack, and this attack does (\d+) damage for each Pokémon you revealed in this way\.', text)
    if m: return f'damage {m[2]} * (countInPlayWhere(hasMove({q(m[1])})) + inHand(hasMove({q(m[1])})))'
    m = re.fullmatch(r'Reveal the top (\d+) cards of your deck\. This attack does (\d+) damage for each Pokémon (?:with a Retreat Cost of (\d+) or more you find there|you find there that has “(.+)” in its name)\. Shuffle the revealed cards back into your deck\.', text)
    if m: return f'revealTop {m[1]}, where: isPokemon && ' + (f'retreatOf >= {m[3]}' if m[3] else f'nameHas({q(m[4])})') + f'; damage {m[2]} * found'
    m = re.fullmatch(r'You may discard any number of your Benched \{(\w)\} Pokémon\. .*', text)
    if m: return None
    m = re.fullmatch(r"If your opponent's Pokémon is Knocked Out by damage from this attack, this Pokémon also does (\d+) damage to itself\.", text)
    if m: return f'damage {D}; if oppHpLeft <= 0 {{ damageSelf {m[1]} }}'
    m = re.fullmatch(r"You can use this attack only if you have (\w+) and (\w+) on your Bench\. Discard all Energy from this Pokémon\.", text)
    if m: return ('REQ', f'countInPlayWhere(!isActive && nameIs({q(m[1])})) >= 1 && countInPlayWhere(!isActive && nameIs({q(m[2])})) >= 1', f'damage {D}; discardEnergy ALL')
    m = re.fullmatch(r"This attack does (\d+) damage to 1 of your opponent's Pokémon for each Energy attached to that Pokémon\.", text)
    if m: return None
    text = re.sub(r'^During this turn, if', 'If', text)
    S = re.split(r'(?<=[.)]) (?=[A-Z0-9])', text); i = 0
    while i < len(S):
        # take the longest run of sentences that one rule covers
        s = S[i]; done = False
        for j in range(min(len(S), i + 4), i + 1, -1):
            z = step(' '.join(S[i:j]))
            if z: post.append(z); i = j; done = True; break
        if done: continue
        i += 1; s = s.rstrip('.').strip()
        m = re.fullmatch(r'Flip (a coin|(\d+) coins)(?: until you get (tails))?(?: for each (.+))?', s)
        if m:
            if flips: return None
            flips = 1; n = m[2] or '1'
            if m[4]:
                n = count(m[4])
                if not n: return None
            pre.append('flipUntil' if m[3] else f'flip {n}'); allc = n; continue
        c, r = None, s; by = '1'
        m = re.fullmatch(r'For each heads, (.+)', s)
        if m:
            if not flips: return None
            r, by = m[1], 'h'
            z = step(r[0].upper() + r[1:], 'h')
            if not z and i < len(S): z = step(r[0].upper() + r[1:] + '. ' + S[i], 'h'); i += bool(z)
            if not z or ' h' not in z: return None
            post.append(f'if h >= 1 {{ {z} }}'); continue
        m = re.fullmatch(r'If (all of them|at least (\d+) of them|(\d+) of them|both of them) (?:is|are) (heads|tails), (.+)', s)
        if m:
            c = (f'h >= {m[2]}' if m[2] else f'h == {m[3]}' if m[3] else f'h == {allc if m[4] == "heads" else 0}'); r = m[5]
        else:
            m = re.fullmatch(r'If (.+?), (?=(?:this attack|this Pokémon|your opponent\'s|heal|discard|during|the|take|put|switch|prevent|draw|choose|your opponent))(.+)', s)
            if m:
                c = cond(m[1]); r = m[2]
                if not c:
                    z = step(s)
                    if not z: return None
                    post.append(z); continue
                if ('h ' in c and c[:2] == 'h ') and not flips: return None
        if c is None and re.match(r'If ', s):
            z = step(s)
            if not z: return None
            post.append(z); continue
        parts = re.split(r', and (?=(?:this attack|your opponent\'s))', r) if c or re.match(r'Discard|This attack', r) else [r]
        for r in parts:
            r = r[0].upper() + r[1:]
            if r == 'This attack does nothing':
                if c: only.append(c); continue
                return None
            m = re.fullmatch(r'This attack does (\d+) more damage', r)
            if m and c: base += f' + ifElse({c}, {m[1]}, 0)'; continue
            m = re.fullmatch(r'This attack does [-−](\d+) damage', r)
            if m and c: base += f' - ifElse({c}, {m[1]}, 0)'; continue
            m = re.fullmatch(r'This attack does (\d+) (more )?damage for each (.+)', r)
            if m:
                if m[3] == 'heads' and not flips: return None
                n = count(m[3])
                if not n or c: return None
                base = (base if m[2] else '0') + f' + {m[1]} * {n}'; continue
            m = re.fullmatch(r'This attack does (\d+) damage to your opponent\'s Active Pokémon', r)
            if m and c: base += f' + ifElse({c}, {m[1]}, 0)'; continue
            if r == 'This attack does more damage equal to the damage this Pokémon has on it': base += ' + selfDamage'; continue
            if r == "This attack does damage to your opponent's Active Pokémon equal to the damage this Pokémon has on it": base = 'selfDamage'; continue
            if r == "This attack does damage to your opponent's Active Pokémon equal to this Pokémon's remaining HP": base = 'selfHpLeft'; continue
            if r == "This attack's damage is reduced by the amount of damage this Pokémon has on it": base += ' - selfDamage'; continue
            if r.startswith('Before doing damage, '): 
                z = step(r[21:]); 
                if not z: return None
                pre.append(z); continue
            m = re.fullmatch(r"Discard (a|\d+) cards? from your hand", r)
            if m and i < len(S) and re.fullmatch(r"If you can't(?: discard \d+ cards)?, this attack does nothing\.", S[i]):
                pre.append(f'discardHand {num(m[1])}'); only.append(f'paid < {num(m[1])}'); i += 1; continue
            z = step(r)
            if not z: return None
            post.append(f'if {c} {{ {z} }}' if c else z)
    first = [z for z in post if z.split()[0] in FIRST[:1]]; post = [z for z in post if z not in first]
    body = first + ([f'damage {base}'] if base != '0' else []) + post
    if only: body = ['if ' + ' && '.join(f'!({c})' for c in only) + ' { ' + '; '.join(body) + ' }'] if body else body
    return '; '.join(pre + body) or None

def ability(text):
    t = tidy(text).rstrip('.'); t = t.replace('you may use this Ability. ', 'you may ').replace('when you play this card from', 'when you play this Pokémon from')
    A = 'If this Pokémon is in the Active Spot and is '; HIT = "damage from an attack from your opponent's Pokémon"
    low = lambda s: step(s[0].upper() + s[1:])
    def flipstep(s):
        m = re.fullmatch(r'[Ff]lip a coin\. If heads, (.+)', s)
        if m: z = low(m[1]); return z and f'flip 1; if h == 1 {{ {z} }}'
        m = re.fullmatch(r'(.+)\. If you do, (?:discard a random Energy from that Pokémon)', s)
        if m: z = low(m[1]); return z and z + '; if healed > 0 { pickedDiscard 1 }'
        m = re.fullmatch(r'(.+)\. If you do, (do \d+ damage to this Pokémon)', s)
        if m: z, y = low(m[1]), low(m[2]); return z and y and f'{z}; {y}'
        return low(s)
    fixed = {"Your Active Pokémon has no Retreat Cost": 'activeRetreatLess 9', "This Pokémon can't be affected by any Special Conditions": 'statusProof 1', "This Pokémon can't be Asleep": 'sleepProof 1', "Prevent all effects of attacks used by your opponent's Pokémon done to this Pokémon": 'effectProof 1', "Prevent all damage done to this Pokémon by attacks from your opponent's Pokémon ex": 'exProof 1',
      "Pokémon (both yours and your opponent's) can't be healed": 'noHealing', "As long as this Pokémon is in the Active Spot, your opponent can't use any Supporter cards from their hand": 'noSupporters', "Your opponent can't play any Pokémon from their hand to evolve their Active Pokémon": None, "As long as this Pokémon is in the Active Spot, your opponent can't play any Stadium cards from their hand": 'noStadiums',
      "As long as this Pokémon is on your Bench, prevent all damage done to this Pokémon by attacks": 'benchProof 1', "As long as this Pokémon is in play, each player can't attach any Pokémon Tools from their hand": 'noTools', "When this Pokémon is first damaged by an attack after coming into play, prevent that damage": 'disguise 1', "If any damage is done to this Pokémon by attacks, flip a coin. If heads, prevent that damage": 'coinGuard 999',
      "When this Pokémon is Knocked Out, flip a coin. If heads, your opponent can't get any points for it": 'coinNoPoints 1', "If this Pokémon would be Knocked Out by damage from an attack, flip a coin. If heads, this Pokémon is not Knocked Out, and its remaining HP becomes 10": 'guts 1', "As long as this Pokémon is in the Active Spot, whenever you attach an Energy from your Energy Zone to it, it is now Asleep": 'when ZONE_ENERGY, { if selfIsActive { applyStatus ASLEEP, on: SELF } }',
      "Each of your Pokémon that has any Energy attached recovers from all Special Conditions and can't be affected by any Special Conditions": 'statusProofTeam 1, where: hasAnyEnergy', "This Pokémon can evolve into any Pokémon that evolves from Eevee if you play it from your hand onto this Pokémon. (This Pokémon can't evolve during your first turn or the turn you play it.)": 'eeveeEvolve',
      "If you don't have Regirock, Regice, and Registeel on your Bench, this Pokémon can't attack": 'cantAttack 1, cond: countInPlayWhere(!isActive && nameIs("Regirock")) == 0 || countInPlayWhere(!isActive && nameIs("Regice")) == 0 || countInPlayWhere(!isActive && nameIs("Registeel")) == 0',
      "Whenever you attach an Energy from your Energy Zone to this Pokémon, put a random card from your deck that evolves from this Pokémon onto this Pokémon to evolve it": 'when ZONE_ENERGY, { evolveRandom }', "During your first turn, this Pokémon has no Retreat Cost": 'retreatLess 9, cond: myFirstTurn', "Your Active Dondozo has no Retreat Cost": 'activeRetreatLess 9, where: nameIs("Dondozo")',
      "If this Pokémon is in the Active Spot and is damaged by an attack from your opponent's Pokémon, the Attacking Pokémon is now Poisoned": 'when DAMAGED, { if selfIsActive { applyStatus POISONED } }', "If your opponent's Pokémon is Knocked Out by damage from this Pokémon's attacks, during your opponent's next turn, prevent all damage from—and effects of—attacks done to this Pokémon": 'when KO_FOE, { addEffect IMMUNE, on: SELF, turns: 1 }',
      "This Ability works if you have any Unown in play with an Ability other than GUARD. All of your Pokémon take -10 damage from attacks from your opponent's Pokémon": None}
    if t in fixed: return fixed[t]
    c = None; m = re.fullmatch(r'If (.+?), ((?:this Pokémon|attacks used by this|it)\b.+)', t)
    if m and not t.startswith(A) and cond(m[1]): c, rest = cond(m[1]), m[2]
    elif m and m[1] == 'this Pokémon has any Energy attached': c, rest = 'selfEnergy >= 1', m[2]
    elif m and m[1] == 'this Pokémon has full HP': c, rest = 'selfDamage == 0', m[2]
    else: rest = t
    rest = rest[0].upper() + rest[1:]; tail = f', cond: {c}' if c else ''
    P = [(r"(?:This Pokémon|It) takes [-−](\d+) damage from attacks(?: from your opponent's Pokémon)?", lambda m: f'takeLess {m[1]}'), (r'This Pokémon takes [-−](\d+) damage from attacks from \{(\w)\}(?: or \{(\w)\})? Pokémon', lambda m: '\n        '.join(f'takeLessFrom{ty(x)} {m[1]}' for x in (m[2], m[3]) if x)), (r'(?:This Pokémon|It) has no Retreat Cost', lambda m: 'retreatLess 9'), (r"This Pokémon's Retreat Cost is (\d) less", lambda m: f'retreatLess {m[1]}'),
      (r'Attacks used by this Pokémon do \+(\d+) damage to ' + OPP, lambda m: f'boostSelf {m[1]}'), (r'Attacks used by this Pokémon cost (\d) less \{C\} Energy', lambda m: f'costLess {m[1]}'), (r'This Pokémon gets \+(\d+) HP for each \{(\w)\} Energy attached to it', lambda m: f'hpBonus {m[1]} * energyOnSelf({q(ty(m[2]))})'), (r'If any damage is done to this Pokémon by attacks, flip a coin\. If heads, this Pokémon takes [-−](\d+) damage from that attack', lambda m: f'coinGuard {m[1]}')]
    for a, b in P:
        m = re.fullmatch(a, rest)
        if m: return b(m) + tail if '\n' not in b(m) else (None if c else b(m))
    if c: return None
    P = [(r'Each of your \{(\w)\} Pokémon gets \+(\d+) HP', lambda m: f'hpBonusTeam {m[2]}, type: {q(ty(m[1]))}'), (r"Your opponent's Active Pokémon's Retreat Cost is (\d) more", lambda m: f'retreatMoreOpp {m[1]}'), (r"As long as this Pokémon is in the Active Spot, attacks used by your opponent's Active Pokémon cost (\d) \{C\} more", lambda m: f'costMoreOpp {m[1]}, cond: selfIsActive'), (r"As long as this Pokémon is in the Active Spot, attacks used by your opponent's Active Pokémon do [-−](\d+) damage", lambda m: f'weakenOppOpp {m[1]}, cond: selfIsActive'),
      (r"Your opponent's Active Pokémon takes \+(\d+) damage from being Poisoned", lambda m: f'poisonMoreOpp {m[1]}'), (r"As long as this Pokémon is on your Bench, your Active Basic Pokémon's Retreat Cost is (\d) less", lambda m: f'activeRetreatLess {m[1]}, where: isBasic'), (r"As long as this Pokémon is in play, all of your \{(\w)\} Pokémon take [-−](\d+) damage from attacks from your opponent's Pokémon\. This effect doesn't stack", lambda m: f'takeLessTeam {m[2]}, type: {q(ty(m[1]))}, once: 1'),
      (r'As long as this Pokémon is in play, attacks used by your Basic Pokémon do \+(\d+) damage to ' + OPP, lambda m: f'boostDamage {m[1]}, where: isBasic'), (r'Attacks used by your \{(\w)\} Pokémon and \{(\w)\} Pokémon do \+(\d+) damage to ' + OPP, lambda m: f'boostDamage {m[3]}, where: typeIs({q(ty(m[1]))}) || typeIs({q(ty(m[2]))})'), (r"Each of your Pokémon that has any \{(\w)\} Energy attached recovers from all Special Conditions and can't be affected by any Special Conditions", lambda m: f'statusProofTeam 1, where: hasEnergy({q(ty(m[1]))}) >= 1'),
      (r'Attacks used by your Pokémon that evolve from (\w+) do \+(\d+) .*', lambda m: None), (r'As long as this Pokémon is on your Bench, attacks used by your Pokémon that evolve from (\w+) do \+(\d+) damage to ' + OPP, lambda m: f'boostDamage {m[2]}, where: evolvesFrom({q(m[1])})'),
      (re.escape(A) + r"damaged by an attack from your opponent's Pokémon, (.+)", lambda m: (lambda z: z and f'when DAMAGED, {{ if selfIsActive {{ {z} }} }}')(flipstep(m[1]))), (re.escape(A) + 'Knocked Out by ' + HIT + r', (.+)', lambda m: (lambda z: z and f'when KNOCKED_OUT, {{ if selfIsActive {{ {z} }} }}')(flipstep(m[1]))),
      (r'Whenever you attach a \{(\w)\} Energy from your Energy Zone to this Pokémon, (.+)', lambda m: (lambda z: z and f'when ZONE_ENERGY, {{ if attachedType == {q(ty(m[1]))} {{ {z} }} }}')(flipstep(m[2]))), (r'At the end of your turn, if this Pokémon is in the Active Spot, (.+)', lambda m: (lambda z: z and f'when TURN_END, {{ if selfIsActive {{ {z} }} }}')(flipstep(m[1]))), (r'At the beginning of your turn, if this Pokémon is in the Active Spot, (.+)', lambda m: (lambda z: z and f'when TURN_START, {{ if selfIsActive {{ {z} }} }}')(flipstep(m[1]))),
      (r'During Pokémon Checkup, (?:if this Pokémon is in the Active Spot, )(.+)', lambda m: (lambda z: z and f'when CHECKUP, {{ if selfIsActive {{ {z} }} }}')(flipstep(m[1]))), (r'During Pokémon Checkup, (heal .+)', lambda m: (lambda z: z and f'when CHECKUP, {{ {z} }}')(flipstep(m[1]))),
      (r'Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may (.+)', lambda m: (lambda z: z and f'optional\n        when EVOLVED, {{ {z} }}')(flipstep(m[1]))), (r'Once during your turn, when you put this Pokémon from your hand onto your Bench, you may (.+)', lambda m: (lambda z: z and f'optional\n        when PLAYED_FROM_HAND, {{ {z} }}')(flipstep(m[1])))]
    for a, b in P:
        m = re.fullmatch(a, t)
        if m: return b(m)
    m = re.fullmatch(r'(?:If (this Pokémon is in the Active Spot), once during your turn, |Once during your turn, )(?:if (.+?), )?you may (.+)', t)
    if m:
        cs = [cond(x) for x in (m[1], m[2]) if x]
        if None in cs: return None
        b = m[3]; end = ''
        if b.endswith('. If you use this Ability, your turn ends'): b = b[:-len('. If you use this Ability, your turn ends')]; end = '; endTurn'
        z = flipstep(b)
        if not z: return None
        # only offered when it would do something
        need = {'healActive': 'countInPlayWhere(isActive && damaged) >= 1', 'healEach': 'countInPlayWhere(damaged) >= 1', 'healChosen': 'countInPlayWhere(damaged) >= 1', 'oppSwitch': 'oppBenchSize >= 1', 'gustWhere': 'oppBenchSize >= 1', 'draw': 'deckSize >= 1', 'takeRandom': 'deckSize >= 1', 'switchSelf': 'benchSize >= 1', 'fromDiscard': None}
        if z.split()[0] in need and need[z.split()[0]]: cs.append(need[z.split()[0]])
        g = re.search(r'gustWhere where: (.+)$', z)
        if g: cs.append(f'countOppWhere(!isActive && {g[1].rstrip(" }")}) >= 1')
        g = re.search(r'fromDiscard 1, energyType: ("\w+")', z)
        if g: cs.append(f'energyInDiscard({g[1]}) >= 1')
        g = re.match(r'if (.+?) \{', z)
        if g: cs.append(g[1])
        return 'oncePerTurn\n' + (f'        requires {" && ".join(cs)}\n' if cs else '') + f'        onActivate {{ {z}{end} }}'
    return None

if __name__ == '__main__':
    done, half = set(), {}
    for s in parse(open(os.path.join(here, 'effects', 'more.arcana'), encoding='utf8').read()): half[s['args'][0][1]] = {m['args'][0][1] for m in s['args'][1][1] if m['name'] in ('ability', 'move')}
    for f in glob.glob(os.path.join(here, 'effects', '*.arcana')):
        if not f.endswith(('auto.arcana', 'more.arcana')): done |= {s['args'][0][1] for s in parse(open(f, encoding='utf8').read())}
    out, full, left = ['// Written by tools/translate_effects.py from the card text. Do not edit: put corrections in another file.'], 0, []
    for cid, c in cards.items():
        if cid in done or c['kind'] != 'pokemon': continue
        parts, miss = [], 0
        for a in c['abilities']:
            if a['name'] in half.get(cid, ()): continue
            z = ability(a['text']); miss += not z
            if z: parts.append(f'    ability "{a["name"]}", {{\n        {z}\n    }}')
            else: left.append(('ABL', cid, a['text']))
        for a in c['attacks']:
            if not a['text'] or a['name'] in half.get(cid, ()): continue
            z = attack(a['text'], a['damage'] or ''); miss += not z
            if isinstance(z, tuple): parts.append(f'    move "{a["name"]}", {{ requires {z[1]}; onAttack {{ {z[2]} }} }}')
            elif z: parts.append(f'    move "{a["name"]}", {{ onAttack {{ {z} }} }}')
            else: left.append(('ATK', cid, a['text']))
        if parts: out.append(f'// {c["name"]}\neffect "{cid}", {{\n' + '\n'.join(parts) + '\n}')
        full += not miss and bool(parts)
    open(os.path.join(here, 'effects', 'auto.arcana'), 'w', encoding='utf8').write('\n'.join(out) + '\n')
    print(f'{full} Pokémon fully translated, {len(left)} texts left')
    if '-v' in sys.argv: print('\n'.join(f'{a} {b} {c}' for a, b, c in left))
