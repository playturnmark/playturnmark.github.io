# Turnmark formats, v1

## 1. Cards (`data/cards.json`)
Built by `tools/build_cards.py`. Stats and text for every card come from DeckGym (AGPL-3.0), printed damage signs from TCGdex (MIT), and set names from flibustier's database (MIT). Nothing comes from the game's files.

- **`cards`** holds each *playable* card once. Its id is its oldest print, for example `A1-096`, so a reprint never changes it.
- **`prints`** holds every version (full arts, reprints) and points at the playable card. Script a card once and all its prints work.
- **`images`** lists picture sources as URL patterns: TCGdex first, then Limitless TCG for sets TCGdex doesn't have yet. The visitor's browser loads them directly; the site never saves or proxies them. If both fail, Turnmark's own text frame shows.

## 2. Effects (`effects/*.arcana` → `data/effects.json`)
Written in Arcana Native and read by Arcana Forge's own parser. A Turnmark script holds only behaviour, because stats and printed text are already in the card file:

    effect "A1-096", {
        move "Circle Circuit", { onAttack { damage 30 * countInPlayWhere(!isActive && typeIs("Lightning")) } }
    }

- The build turns scripts into syntax trees. The TypeScript engine will run those trees; no script text is ever executed as code.
- It stops if a script names a card or attack that doesn't exist.
- Attacks that only do printed damage need no script.
- Existing Arcana words keep their meaning. Pocket needs these new ones:

| New word | Does |
|---|---|
| `attachFromZone N, energyType:, to:` | takes Energy from the Energy Zone |
| `takeRandom N, where:, from: DECK, to: HAND\|BENCH` | random card from the deck, no choosing |
| `discardRandomEnergy N, from:` | random attached Energy |
| `damageRandom N, times:` | hits random targets several times |

### Ruleset `pocket` (paper value → Pocket value)
Deck 60 → 20 · copies 4 → 2 · opening hand 7 → 5 with a guaranteed Basic · Bench 5 → 3 · 6 Prizes → first to 3 points · Energy cards → Energy Zone, one per turn · Weakness ×2 → +20 · no Resistance. Check edge cases (turn limit, hand limit, first-turn limits, simultaneous knockouts) against the real game before coding them.

## 3. Replays
One JSON object, typed in `src/replay.ts`:

| Field | Holds |
|---|---|
| `engine`, `cards` | versions used |
| `seed` | 128-bit; decides every shuffle, flip and random pick (`src/rng.ts`) |
| `players` | names and decks |
| `answers` | the option picked at each decision. Used to resume, test and branch |
| `events` | what happened. Used for viewing |
| `from` | the replay and turn this game was branched from |

- **Why both lists:** viewing uses events only, so fixing a card later never breaks an old link.
- **Turn links:** `/r/<id>?t=7` shows the board at the end of turn 7. `t=0` is setup.
- **Battle logs:** `toBattleLog()` exports a game as one event per line for replay viewers and video tools.
- **Online fairness:** the server alone holds the seed and hidden cards. It publishes a hash of the seed before the first draw and reveals the seed at the end. `redact()` hides opponent draws during play. Answers and the seed must not be sent to players mid-game either.

## 4. Deck links
`/d/<code>`. The code holds the whole deck, so a link needs no account or database. The set list in `src/deck.ts` may only grow at the end; reordering it would break every shared link. Plain text also imports and exports: `2 Pikachu ex A1 096`.
