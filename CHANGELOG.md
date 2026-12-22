# Changelog

## v0.6.0 (2026-12-21)
- 3D field: standing cards with thickness and shadows on a tilted table, with hanging banners behind it. On by default, with a 3D switch to go back to the flat field.
- The camera leans in for attacks. Attackers lunge, targets get knocked back, and Knocked Out Pokémon fall over.
- Cards slide between spots, spin when they evolve, and deck and discard piles shrink and grow.
- Big damage and healing numbers, and 3D coin flips.
- The stadium card lies on the table.
- Shine on cards, with a rainbow shine on Pokémon ex.
- Sound for attacks of every type, hits, Knock Outs, points, coins, Energy, evolving, healing, cards, turns and winning. All made in code.
- Sound switch, volume slider and optional battle music. Choices are remembered.
- Phones show the field upright, with Player 1 at the bottom. Computers show the sides left and right.
- Fixed Benched Pokémon hidden behind the Active Pokémon, a card hanging off the edge, Energy sinking into the table and hard-to-read HP.

## v0.5.0 (2026-12-21)
- Much bigger field. On a computer the two sides face each other across the whole width.
- Full screen button for the battle.
- Effects for every type: attacks fly across the field and burst on the target. Also Energy, evolving, healing, Knock Outs and winning.
- The field glows in the colors of the two Active Pokémon.
- Attack, Ability and Trainer names slide in as they're used.
- Effects can be switched off, and stay off for people who ask their device for less motion.

## v0.4.1 (2026-12-21)
- Open a replay: choose a saved battle log, or paste a game link or log.
- Saved logs carry the game code, so they reopen as a full game you can play on from.
- Logs written by hand or by other tools open to look through turn by turn.
- Previous turn and Next turn buttons. Looking back shows the hand of whoever's turn it was.

## v0.4.0 (2026-12-21)
- New Play view with a battle screen of Turnmark's own design.
- Watch: the computer plays both decks, with pause, four speeds and hidden or shown hands.
- Play both sides, or play against the computer. Undo any choice.
- Simulate: 100, 500 or 2,000 fast games with win rates, average length and how often going first wins.
- Turn list: look back at any turn, mark turns, and play on from any turn.
- Share links to a whole game or one turn. Save or copy the battle log.
- 7 tournament decks from Legend of the Silver Ocean plus a simple starter deck, in Play and in the deck list.
- Rules engine for Pocket: Energy Zone, evolving, retreating, Weakness, Special Conditions, points, Tools, Stadiums, 30-turn limit.
- 56 new card effects, 60 in total. Cards without one yet are named before a game starts.
- Card ids stay fixed even when an older-dated promo print is added later.
- Menu no longer overlaps the name on narrow screens.

## v0.3.1 (2026-12-21)
- `UPLOAD-TO-GITHUB.bat` for uploading from a Windows PC.
- Cleaner battle log wording and file names.

## v0.3.0 (2026-12-21)
- Card pictures for all 28 sets: TCGdex first, Limitless TCG when TCGdex doesn't have one, Turnmark's text frame if both fail.
- Sharper pictures on phones.
- Daily check that adds new sets and publishes them (`.github/workflows/update-cards.yml`).
- `START-TURNMARK.bat` runs the site on a Windows PC.
- First Partners Mew cards renumbered from 901-903 to 028-030, matching other sites.

## v0.2.0 (2026-12-21)
- Deck builder site: search, filters, card details with every version, saved decks, undo.
- Deck codes, links, text import and export; test hands and opening odds.
- Full card text for every set, from DeckGym. Licence is now AGPL-3.0.
- Card ids now use the oldest print, so reprints never change them.
- GitHub Pages publishing (`.github/workflows/pages.yml`).

## v0.1.0 (2026-12-21)
- Card, effect and replay formats; seeded randomness; turn links; battle log export; 4 sample card scripts.
