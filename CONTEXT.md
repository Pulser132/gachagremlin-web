# GachaGremlin Web

A no-backend site that shows gacha-game event and pull data for Genshin Impact, Honkai:
Star Rail, and Zenless Zone Zero, fetched client-side from each game's public Fandom wiki
and from the player's own locally-imported pull history.

## Language

**Event**:
A time-limited in-game happening shown on the Events tab — login events, story quests,
web events — sourced from each wiki's generic `Event`/`Events` index page.
_Avoid_: Banner (a different wiki page family; see below)

**Banner**:
A single gacha promotion running for a fixed window, shown on the Banners tab. Identified
by its wiki page title plus start date (e.g. "Somnias a Luna/2026-07-21") — that dated
subpage is the live, currently-relevant Banner; the undated series name alone is not
enough to pin down which run is meant.
_Avoid_: Wish, Warp, Signal Search (the per-game names for the pull-history tracking
feature — see Wishes tab, below — not this concept), Event (unrelated wiki page family)

**Banner series**:
The undated, recurring name a Banner belongs to (e.g. "Somnias a Luna"), spanning every
past and future run of the same lineup.
_Avoid_: Banner (a series isn't itself a live promotion — only one of its dated runs is)

**Banner group**:
A named bucket of same-shaped Banners that share pity/guarantee rules (novice, standard,
character, weapon, chronicled, ...), independent of which specific Banner is currently
live. Fixed, closed set defined per game.
_Avoid_: Category (see Banner category, below — related but not the same thing)

**Banner category**:
The wiki's own label for a group of currently-running Banners (e.g. "Character Event",
"Weapon Event"), read fresh from the wiki on every fetch. Usually corresponds to a Banner
group's name, but the mapping isn't guaranteed — the wiki can list a category with no
matching Banner group (a brand-new promotion type not yet added to the pity-tracking
config), and that category is still shown rather than dropped.
_Avoid_: Banner group (the closed, pity-tracking set — a Banner category is open-ended and
wiki-driven)

