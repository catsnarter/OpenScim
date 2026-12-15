# Sarachnis

Open `/sarachnis/` for a solo start next to the boss. The cudgel setup
uses dragon boots to practise the web. The mace setup uses aranea boots
to practise following her through the retreat. Click the boss to attack,
then watch for **Hsss!** after four attacks. Protect from Missiles while
out of reach and return to Protect from Melee when adjacent.

## Evidence

- [OSRS Wiki, Sarachnis](https://oldschool.runescape.wiki/w/Sarachnis)
  gives the location and max hit. The chamber is in cache region 7322.
- [OSRS Wiki, strategy and equipment](https://oldschool.runescape.wiki/w/Sarachnis/Strategies)
  covers the six-tick bind, boots, healing, both waves and the gear choices.
- [KhaiRs, updated boots guide](https://www.youtube.com/watch?v=WZss_AG5whc&t=96s)
  describes the no-bind setup. The guide lists example kills starting at
  4:10 and a fight with minions at 6:18. No timings were extracted from video.
- The client monster table supplies stats. The local cache and RuneLite's
  [animations](https://github.com/runelite/runelite/blob/master/runelite-api/src/main/java/net/runelite/api/gameval/AnimationID.java)
  and [spot animations](https://github.com/runelite/runelite/blob/master/runelite-api/src/main/java/net/runelite/api/gameval/SpotanimID.java)
  identify the models, clips and projectiles.

## Simulator checks

Run `node tools/determinism/harness.mjs --only sarachnis/` for both
seeded kills. The cudgel run uses infinite health. The mace run uses
Protect from Melee and normal health.
In these scenarios the web fires on tick 17. The cudgel player first
moves on tick 23 and faces a ranged attack on tick 21. The mace player
follows on tick 18 and faces melee on tick 21. The rules test checks
these differences and both waves. These are regression expectations,
not live-game observations.

## Inferred or missing

No live Sarachnis recording was available to verify the opening tick,
web turn, retreat directions, projectile travel, heal timing, spawn
positions or death delay. The web and magic spawn reuse the ranged clip.
The crush achievement uses the last attack style against the boss, which
can differ from the killing hit with delayed damage. Morphing rings,
group play, respawns and the dungeon approach are outside this solo drill.
