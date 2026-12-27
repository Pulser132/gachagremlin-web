# HoYoLAB `avatar/info`: what does the Star Rail roster response contain?

*Researched 2026-12-27 for [#104](https://github.com/Pulser132/gachagremlin-web/issues/104). Sources: open-source client code and test fixtures, and the public JavaScript of HoYoLAB's own battle-records page. No sign-in and no authenticated request was made, so nothing here is confirmed against a live response.*

Labels: **Shown** means a source states or contains it. **Inferred** means it follows from sources but none says it. **Unknown** means no source found settles it.

## Short answer

- **It has everything the planner needs.** `data.avatar_list[]` carries character id, name, Path, element, level, Eidolon, and the equipped Light Cone with Superimposition. (Shown)
- **It should list every owned character**, not just a showcase. HoYoLAB's own "all characters" page is drawn from this one unpaged response. (Shown in code; completeness not checked live)
- **Light Cones appear only as `equip` on a character.** There is no inventory list, so unequipped Light Cones are missing. (Shown)
- **No UID or nickname field appears in any model or fixture.** The UID is in the *request URL* (`role_id`). A roster is still personal data. (Shown for the sources read; needs a real sample)
- **Trailblazer and March 7th have a different `id` per Path** (8001-8010; 1001 and 1224), under one shared name. Whether the list holds every unlocked form or only the active one is **unknown**.
- **Match on ids, never names.** Names follow the page's language, and forms share names. (Shown)
- **Expect roughly 1 to 2.5 MB of JSON** for 60 to 90 characters. (Inferred from fixtures)
- **Wrong copies are easy.** the home screen loads `index`, which also has an `avatar_list` but no Light Cones, and does not load `avatar/info`. (Shown)

## Request

`GET .../hkrpg/api/avatar/info?server=<region>&role_id=<UID>&need_wiki=true`

| Source | Global host and path |
| --- | --- |
| HoYoLAB page, current bundle [P1] | `https://sg-act-public-api.hoyolab.com/event/game_record` + `/hkrpg/api/avatar/info` |
| MehrakBot [M1] | `/event/game_record/hkrpg/api/avatar/info` on its public API host |
| genshin.py [G1] | `https://bbs-api-os.hoyolab.com/game_record/hkrpg/api` + `/avatar/info` |

Several hosts serve the path, so instructions to players should match on `hkrpg/api/avatar/info`, not the full URL.

## Fields

Paths are inside the usual `{ "retcode": 0, "message": "OK", "data": { ... } }` envelope [M2]. Examples are from MehrakBot's fixtures [M3][M4][M5] unless noted.

### Needed by the planner

| JSON path | Meaning | Example |
| --- | --- | --- |
| `data.avatar_list[]` | Characters | array |
| `.id` | Character id, distinct per Path form | `1308` |
| `.name` | Localised name | `"Acheron"` |
| `.base_type` | Path: 1 Destruction, 2 The Hunt, 3 Erudition, 4 Harmony, 5 Nihility, 6 Preservation, 7 Abundance, 8 Remembrance, 9 Elation [G2] | `5` |
| `.element` | Element, lower-case string | `"lightning"` |
| `.element_id` | Numeric element | `8` lightning, `4` ice, `64` imaginary, `1` physical |
| `.level` | Character level | `80` |
| `.rarity` | 4 or 5 | `5` |
| `.rank` | **Eidolon**, 0 to 6 | `0` |
| `.equip` | Equipped Light Cone, or `null` if none | object |
| `.equip.id` | Light Cone id | `23024` |
| `.equip.name` | Localised name | `"Along the Passing Shore"` |
| `.equip.level` | Light Cone level | `80` |
| `.equip.rank` | **Superimposition**, 1 to 5 | `1` |
| `.equip.rarity` | Light Cone rarity | `5` |

`rank` means Eidolon on a character and Superimposition on a Light Cone. An importer that reads both this way is gacha-hub's [H1].

### Also present, not needed

| JSON path | Meaning |
| --- | --- |
| `.icon`, `.image`, `.figure_path`, `.equip.icon` | Art URLs |
| `.equip.desc` | Localised Light Cone text |
| `.relics[]`, `.ornaments[]` | Equipped Relics and Planar Ornaments with stats |
| `.ranks[]`, `.ex_ranks[]` | Eidolon entries with `is_unlocked`; `ex_ranks` only on some characters |
| `.properties[]`, `.skills[]` | Stats and Traces; skill text makes up much of the size |
| `.servant_detail` | Memosprite; `servant_id` is `"0"` when there is none |
| `.cur_enhanced_id`, `.avatar_ld_type`, `.special_skills`, `.series_skill` | In some fixtures only; meaning not documented |
| `data.equip_wiki`, `data.relic_wiki` | Maps of id to HoYoLAB wiki URL |
| `data.property_info`, `data.recommend_property`, `data.relic_properties` | Stat names and relic recommendations [G3] |

Treat every field outside the first table as optional. The fixtures already differ in which ones they have.

## Answers

### Every owned character?

**Shown:**
- The global page's home screen has an owned-character count (`avatar_num`) whose "view detail" link goes to `/hsr/role/all` [P2]. That page calls `avatar/info` and shows `avatar_list` with no paging and no ownership filter [P3].
- The Chinese page takes the whole `avatar_list` and picks the displayed character by `id` locally [P4].
- GGStarRail marks the source `characters: "complete"` [S1], but says it never tested a real login [S2].

**Unknown:** whether anything is left out, for example very new characters. A real sample can compare the list length with the count HoYoLAB displays.

### Unequipped Light Cones?

**No (Shown).** No model or fixture has a Light Cone list, and GGStarRail records coverage as `lightCones: "equipped-only"` [S1]. `equip_wiki` is **not** an inventory; it only maps ids to wiki links. One fixture has 27 such ids beside a single equipped cone, but its characters are one record repeated with edits, so that shows nothing about ownership [M3].

This fits the planned Unused Light Cones list, which only needs cones equipped on banned characters.

### UID or anything identifying?

**Shown:** a key search of six MehrakBot fixtures found no UID, nickname, region, account id or timestamp, and genshin.py's models for this response declare none [G2][G3]. Trailblazer's `name` in the fixtures is `"Trailblazer"`, not a player's nickname [M4].

**Shown:** the UID is in the request's `role_id` parameter [M1]. Copying the *response* avoids it. "Copy as cURL" or a HAR export would include it, along with login cookies.

**Inferred:** a full roster with exact relic stats could act as a fingerprint of an account. Keeping only the first table's fields removes most of that.

Typed models can drop undeclared keys and fixtures may have been cleaned, so the real-sample ticket should search for the tester's own UID and nickname.

### Trailblazer and March 7th?

| Form | Ids |
| --- | --- |
| Trailblazer, Destruction (Physical) | 8001, 8002 |
| Trailblazer, Preservation (Fire) | 8003, 8004 |
| Trailblazer, Harmony (Imaginary) | 8005, 8006 |
| Trailblazer, Remembrance (Ice) | 8007, 8008 |
| Trailblazer, Elation (Lightning) | 8009, 8010 |
| March 7th, Preservation (Ice) | 1001 |
| March 7th, The Hunt (Imaginary) | 1224 |

Ids, Paths and elements are from StarRailRes [R1]. Each Trailblazer pair is the two body types: a public id table labels odd ids Caelus and even ids Stelle [R2]. HoYoLAB uses the same ids: fixtures have `8006` with `base_type` 4 and `8008` with `base_type` 8, both named `"Trailblazer"` [M4][M5].

**Unknown: one entry or several?** One hint favours a single entry per name. MehrakBot builds a dictionary keyed by `name` from the whole list [M6], and C#'s `ToDictionary` throws on duplicate keys, so two "March 7th" entries would break it. That is weak evidence: the bot may simply have the bug, or HoYoLAB may name the forms differently.

The importer should accept either case. Seeing one form should not mark the others as unowned.

### Names in the account's language?

**Shown:** the page sends an `x-rpc-language` header from its own language state [P1], genshin.py takes a `lang` argument for this call [G1], and MehrakBot fixes it to `en-us` [M1]. So the language is that of the page, which may differ from the game's. Ids are numeric and are the safe key.

### How big?

Measured from the fixtures, re-encoded without whitespace [M3][M4][M5]:

| Fixture | Size |
| --- | --- |
| Character with no Light Cone or Relics | about 16 KB |
| Fully equipped characters | about 20 to 27 KB each |

**Inferred:** 60 to 90 characters at 16 to 27 KB is about 1 to 2.4 MB, plus the shared maps. Two other figures bracket this loosely: GGStarRail caps the response at 4 MiB [S3], and a Chinese launcher's comment says one request is "several hundred KB", without saying which game or whether that is compressed [L1]. Other languages will differ.

Set any paste limit well above 2.5 MB, reduce the data to the needed fields before saving, and offer a file as an alternative to pasting.

### Similar requests a player could copy by mistake?

**Yes (Shown).** The global page's code defines 27 `hkrpg/api` paths [P2]. The likely mix-ups:

| Path | Why it is confusing | How to tell |
| --- | --- | --- |
| `index` | Loaded by the home screen; has an `avatar_list` of characters [P2][G4] | Has `stats`; characters have no `equip` |
| `avatar/info` without `need_wiki` | Sent by the all-characters page [P3] | **Probably fine**: that page reads `equip` from it. Accept it |
| `avatar/basic` | Character list on the *Chinese* page [P4] | Has `is_chosen`; not in the global code |
| `challenge*`, `rogue*` | Contain team line-ups, nested per run [G5] | Characters have no `equip` in genshin.py's models |
| `avatar/putOnTop` | Sent when saving the display order | Not a list |
| `note`, `role/basicInfo` | Also loaded by the page | No `avatar_list` |

**The home screen loads `index`, not `avatar/info`.** Its load sequence has no roster call [P2]. The player must open the character page or the all-characters page first.

Suggested check: `retcode` is 0, `data.avatar_list` is a non-empty array, and its entries have numeric `id`, `level`, `rank` and `base_type` plus an `equip` key. An `avatar_list` without `equip` gets a "you copied the overview, open your character list" message. Genshin and Zenless Zone Zero have similar endpoints under other paths, and an unknown id is a sign of the wrong game.

## Open questions for the real-sample check

1. Does the list hold all unlocked forms of Trailblazer and March 7th, or only the active one? What are their `name` values?
2. Does the list length equal the owned count HoYoLAB shows?
3. Does the text contain the tester's UID or nickname anywhere?
4. What is the actual size, and how many characters produced it?
5. Is `equip` `null`, or missing, on a character with no Light Cone?
6. Does the all-characters page's version, without `need_wiki`, keep `equip` in full?

## Sources

HoYoLAB page (public static files fetched 2026-12-27; names contain build hashes and will change):

- [P1] Main bundle, API base and language header: <https://act.hoyolab.com/app/community-game-records-sea/rpg/pc_9d074149.js>
- [P2] Home and character pages: <https://act.hoyolab.com/app/community-game-records-sea/rpg/r_pc_hsr_index_db19bdd5.js>
- [P3] All-characters page: <https://act.hoyolab.com/app/community-game-records-sea/rpg/r_pc_hsr_all_role_8bddf23c.js>
- [P4] Chinese role pages: <https://webstatic.mihoyo.com/app/community-game-records/rpg/rpg-role_46bc74d4d398cdd49516.js> and <https://webstatic.mihoyo.com/app/community-game-records/rpg/rpg-roles_d7c526f632d9e454791f.js>

genshin.py at `adf4c0d`:

- [G1] Client and routes: <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/client/components/chronicle/starrail.py>, <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/client/routes.py>
- [G2] Character models: <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/character.py>
- [G3] Response model: <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/chronicle/characters.py>
- [G4] `index` model: <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/chronicle/stats.py>
- [G5] Endgame and Simulated Universe models: <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/chronicle/challenge.py>, <https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/chronicle/rogue.py>

MehrakBot at `0aaa025`:

- [M1] Client: <https://github.com/GamerYuan/MehrakBot/blob/0aaa0257ce3b4b5fde901e7071b99d4e45551aa8/MehrakBot/Common/Mehrak.GameApi/Hsr/HsrCharacterApiService.cs>
- [M2] Client tests, showing the envelope: <https://github.com/GamerYuan/MehrakBot/blob/0aaa0257ce3b4b5fde901e7071b99d4e45551aa8/MehrakBot/Common/Mehrak.GameApi.Tests/Hsr/HsrCharacterApiServiceTests.cs>
- [M3] List fixture: <https://github.com/GamerYuan/MehrakBot/blob/0aaa0257ce3b4b5fde901e7071b99d4e45551aa8/MehrakBot/Services/Application/Mehrak.Application.Tests/TestData/Hsr/CharList_TestData_1.json>
- [M4] Remembrance Trailblazer fixture: <https://github.com/GamerYuan/MehrakBot/blob/0aaa0257ce3b4b5fde901e7071b99d4e45551aa8/MehrakBot/Services/Application/Mehrak.Application.Tests/TestData/Hsr/Stelle_Remembrance_TestData.json>
- [M5] Other single-character fixtures (Harmony Trailblazer, Acheron, Yao Guang): <https://github.com/GamerYuan/MehrakBot/tree/0aaa0257ce3b4b5fde901e7071b99d4e45551aa8/MehrakBot/Services/Application/Mehrak.Application.Tests/TestData/Hsr>
- [M6] Name-keyed dictionary: <https://github.com/GamerYuan/MehrakBot/blob/0aaa0257ce3b4b5fde901e7071b99d4e45551aa8/MehrakBot/Services/Application/Mehrak.Application/Hsr/Character/HsrCharacterApplicationService.cs>

Others:

- [S1] GGStarRail schema: <https://github.com/Anyrainel/GGStarRail/blob/bd0e9a07a2611f93e3e1ac4b7178aa5699d20c37/src/providers/hoyolab/schema.ts>
- [S2] GGStarRail upstream audit: <https://github.com/Anyrainel/GGStarRail/blob/bd0e9a07a2611f93e3e1ac4b7178aa5699d20c37/docs/audits/hoyolab-upstream-2026-11-07.md>
- [S3] GGStarRail proxy: <https://github.com/Anyrainel/GGStarRail/blob/bd0e9a07a2611f93e3e1ac4b7178aa5699d20c37/worker/importProxy.ts>
- [H1] gacha-hub roster reader: <https://github.com/adam-riffi/gacha-hub/blob/c4ef80de57a0c5f4a8ee96f338d22884693d0095/packages/shared/src/roster.ts>
- [L1] HuaXiaoLing-Launcher roster code: <https://github.com/Sparkle0v0Hxl/HuaXiaoLing-Launcher/blob/bfce129bcf95d39e71cefa9260385af200772896/electron/roster.js>
- [R1] StarRailRes character index: <https://github.com/Mar-7th/StarRailRes/blob/master/index_min/en/characters.json>
- [R2] hsr-relic-agent id table: <https://github.com/chenxizhao-cs/hsr-relic-agent/blob/main/research/character-relic-data-sources.md>

A copy-and-paste importer built on this same response already exists, if a working example helps: [GaC-srtool](https://github.com/CAtlas0784/GaC-srtool/blob/6c14951f246bc9300f17b55803cada9d2092ca41/js/hoyolab-import.js).
