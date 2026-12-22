# Changelog

## v0.9.1 (2026-12-22)
- Mega Rayquaza ex + Dragonair joins the top decks. Limitless counts it as two decks, which had kept it off the list.
- Splits like that are now one deck, with their plays and wins added together. Miraidon ex + Magnezone, Suicune ex + Blastoise and Mega Eelektross ex + Raikou ex were split too.
- Togekiss + Mega Kangaskhan ex and Mega Greninja ex + Greninja ex join for the same reason.
- More decks to try, under the top decks: Hoopa ex + Venomoth, Rayquaza ex + Oricorio, Mega Gardevoir ex + Mega Diancie ex with Peculiar Plaza, and the starter deck. Each says whether it comes from a tournament.
- The list now holds every deck with 10 or more plays: 32 right now.
- The daily refresh does the same, and understands Dragon decks that run two Energy types.

## v0.9.0 (2026-12-22)
- 30 top decks, up from 7, led by the most played: all from Legend of the Silver Ocean tournaments. Lugia ex + Piplup ex is one of them.
- New Top decks screen: play count, win rate, where each list finished and when. Search by deck or card, sort by most played or best win rate.
- Play it puts a top deck straight into Play. Edit a copy adds it to your decks.
- Decks played fewer than 30 times are marked as a small sample.
- The top decks can refresh daily once a Limitless access key is added. Without one, the saved list stays.
- Mega Altaria ex + Greninja now runs Psychic Energy only, like the real lists.
- Alolan Muk also hides Abilities from attacks that do more to a Pokémon with one.
- Tests check that every top deck is legal and plays to the end.

## v0.8.0 (2026-12-21)
- Every card in the game now has its effect: the last 95 are done, 2,573 of 2,573.
- Energy that counts twice (Serperior), Pokémon with two types (both Urshifu), and attacks from earlier Evolutions (Celebi, Memory Light).
- Two Tools on one Pokémon (Revavroom), and Tools that go back to the hand or deck (Elesa, Hoopa).
- Flip again choices for Victini and Gholdengo.
- Supporters and attacks borrowed from the other player's cards (Penny, Smeargle, Mew).
- Ultra Beasts, Ancient and Future Pokémon are recognized by the cards that need them.
- Attacks that hit twice (Mega Kangaskhan ex), cost less in some cases (Boltund, Veluza) or get weaker after use (Deoxys).
- Putting deck cards back in any order (Hiker, Morty), and cards that change hands (Team Rocket's Thieving Machine).
- Lucky Mittens now counts for Ambipom.
- The computer player understands the new choices.
- The battle log lists Energy that changes type or owner, and which Tool came off.
- Simulate stays quick: rules that neither deck can use are skipped.
- More tests: what each of the trickiest cards does is checked against its text.

## v0.7.1 (2026-12-21)
- Hold any card to see it nearly full screen: in your hand, on the field, in the card list, in a test hand or in a deck list. On a computer, right-click works too.
- Pinch, scroll or double-tap to zoom in up to 5 times, then drag to move around. Tap outside the card to close.
- Previous and Next arrows step through the rest of your hand or the card list.
- The browser's save image menu no longer appears on cards.
- See card, and tapping a card that has nothing to do, open the same big view. Card details is one tap away.

## v0.7.0 (2026-12-21)
- Card effects: 2,478 of 2,573 cards now do what their text says, up from about 970.
- Attack and Ability text is turned into scripts by rules. Text the rules don't fully understand is left out and named before a game starts.
- 118 Trainer cards added by hand: Supporters, Items, Tools and Stadiums.
- Fossils can be played, evolved and discarded.
- New in the rules: damage reduction and prevention, attack and retreat locks, cost changes, HP boosts, Tools and Stadiums that change the field, copied attacks, delayed damage, discarding from the deck, and more.
- Energy pool on the table beside each player, with this turn's Energy and the next one. Tap it, then tap a Pokémon to attach.
- Attach Energy button under the field.
- Sample replay button in Play, under Open a replay.
- The field shrinks to fit shorter windows so the buttons below it stay in view.
- The battle log also lists Energy lost or moved, revealed cards, Tools removed and cards shuffled away.
- Links made with older rules now say so instead of replaying wrongly. Saved logs still open.
- Tests now play every card in random games and force every attack and Ability.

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
