# Shops and taverns (MD-32)

Owner, 2026-12-23: places where the players interact with people without a fight. Must work with a DM and at a Just me table. Not built yet; this is the plan.

## What it is
A **stop** is an ordinary scene on an ordinary map (tavern or street market) where nobody wants a fight. The people in it are room features with `who: true` (MD-24, MD-25), so standing on the map, being seen, walking up, talking and coming back later work already. New is that some of them **trade**.

## Data
- Trouble 9, `welcome` ("Nobody here wants a fight."), in scenetables.js `TROUBLES`, not on the die (die stays 8, like Morning and Cellar). `populate` (encpane.js) then lays out people only: no monsters, captive or prize.
- A trader is a feature with two public fields, checked in `plainFeat`: `trade: 'inn' | 'arms' | 'goods' | 'healer'` and `wares: [{name, type, cp, q}]` (at most 10, prices from the pack through `packRef.shop`, `q` = how many are left). `off: 10` = a friendlier price.
- New pure module `src/map/traders.js`: who trades in a tavern (inn, sometimes goods) and a market (two or three of arms, goods, healer), and what they stock by the party's level. One or two plain guests besides.
- The DM's record `m.feats` follows wares and `off` (in `settleFeats`), so the shop is as it was when the party comes back.

## Ops (new module `src/table/trade.js`)
`g/trade {id, key, act: 'buy' | 'sell' | 'bed', name, cp}`. The reducer checks: sender owns `key` (or is the DM), next to the trader, up, phase `free`, not paused, the ware is there, and the price is the one it works out itself. Then `q` goes down and the log tells it. The device that sent it changes its own sheet only after the op was accepted (as `g/restans` does): `charOps.buy` / `charOps.sell`. Needs: step in flow.js, STEP_UI, HELD_OPS, a line in table-log.spec, not NEUTRAL; Undo gives the coins and the thing back (undoPoint).
- **Buy** at list price; **sell** at half (SRD). Only what has a price can be sold.
- **Bed**: 5 sp a head (SRD, modest inn), paid by one character; the DM's device then offers a long rest, which moves the clock and counts for refilled places like any other.
- **Talk** stays the Persuasion look of MD-24. When it succeeds the trader tells what they know and gives 10% off to the whole party. The DC never leaves the DM's device.

## When the party meets one
Automatic play (`beginNext`): from the third fought scene since the last stop, one time in two; from the fifth always, if the way taken can lead to a tavern or a market (world.js `beyond`), or no way is taken. Never straight after a flight. By hand: pick Tavern or Street market and the trouble Welcome.

## Bots
Rule set answers `shopping(c, wares, purse)` (new `src/rulesets/5e/shopping.js`): first sell what is unequipped, has a price and is neither magic, potion nor scroll; then one healing potion if they have none; then armor or a weapon that is better (`gearGain`) for at most 60% of the purse, and put it on (`gearUp`). A bot walks to a trader only when it has something to do there (beside `lookAbout` in botrun.js). In Full auto they take beds when anybody is hurt or `restFor` says long, and somebody can pay. Characters a person plays are never shopped for.

## Screen
Tapping a trader, or "Trade with Marta" in the actions of a character next to them, opens a sheet over the map: who they are, whose purse (a picker when this device holds several), Buy and Sell as two tabs with a row and a 44 px button each, "Rooms for the night" at an inn. Too dear = disabled, with the shortfall in words. Close goes back to the map. No question in Big moments: shopping never holds play up, but the "move on?" question waits while the sheet is open.

## Order of work
1. traders.js, trouble `welcome`, populate, features' public fields (pure tests).
2. trade.js with buy, sell, bed and the sheet's change; boundary, snapshot, flow and log tests.
3. The sheet, 390 and 320 px, looked at.
4. Bots and `beginNext`; a Full auto run through a stop.
House rule `stops`: 'on' (default) | 'hand' (only when picked) .

**MD-227 (owner, 2026-12-30):** every tavern has its innkeeper, also one with a fight in it, and beds at any time of day; there are always stairs up, and three times in four nobody up there wants a fight.
