# Vaelora: game loop redesign (draft for approval)

Status: proposal, nothing here is built yet. Written 1 Dec 2026 from the user's diagnosis and
their four-loop write-up, checked against `docs/LORE.md`, and shaped with two outside design
references (a roguelike design skill and a quest design skill; used as reading, not installed).

## Why the current build gets boring (the user's diagnosis)

1. No threat: 240 HP against hits of 8 to 34, potions heal 35%. Nobody dies, so nothing is tense.
2. Every floor is the same checklist: rescue, key, gate, warden, portal.
3. No real decisions: one gun, few cards, builds never snowball.
4. The story lives only in `LORE.md`. You never meet anyone who wants something.
5. The Alchemist repeats and the portal is an anticlimax.

## Pillars

1. **Push forward to live.** Aggression is how you heal. Backpedalling and holding fire loses.
2. **Every place has its own trick.** A dungeon is remembered for its mechanic and what it gave you.
3. **Choices you can explain.** Route, gun, cards: at least two good answers each time.
4. **The lore is the destination.** Anima, Memory-Melding and the Blight-Tide are what you earn,
   spend and fight; the Kindreds and the Prism are what you are travelling toward.

## The four loops

### Second to second: stagger and siphon
- Bolts and melee fill an enemy's **stagger**. A staggered enemy reels for about a second.
- **Anima Siphon:** dash into a staggered enemy to tear its stolen Anima free. It restores health
  and a little skill meter. (Dash, not a glide: the hero has no wings.)
- Healing shifts from potions to siphons: hero health about 120 (from 240), two draughts at 25%.
- Enemies get **roles**, so each one asks a question (behaviour, not bigger numbers):

| Role | Who (from the lore) | What it forces |
|---|---|---|
| Pressure | Biters, imps | Keep moving; they flank |
| Area denial | Spitters, Blightcap swarms | Leave the pool, re-plan the route |
| Ranged disruption | Acolytes | Close the gap or break line of sight |
| Punisher | Penitents | Front is armoured: dodge the charge, strike the back |
| Support | Cantors (new, in the lore) | Kill first: they shield and hasten the pack |
| Summoner | Blight Broods (new, in the lore) | Reach the egg-sac before it hatches more |
| Elite | Vexari scythe-dancers | A duel: read the wind-up, dash through |

### Minute to minute: Read and Unlock, Fight, Claim
- The **open district** is the surface you roam. Its **doors** lead down into short chamber runs
  (the lab halls and cellars: this is where tight rooms belong).
- Each chamber is three beats: read a puzzle that is solved with your own weapons (bounce the Tide
  Lance off crystal pillars to burn a Blight lock; ring Orun resonance stones in order; drain a
  channel), fight what it wakes, claim the reward.
- Each chamber ends at two or three **marked exits**, so the route is a choice:
  **Cache** (gun mod or card), **Anima Vat** (rescue a captive), **Orun Shrine** (puzzle for a
  relic shard or a memory). You see what each offers before you choose.
- You leave through the world: a lift, a sewer grate, a back door. No portals.

### Hour to hour: expeditions and Vaelora
- An expedition is one outing of 20 to 45 minutes. Win or fall, you wake in Vaelora.
- **Kept:** rescued people, relics, memories, anything banked. **Lost on death:** the unbanked
  Anima shards you were carrying (banked at waystones you find on the way).
- **Every return plays one short camp beat** and changes one visible thing in town.
- Rescued **Rootlings** restore warmth: kitchen meals (a buff for the next outing), fires, songs.
- Rescued **Lirien artisans** open buildcraft: gun mods, re-rolling affixes, socketing shards.
- Restored districts push the Blight vines back from the town's edge: the progress bar is the town.

### Day to day: the Kindreds
- Each major dungeon is one Kindred's corrupted homeland, with its own mechanic and its Voice.
- Winning a Voice grants a permanent **Kindred Relic** that changes how you move or fight, and
  opens sealed vaults and shortcuts in places you have already been.

## Builds

