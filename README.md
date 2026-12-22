# Turnmark
Non-commercial fan deck tester for Pokémon TCG Pocket.

**Done:** deck builder, battle screen, rules engine, computer player, simulator, battle logs, replay links, and top tournament decks.
**Not built yet:** 95 of the 2,573 cards still need their effect text added, and 2-player games online.

Try it: on Windows double-click `START-TURNMARK.bat` (needs Python), or run `npm run site` and open http://localhost:8080

New sets arrive by themselves: `update-cards.yml` checks the card sources every day.

    pip install pyjson5
    npm run effects     # turn card text into scripts and compile them
    npm test            # needs Node 22.6+
    python tools/build_cards.py --deckgym <deckgym-core checkout> --tcgdex <cards-database checkout> --stats <folder with sets.json>

See `docs/FORMATS.md`.

Code: AGPL-3.0 (see LICENSE). Card data: DeckGym (AGPL-3.0), TCGdex and flibustier (both MIT). Tournament decks: Limitless TCG. Pictures load live from TCGdex and Limitless TCG. Not affiliated with or endorsed by The Pokémon Company, Nintendo, Creatures or DeNA; Pokémon names, card text and art belong to their owners.
