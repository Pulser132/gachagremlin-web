# Isee's Odyssey: what the Star Rail wiki can supply

*Researched 2026-12-27 against the live `honkai-star-rail.fandom.com` API, for
issue #105 (part of #103).*

## Short answer

- **The wiki has no Isee's Odyssey data yet.** It has one paragraph, under the
  name "Isee's Journey". Everything below about its future pages is inferred
  from the four existing modes.
- **Stage pages are parseable wikitext.** Dates, enemy names and *recommended
  types* are template parameters. Per-enemy weaknesses are not in the stage
  wikitext.
- **Weaknesses come from each enemy's page** (`{{Enemy Infobox|weakness=...}}`),
  with `Module:Card/enemies` as a one-request bulk copy that can lag.
- **Established modes are usually filled in within about three hours of a
  period starting**, with an occasional miss of days. **A brand-new mode may take days**: Anomaly Arbitration's first stage
  page came 3 days late, with a wrong title and wrong dates.
- **Find the current period by listing `<Mode>/Stages/` pages and comparing
  their dates**, not by reading the index page or guessing the version number.
- **Character data is complete and dependable.** `Module:Card/characters` gives
  id, Path, element and rarity in one 14 KB request. Its ids match game data for
  all 101 ids compared.
- **Ellen, Astra Yao, Pearl and Aeon ★ Aha are released, not unreleased.**
  `Category:Upcoming Characters` holds the unreleased ones.

## Method

All calls were anonymous `GET`s to
`https://honkai-star-rail.fandom.com/api.php` with
`format=json&formatversion=2&origin=*`. A test call with an `Origin` header
returned `access-control-allow-origin: *`, so a browser can make them. Example
calls below omit those common parameters.

"Period start" lag is measured from the first server to reach it. Most modes
start at 04:00 *server time*, which arrives first in UTC+8, at 20:00 UTC the day
before.

## 1. How stage pages are structured

Pages follow `<Mode>/Stages/<version>`. Memory of Chaos is filed under
`Forgotten Hall/Stages/<version>`.

```
action=query&prop=revisions&rvprop=content&rvslots=main&titles=Apocalyptic Shadow/Stages/4.7
```