- **Guns are distinct weapons**, found and swapped: a repeater, a scatter prism, a charged shot,
  a chaining arc. Each has two or three mod slots.
- **Cards far more often:** shrines, elite kills, story rewards, level-ups. Rarities, and a few
  cursed cards that trade power for risk.
- Cards are data on shared **tags** (Burn, Arc, Pierce, Siphon, Dash, Stagger), so they combine:
  an engine (what generates the effect), a trigger, a modifier, a payoff, and a safety valve.
  Soft synergies that work alone, plus a few explicit big combinations.

## Story

- **Memory-Melding carries it.** Rescuing a key survivor, touching an Orun monolith or beating a
  Vexari lieutenant plays a 20 to 30 second playable flashback, not a text box.
- **A companion carries the present-day story.** Recommended: a rescued Lirien scout from another
  Kindred who travels with you and wants their Voice freed, with Morvath as the distant, cryptic
  voice behind them. (Needs a name from the user.)
- **The Alchemist is a presence, not a floor boss.** Seen and fled from early, escalating in Act II,
  fought once.

### Three acts (from the user's write-up)

| Act | Kindreds | Revelation | Play changes |
|---|---|---|---|
| I: The False Shepherds | Hearth-Plains, Fen-Stalker | The Blight is not natural: the Vexari are harvesting people | Vaelora's core camp, basic crafting, first relic |
| II: The Manufactured Divide | Ironbark, Deep-Glow, Tide-Weaver, Dusk-Drifter | The feuds were engineered to hide the disappearances | The Alchemist escalates; Carapax hunting squads enter runs |
| III: The Schism of Light | High-Spire, Morvath's Observatory, Spire core | Vexari and Orun are two halves of the Oru'Vex | Rally all seven; assault the Prism before the Triad Eclipse |

### Act I as chapters (varied quest types; main quests have two ways through)

| # | Chapter | Type | What you do | What you get |
|---|---|---|---|---|
| 0 | Waking | Main, authored | Escape the vat hall. You glimpse the Alchemist and run. | The dash, the first gun |
| 1 | No One Believes You | Main | Reach ruined Vaelora. Cross the Fallen Quarter to find proof. Fight through, or slip past the Choir patrol by the river. | Pip the cook rescued: the kitchen |
| 2 | The Burned Fields | Kindred dungeon (Hearth-Plains) | Blight vines burn: clear paths with fire, protect a farmer on the way out (escort). | First Kindred Relic |
| 3 | The Drowned Fen | Kindred dungeon (Fen-Stalker) | Raise and drain the mire with sluice wheels to reach the Voice. Timed flood escape. | Second relic; the scout joins |
| 4 | The Breach | Main, set piece | The relics open the sealed cellar under the Quarter: the lab halls. You see the vats. The Alchemist comes; you survive, you do not win. | The proof. Act II begins |

## Things in the write-up that collide with earlier decisions (need the user's call)

1. Wing-cloak glide: the wings were removed. Proposal: the dash.
2. Carapax in basic combat: called out as nonsense on floor 1. Proposal: they arrive in Act II.
3. Branching chamber exits against the open district: proposal above (district on top, chambers behind doors).
4. Runs against a persistent story: proposal above (outings are runs; relics, people and story persist).
5. The opening: the hook has the hero waking in a vat, but Act I says nobody knows about the vats.
   Proposal: you escape with no memory and no proof; Act I is finding it.
6. The Alchemist: Act I boss in `LORE.md`, Act II escalation in the write-up. Proposal: recurring
   presence, fought once late.

## First slice to build (one complete expedition)

1. Stagger and Anima Siphon; health and potions cut as above; Cantor and shielded Penitent added.
2. One door in the district leading to a three-chamber run with one weapon-solved puzzle and
   marked Cache / Vat / Shrine exits.
3. Death and return: camp beat, one visible town change, unbanked shards lost.
4. One Memory-Meld flashback.
5. Two more guns and about twenty tagged cards.

Checks before calling it done: the automated player can die on a careless run; a scripted run can
finish the expedition; every puzzle is solver-checked; no chamber graph can soft-lock.
