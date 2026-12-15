# The Wardens

Open `/wardens/` for solo practice. Choose Full fight, Phase 2, Phase 3 or
Enrage in setup. The route setting breaks a tie at the obelisk and picks
the phase two opponent when jumping ahead. Floor speed and the individual
invocations are set separately.

1. Attack the obelisk. Intercept energy in the east trough to fight
   Elidinis next, or the west trough to fight Tumeken. Watch the floor
   and move away from incoming orbs.
2. Switch between magic and ranged for the shield. Avoid the pillar's
   beams and melee the exposed core. Save dagger specials for the core.
3. The other Warden restores. Move between the safe lanes, melee the
   siphons and watch for the two phantoms. During enrage, move north
   as the floor disappears and dodge the marked lightning.

## Evidence

The local replay index (OBS) covers [clear one](https://outside.wiki/uim_evelyn/fight/cWzt-Ete93nYAkePYl1PvA),
[clear two](https://outside.wiki/uim_evelyn/fight/YHu-m-uO7KTxa6SzUn-2Rw)
and [clear three](https://outside.wiki/laie/fight/D_NXF4SgHCWCqT0aI_-2DQ).
All three follow obelisk 11751, shield 11753 and restored Warden 11762.
The restoration delay from the message is 15 ticks. Each clear has four
siphon groups. The cores appear three, three and two times respectively.
These are observations of individual clears, not a fixed number of downs.

The [OSRS Wiki strategy guide](https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens)
and [Core](https://oldschool.runescape.wiki/w/Core) inform the mechanics
and equipment. The [Wardens walkthrough](https://www.youtube.com/watch?v=83-tTv7tGd4)
and [Bowfa three-down guide](https://www.youtube.com/watch?v=sNjEZ09ZRR4)
provided chapter and description context only. No timings came from video.

The [Wiki DPS calculator](https://github.com/weirdgloop/osrs-dps-calc/blob/main/src/lib/PlayerVsNPCCalc.ts)
provides the shield formula and the second twisted bow accuracy multiplier.
For a uniform ranged or magic hit, subtract a third of the defence roll
from the attack roll. The lower damage bound scales from 15% to 40% of
the ordinary maximum over the first 42,000 points. The upper bound is
20 percentage points higher. Both bounds round down before the roll.
Gear and prayers are evaluated at launch. The Tombs equipment bonuses
apply throughout the encounter. The earth weakness comes from the monster table.

In the 3D view, a separate floating platform replaces the tomb during
phase three. Red diamonds warn of lightning, bright bolts mark impact,
and a falling row loses collision as it drops. The 2D view uses tile
markers. Practice cues show prayer or movement alongside the current phase.

## Inferred or missing

- Raw tick logs are still needed for trough interception and damage, first
  attack delays, prayer checks, shield regeneration, core windows, special order
  and beam paths. The opposite route needs a complete capture.
- Verify non-uniform special attacks and bolt procs separately. The shield
  range applies to uniform rolls, including spells with a minimum hit.
- Verify slam and siphon coordinates, threshold caps, skull skip timing,
  phantom targeting, lightning and row loss for each speed setting.
  The platform geometry, colours and animation assignments are approximate.
- Solo practice omits team mechanics, full raid-level scaling and raid
  supplies. Scripted clears use infinite health to test progression.
- The room judges Down Do Specs and Better get movin'. The remaining
  normal Tombs tasks are untracked here, including Perfect Wardens,
  Dropped the ball, No skipping allowed, Helpful spirit who?, Hardcore
  Raiders, Hardcore Tombs, Perfect Het, Perfect Apmeken, Perfect Crondis,
  I'm in a rush, Tomb Explorer, Tombs Speed Runner, You are not prepared,
  Chompington, Perfect Akkha, Perfect Ba-Ba, Perfect Zebak, Perfect
  Scabaras, Perfect Kephri, Tomb Looter and Tomb Raider. Expert tasks and
  raid completions are outside the room's achievement tracking.
