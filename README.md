# Pump.fun 6H Paper Sprint — Graduation-Run Bot

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b/recx82-ship-it/pump-fun-alpha/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b/recx82-ship-it/pump-fun-alpha/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b)

Deterministic paper-trading bot for make.fun's pumpfun-replay template
(10 SOL paper capital, 6-hour window, ranked by net PnL). It buys only
coins deep into the graduation run — real reserve already deep, recent
flow mostly buys, price near its peak — at 0.03 SOL, one buy per coin,
and exits on take profit, stop loss, a trailing stop after a good run,
or a time/quiet exit. Late in the window it relaxes the reserve filter
if it is short of the 20-coin minimum bar. Paper money only: no
wallet, no real trades.

## Run it

```sh
node main.ts
```

Bounty: https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-24-476f775b
