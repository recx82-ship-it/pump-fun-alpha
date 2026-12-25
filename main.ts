// Pump.fun 6H Paper Sprint (Dec 24 Alpha) entry.
// Paper money on the official replay only: no wallet, no real trades.
// The grader runs `node /bot/main.ts`; the strategy is in strategy.ts
// and the SDK shim is vendored unchanged in vendor/makefun-bot.ts.

import { runBot } from "./vendor/makefun-bot.ts";
import { createStrategy, DEFAULT_PARAMS } from "./strategy.ts";

await runBot(createStrategy({ ...DEFAULT_PARAMS }));