**Featured item**:
The character or weapon whose drop rate is boosted on a specific Banner — what a player is
actually pulling for. Featured items come in two tiers: **top tier** (5★; ZZZ's S-rank) and
**second tier** (4★; ZZZ's A-rank, which is player-selected rather than a fixed rate-up).
_Avoid_: Rate-up (in-game term, not used in this codebase), "5-star"/"4-star" alone (a
rarity, not the same thing — the standard pool also has 5-stars and 4-stars)

**Standard pool**:
The permanent, non-featured items every Banner in a group can also drop, shared across all
Banners in that group.
_Avoid_: Fallback pool, base pool

**Timeline**:
A per-game view that lays current and upcoming Events and Banners out as dated bars on a
shared time axis, so overlaps and end dates can be seen at a glance. Shows *when* things
run; the Events and Banners tabs remain the place for *what* they contain. Items with no
known start or end date, or with dates that can't be trusted (start not before end, or an end already past), are not bars (they are listed separately as dates-to-be-announced).
_Avoid_: Calendar (implies a month grid), Schedule

**Hide rule**:
A player's standing choice to stop seeing something, kept per game and shared by every view
that lists it. Hiding an Event by name hides every rerun of it, not just the one on screen;
the Hidden list shows the stored rule so its breadth is visible. The Timeline obeys the same
rules as the Events tab: an item hidden in one is hidden in the other.
A Banner's rule is narrower than an Event's: it hides that one dated run, not the series, so
a rerun of the same series appears again and must be hidden afresh.
_Avoid_: Filter (a view-local, temporary narrowing such as "show ended events"), Block

**Wishes tab** *(existing feature)*:
The pull-history/pity tracker, keyed off a player's own imported pull data and the Banner
group definitions. Distinct from the Banners tab: Wishes answers "where do I stand on
pity"; Banners answers "what's live right now and who's in it."
_Avoid_: Banners (see above — a different tab, a different data source)

**Isee's Odyssey**:
A Star Rail endgame mode in which a player forms one large Challenge team, then splits it
into teams of four across a series of stages.
_Avoid_: Isee's Journey (the wiki's current name for it; the official post says Odyssey)

**Challenge period**:
One fixed run of Isee's Odyssey, with its own bans, special characters and bosses. Periods
are numbered in order from the first, and the number is what identifies one, even before its
details are announced.
_Avoid_: Season, Phase, Event (see above)

**Preview**:
Information about a Challenge period that was announced before it could be confirmed, and
so may still change. Distinct from information that hasn't been announced at all.
_Avoid_: Draft, Leak

**Assumed rule**:
A rule of Isee's Odyssey that the official announcement doesn't settle, applied anyway and
flagged to the player until it is confirmed.
_Avoid_: Preview (announced information that may change)

**Challenge team**:
The full set of characters a player brings into a Challenge period, from which every
stage's team is drawn.
_Avoid_: Roster (everyone the player owns), Team alone (ambiguous with a stage's four)

**Plan**:
A player's Challenge team for one Challenge period, together with which characters play
each stage. An account has one per period.
_Avoid_: Challenge team (only the characters, not their stages), Build

**Shared roster**:
A copy of another player's Roster that they passed on, used to plan for them. It belongs
to no account.
_Avoid_: Roster (the player's own), Account

**Custom plan**:
A Plan built from a Shared roster, kept apart from the player's own Plans.
_Avoid_: Guest plan

**Roster**:
Every character a player owns, whether or not they are usable in a given Challenge period.
_Avoid_: Challenge team (the subset brought into the mode)

**Hand mark**:
A player's own statement that they own a character, kept apart from what a Roster import
says and able to be taken back.
_Avoid_: Manual import

**Banned character**:
A character who can't be deployed in a Challenge period because of its Path or element
restrictions.
_Avoid_: Unowned (a different reason for being unavailable), Hide rule (unrelated)

**Trial character**:
A character lent to every player for one Challenge period, whether or not they own it.
_Avoid_: Borrowed character (lent by a friend, and chosen by the player)

**Fortune Sailmate**:
A character who is buffed for one Challenge period. Can also be a Trial character.
_Avoid_: Buffed character

**Fairwind Sailmate**:
A character exempt from one Challenge period's restrictions, and so never a Banned
character in it.
_Avoid_: Fortune Sailmate (buffed, but not exempt)

**Conflict**:
A choice in a player's plan that breaks a rule of the Challenge period. It is shown with its
reason and left for the player to fix, never prevented. An unfinished plan is not a Conflict.
_Avoid_: Error, Invalid (of the whole plan)

**Unused Light Cone**:
A Light Cone equipped on a Banned character, and so free to move to someone usable. One
held by a character merely left out of the Challenge team doesn't count.
_Avoid_: Unequipped Light Cone (one held by nobody)

## Where things live

- `src/data/wiki/` — MediaWiki Action API client, per-game config, wikitext/
  HTML parsing, wall-clock → per-region time conversion. Shared by Events and
  Banners.
- `src/data/source.ts` — `EventSource` / `BannerSource`: the fetch-layer seam
  a future bot-backed source could implement instead of `WikiSource`.
- `src/data/endgame/` — Challenge period records and which period to show (rendered
  by `src/ui/endgameView.ts`, an ended period's Plan by `pastPlan.ts`), each account's imported Roster and Hand marks (shown by
  `src/ui/rosterPane.ts`), the rules and storage of each Plan (`plan.ts`, `planStore.ts`;
  its panes are `src/ui/planPanes.ts`, and the view-only Board is `boardPane.ts`), the Unused Light Cones of a period
  (`unusedCones.ts`, shown by `src/ui/unusedConesPanel.ts`), the Shared rosters and the text a Roster or
  Custom plan is copied as (`sharedStore.ts`, `sharing.ts`; their dialogs are `src/ui/sharingDialogs.ts`),
  and the generated character and Light Cone lists.
- `src/data/cache.ts` — generic localStorage TTL cache wrapping either source,
  namespaced by storage prefix.
- `src/data/wishes/banners.ts` — per-game Banner group / pity config, the
  vocabulary Banner categories reuse (ADR-0003).
- `src/ui/` — pure `data → DOM` render functions (`eventCard.ts`,
  `wishesView.ts`, `bannersView.ts`, `timelineView.ts`, `codeDmToggle.ts`) driven by `app.ts`, which owns fetching,
  caching, and view-switching state.