**Dates** are in a `{{<Mode> Version}}` template
([Pure Fiction 4.7](https://honkai-star-rail.fandom.com/wiki/Pure_Fiction/Stages/4.7)):

```
{{Pure Fiction Version
|time_start        = 2026/11/30 04:00:00
|time_end          = 2027/01/11 04:00:00
|prev              = 4.6
|next              =
}}
```

No offset means server time. [Anomaly Arbitration](https://honkai-star-rail.fandom.com/wiki/Anomaly_Arbitration/Stages/4.8)
adds `time_start_offset = GMT+8`, meaning one instant worldwide.

**Enemies and recommended types** are in a per-mode stage template, and each mode
uses different names and separators:

| Mode | Enemy fields | Type fields | Enemy separator |
| --- | --- | --- | --- |
| Pure Fiction | `t1w1`, `t2w3` | `rtype1`, `rtype2` | `,` with `{ text = 14 }` suffixes |
| Apocalyptic Shadow | `enemies_1`, `enemies_2` | `rtype1`, `rtype2` | `,` |
| Anomaly Arbitration | `1_w1`, `w1` | `1_types`, `types` | `;`, sometimes with `*3` counts |

```
|rtype1            = Physical,Fire,Quantum,Imaginary
|enemies_1         = The Long-Suffering Conductor
```

The templates label `rtype` "Recommended Types", not weaknesses. It usually equals
the boss's weakness list, but not always. Of the ten Apocalyptic Shadow rows
(4.2 to 4.7) that could be compared, two differed:

| Boss | Stage recommends | Enemy weakness |
| --- | --- | --- |
| Silver Knight of Virtuous Gallantry (4.4) | Physical, Fire, Imaginary | those plus Ice |
| Hellcharred Shadow General (4.5) | Fire, **Ice**, Lightning, Quantum | Fire, **Physical**, Lightning, Quantum |

**Rendered HTML** (`action=parse&prop=text`) adds per-enemy weakness icons
(`alt="Weak to Ice"`). These reflect `Module:Card/enemies`, so the HTML has the
same gaps: The Long-Suffering Conductor, absent from the module, shows none.
Pure Fiction's rendered index is 313 KB. Raw wikitext plus a weakness lookup is
smaller and simpler. Unlike the banner listing (ADR-0002), rendered HTML is not
needed here.

## 2. How quickly pages are filled in

From `action=query&prop=revisions&rvdir=newer`. In every row the **first
revision already had enemies and types**; later edits were mostly notes and
corrections.

| Mode | Version: lag from period start |
| --- | --- |
| Pure Fiction | 4.2: 10 min, 4.3: 7 min, 4.4: 24 min, 4.5: 15 min, 4.6: 1 h 48, 4.7: 37 min |
| Apocalyptic Shadow | 4.2: 1 h 48, 4.3: 2 h 32, 4.4: 40 min, 4.5: 8 min, 4.6: 14 min, 4.7: 2 h 13 |
| Memory of Chaos | 4.2: 38 min, 4.3: 14 min, 4.4: 1 h 38, **4.6: 2 d 20 h**, 4.7: 23 min |
| Anomaly Arbitration | 4.4: 5 h 18, 4.5: 5 h 05, 4.6: 5 h 33, 4.7: 9 h 08, 4.8: 9 h 32 |

Anomaly Arbitration's listed 06:00 GMT+8 start coincides with version
maintenance. Earlier pages list 11:00 GMT+8, when servers reopen; measured from
that, 4.4 to 4.8 took from 5 minutes to about 4.5 hours. A mode that starts with
a version update should expect the same.

Pages appear at the start of a period, **not before it**. A live example: at
22:22 UTC on 2026-12-27, Apocalyptic Shadow's next period had been running for
2 h 22 on Asian servers and still had no page. Regions also change over up to 13
hours apart, so the old and new periods are both current for a while.

**New modes and formats are less predictable:**

| First appearance | What happened |
| --- | --- |
| Pure Fiction 1.6 | Page 3.5 h after the first server's start |
| Apocalyptic Shadow 2.3 | Enemies present within minutes of launch, using Pure Fiction's version template. The start *year* is wrong (`2023/06/19`, should be 2024) and still is |
| Anomaly Arbitration 3.6 | Page about 3 days late, created as `Stages/4.1` then moved, with an end date three days off. It borrowed `{{Forgotten Hall Stage}}`; 3.7 moved to dedicated templates only in late December 2025 |
| Anomaly Arbitration 3.7 | Page about 3.4 days late |
| Starward difficulty, Apocalyptic Shadow 4.3 | Added 14 days into the period |

So a parser written before release will probably need changing after it.

## 3. Looking up weaknesses

**Enemy pages** hold a semicolon-separated list
([example](https://honkai-star-rail.fandom.com/wiki/Guide_of_Withering_and_Decay)):

```
{{Enemy Infobox
|tier     = Boss
|type     = Quantum
|weakness = Ice;Wind;Quantum;Imaginary
```

Up to 50 titles fit in one request. `type` is the enemy's own damage type, not a
weakness.

**`Module:Card/enemies`** holds the same facts for every enemy in one request of
about 47 KB:

```
['"Embryo of Philosophy" Madness'] = { link = '...', tier = 'Echo of War', weakness = 'Physical;Quantum;Imaginary' },
```

344 of its 365 rows have a weakness. Across the enemies named on the 4.2 to 4.8
stage pages, wherever both sources had a value they agreed. The exceptions fall
into four groups:

- **Module behind the page.** The Long-Suffering Conductor's page had weaknesses
  27 minutes after its stage page was created. The module still lacks it six
  weeks later.
- **Name is another page.** "Gepard", "Cocolia", "Svarog", "Argenti" and "Magical
  Girl Troupe" do not lead directly to an enemy infobox. The module has their
  weaknesses.
- **Blank in both.** Four enemies: "Spirithief" Bartholos, Blaznana Monkey Trick,
  Canvas Peacock and The Giver, Master of Legions, Lance of Fury.
- **Count suffixes** such as `Furiae Praetor*2`, which must be stripped first.

Use the enemy page first, then the module, then "unknown". Mode-specific variants
have their own names and weaknesses, so match the exact name on the stage page.

New bosses are covered promptly: Divine Skull of Indulgence's page had weaknesses
about three hours after Version 4.7 opened.

## 4. Finding the current period

**Recommended:** list every stage page with its content in one call, then pick by
date.

```
action=query&generator=allpages&gapprefix=Isee's Odyssey/Stages/&gapfilterredir=nonredirects&gaplimit=50
  &prop=revisions&rvprop=content&rvslots=main
```

This returned all 26 Pure Fiction, 21 Apocalyptic Shadow, 12 Anomaly Arbitration
and 31 Forgotten Hall pages, each without continuation. For Isee's Odyssey it
currently returns nothing. Choose the page where `start <= now < end` in the
player's server time, and the latest start if several match.

**Handling the name.** Query both `Isee's Odyssey/Stages/` and
`Isee's Journey/Stages/`. The Treasures Lightward guide already contains a
commented-out link to `Isee's Journey/Stages`, so that is the wiki's likely first
title:

```
===Isee's Journey===<!--
{{Main|Isee's Journey/Stages}}-->
```

If neither exists, the
[guide page](https://honkai-star-rail.fandom.com/wiki/Interastral_Peace_Guide/Treasures_Lightward)
is the best place to discover a third name. It links each mode as
`{{Main|<Mode>/Stages}}`.

**Avoid these shortcuts:**

- **The `<Mode>/Stages` index.** It transcludes the current page, but by hand.
  Pure Fiction's was updated 16 to 21 hours late for 4.6 and 4.7, and over 3 days
  late for 4.5. An editor noted Memory of Chaos's was missed "for the entirety
  of 4.4". Another reverted an early change with "Don't update it unless it's
  gone on all servers".
- **The live version number.** Periods and versions do not line up: Version 4.8 is
  live while Pure Fiction's current page is 4.7. Some versions have no page
  (Apocalyptic Shadow 4.1, Memory of Chaos 4.5).
- **One page, one period.** `Forgotten Hall/Stages/4.6` holds two consecutive
  periods, and its header dates span both.

Dates can be wrong early on, so reject implausible ranges, such as anything far
from six weeks.

## 5. Characters

### Path, element, rarity

[`Module:Card/characters`](https://honkai-star-rail.fandom.com/wiki/Module:Card/characters)
is a Lua table, regular enough to parse as text:

```
['Himeko • Nova'] = { rarity = '5', element = 'Fire', path = 'Erudition', id = '1510', name = 'Nova' },
```

The same facts are in each page's `{{Character Infobox}}` as `id`, `rarity`,
`path`, `combatType` (the element) and `release_date`. For all 91 pages in
`Category:Playable Characters`, the module and infobox agree. The one exception
is the umbrella `Trailblazer` row, which the module marks `Adaptive`. The module
also has alias rows (`Topaz and Numby`, `March 7th (Ice)`), so de-duplicate by id.

### Icons

`File:Character <name> Icon.png` exists for all 91, and for every released
Trailblazer and March 7th form. The repo's `hsrUrlForName` already builds these
URLs. The checked-in manifest `src/data/wishes/portraits/hsr.ts` is **out of
date**: it lacks Ellen, Astra Yao, Pearl, Aeon ★ Aha and `March 7th
(Preservation)`. Run `npm run gen:portraits`, or build roster icons from the
character list instead.

### Excluding unreleased characters

The premise that `Category:Playable Characters` contains unreleased characters
is out of date:

| Character | Release date | Id |
| --- | --- | --- |
| Pearl | 2026-09-28 | 1503 |
| Aeon ★ Aha | 2026-11-11 | 1511 |
| Ellen | 2026-12-23 | 1514 |
| Astra Yao | 2026-12-23 | 1515 |

The infobox `type` is `Upcoming Character` until launch, then `Playable
Character`. For six recent releases it changed within about 90 minutes of 03:00
UTC on launch day. `Category:Upcoming Characters` currently holds Firefly •
Afterflare, Hearthlorn and Trailblazer.

**The module mixes in unreleased characters**, so it needs a filter:

- Use `Category:Playable Characters` as the allow-list for ordinary characters.
- An id alone is not proof of release: the unreleased Trailblazer (Finality)
  already has 8011/8012.
- For forms, require a `release_date` that has passed. Trailblazer/Finality's is
  blank. Trailblazer is in both categories because its sixth Path is upcoming.

New characters' module ids arrived later than infobox ids: 6 days late for Pearl
and 3 for Aha. Infobox ids arrived within about three hours of 03:00 UTC on
launch day.

### Trailblazer and March 7th

Each has one page in `Category:Playable Characters` covering all Paths. Separate
subpages in `Category:Adaptive Paths` (such as
[Trailblazer/Elation](https://honkai-star-rail.fandom.com/wiki/Trailblazer/Elation))
carry one Path each. The module has a row per form:

| Form | Element | Ids |
| --- | --- | --- |
| March 7th (Preservation) | Ice | 1001 |
| March 7th (The Hunt) | Imaginary | 1224 |
| Trailblazer (Destruction) | Physical | 8001 / 8002 |
| Trailblazer (Preservation) | Fire | 8003 / 8004 |
| Trailblazer (Harmony) | Imaginary | 8005 / 8006 |
| Trailblazer (Remembrance) | Ice | 8007 / 8008 |
| Trailblazer (Elation) | Lightning | 8009 / 8010 |
| Trailblazer (Finality), upcoming | Wind | 8011 / 8012 |

Odd Trailblazer ids are Caelus and even ones Stelle. The wiki's `Trailblazer (...)`
rows list only the odd id; the `Stelle (...)` rows list the even one.

Period one's ban on Imaginary and The Hunt therefore affects forms separately:
March 7th (The Hunt) and Trailblazer (Harmony) are banned, their other forms are
not.

## 6. Do the ids match HoYoLAB?

**Very likely, but not confirmed against a real HoYoLAB response.**

- The wiki's ids are the game's internal ids. Compared with
  [StarRailRes](https://github.com/Mar-7th/StarRailRes/blob/master/index_new/en/characters.json),
  an independent game-data export, all 101 of its ids are on the wiki, with
  matching Path, element and rarity. The wiki's only extras are 8011 and 8012.
- The open-source [genshin.py](https://github.com/seriaati/genshin.py/blob/master/genshin/models/starrail/character.py)
  client models HoYoLAB characters with an integer `id`. That shows the field
  exists, not that its values match.

Issue #104 covers the HoYoLAB response and should confirm it with one real
sample, ideally including 1001, 1224 and an 800x id.

## Recommendation

| Data | Source | Dependable? |
| --- | --- | --- |
| Character id, Path, element, rarity | `Module:Card/characters`, infobox to fill gaps | Yes. Bundle a generated copy, as with portraits |
| Released or not | `Category:Playable Characters`, plus `release_date` for forms | Yes |
| Enemy weaknesses | Enemy page, then module | Mostly. Show "unknown" when blank |
| Period dates, stage enemies | `<Mode>/Stages/<version>` | Probably, from the second or third period. Validate dates |
| Period one, first days | Built-in data | **Needs the repo fallback** |
| Banned Paths and elements, Fortune, Fairwind and trial characters | No equivalent field in any existing mode's template | **Needs the repo fallback** until the wiki's format is known |
| The 7A/7B choice, enhancements | No equivalent field | **Needs the repo fallback** |

Keep a repo-side record per period that can stand alone, and let wiki data fill
or replace individual fields once it parses and passes validation. Delay writing
the Isee-specific stage parser until a real page exists. The weakness, date and
character parts can be built now.

## Open questions

- What will the wiki call the mode, and which template and field names will it
  use? Unknown until after release. Version 4.8 is listed as ending 2027-02-01.
- Will Fortune, Fairwind, trial characters and bans be template fields or prose?
- Will a page hold one period or several, and how will 7A/7B be written?
- Will its start time be server time or a fixed instant?
- Do HoYoLAB's ids match in a real response (#104)?
