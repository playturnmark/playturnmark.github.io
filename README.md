# Turnmark
Non-commercial fan deck tester for Pokémon TCG Pocket. Working name; domain and trademark not checked.

**Done:** deck builder site with search, saved decks, sharing and test hands; card data for every set; replay format with turn links.
**Not built yet:** rules engine, solo games, AI, 2-player server.

Try it: on Windows double-click `START-TURNMARK.bat` (needs Python), or run `npm run site` and open http://localhost:8080

New sets arrive by themselves: `update-cards.yml` checks the card sources every day.

    pip install pyjson5
    npm run effects     # compile card scripts
    npm test            # needs Node 22.6+
    python tools/build_cards.py --deckgym <deckgym-core checkout> --tcgdex <cards-database checkout> --stats <folder with sets.json>

See `docs/FORMATS.md`.

Code: AGPL-3.0 (see LICENSE). Card data: DeckGym (AGPL-3.0), TCGdex and flibustier (both MIT). Pictures load live from TCGdex and Limitless TCG. Not affiliated with or endorsed by The Pokémon Company, Nintendo, Creatures or DeNA; Pokémon names, card text and art belong to their owners.
