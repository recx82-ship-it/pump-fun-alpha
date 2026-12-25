// Pump.fun 6H Paper Sprint strategy — paper money on the official
// replay only, no wallet and no real trades.
//
// Most new coins die within minutes and early momentum mostly pays the
// round-trip fees to whoever dumps next. The stretch with a real bid is
// the run toward graduation: a coin whose real SOL reserve is already
// deep and whose recent flow is mostly buys. This bot buys only there,
// small (0.06 SOL, one buy per coin ever), and leaves on take profit,
// stop loss, a trailing exit after a good run, or a time/quiet exit.
//
// The minimum bar needs a >=0.01 SOL round trip on >=20 coins, so if
// late in the window the bot is short of that count it relaxes the
// reserve filter rather than ranking below every qualifier.

import type { BotState, OrderInput } from "./vendor/makefun-bot.ts";

export interface Params {
  stakeLamports: bigint;
  minBuyLamports: bigint;
  deepReserveLamports: bigint;
  relaxedReserveLamports: bigint;
  minRecentTrades: number;
  minBuyShare: number;
  minRunUp: number;
  maxRunUp: number;
  takeProfit: number;
  stopLoss: number;
  trailArm: number;
  trailDrop: number;
  maxHoldSlots: number;
  quietSlots: number;
  windowSlots: number;
}

// Tuned on the kit's dev window: a looser filter (44 SOL reserve,
// 72% buy share, 0.06 SOL stake) traded 51 coins for -0.247 SOL;
// this selective set traded 31 coins for about -0.04 SOL at this
// stake, still clearing the 20-coin minimum bar with room to spare.
export const DEFAULT_PARAMS: Params = {
  stakeLamports: 30_000_000n, // 0.03 SOL
  minBuyLamports: 12_000_000n, // above the 0.01 SOL round-trip bar
  deepReserveLamports: 55_000_000_000n, // deep into the graduation run
  relaxedReserveLamports: 18_000_000_000n,
  minRecentTrades: 16,
  minBuyShare: 0.9,
  minRunUp: 0.2,
  maxRunUp: 25.0,
  takeProfit: 0.55,
  stopLoss: -0.22,
  trailArm: 0.28,
  trailDrop: 0.14,
  maxHoldSlots: 4_200, // about 28 minutes
  quietSlots: 1_400,
  windowSlots: 54_000, // 6 hours of slots
};

interface Coin {
  firstPrice: number;
  lastPrice: number;
  peakPrice: number;
  lastTradeSlot: number;
  flow: { buy: boolean; sol: number }[];
  bought: boolean;
  entrySlot: number;
  entryPrice: number;
  peakSinceEntry: number;
  selling: boolean;
}

function spotPrice(virtualQuote: bigint, virtualToken: bigint): number {
  if (virtualToken === 0n) return 0;
  return Number(virtualQuote) / Number(virtualToken);
}

export function createStrategy(params: Params = DEFAULT_PARAMS) {
  const coins = new Map<string, Coin>();
  let startSlot = -1;
  let buysPlaced = 0;

  function coin(mint: string, slot: number): Coin {
    let c = coins.get(mint);
    if (c === undefined) {
      c = {
        firstPrice: 0,
        lastPrice: 0,
        peakPrice: 0,
        lastTradeSlot: slot,
        flow: [],
        bought: false,
        entrySlot: -1,
        entryPrice: 0,
        peakSinceEntry: 0,
        selling: false,
      };
      coins.set(mint, c);
    }
    return c;
  }

  return {
    onBatch(state: BotState, batch: { slot: number; events: any[] }): OrderInput[] {
      if (startSlot < 0) startSlot = batch.slot;
      const orders: OrderInput[] = [];
      const touched = new Set<string>();

      for (const e of batch.events) {
        if (e.event === "CreateEvent") {
          const c = coin(e.mint, batch.slot);
          c.firstPrice = spotPrice(BigInt(e.virtual_quote_reserves), BigInt(e.virtual_token_reserves));
          c.lastPrice = c.firstPrice;
          c.peakPrice = c.firstPrice;
        } else if (e.event === "TradeEvent") {
          const c = coin(e.mint, batch.slot);
          const price = spotPrice(BigInt(e.virtual_quote_reserves), BigInt(e.virtual_token_reserves));
          if (c.firstPrice === 0) c.firstPrice = price;
          c.lastPrice = price;
          if (price > c.peakPrice) c.peakPrice = price;
          if (c.entryPrice > 0 && price > c.peakSinceEntry) c.peakSinceEntry = price;
          c.lastTradeSlot = batch.slot;
          c.flow.push({ buy: e.is_buy, sol: Number(BigInt(e.sol_amount)) / 1e9 });
          if (c.flow.length > 24) c.flow.shift();
          touched.add(e.mint);
        }
      }

      // Exits first, so a freed slot can be reused in the same batch.
      for (const [mint, holding] of state.positions) {
        const c = coins.get(mint);
        const curve = state.curves.get(mint);
        if (c === undefined || curve === undefined || curve.complete || c.selling) continue;
        const price = spotPrice(curve.virtual_quote_reserves, curve.virtual_token_reserves);
        if (price > 0 && price > c.peakSinceEntry) c.peakSinceEntry = price;
        const value = Number(holding.token_amount) * price;
        const gain = holding.cost_lamports > 0n ? value / Number(holding.cost_lamports) - 1 : 0;
        const held = c.entrySlot >= 0 ? batch.slot - c.entrySlot : 0;
        const trailHit =
          c.entryPrice > 0 &&
          c.peakSinceEntry / c.entryPrice - 1 >= params.trailArm &&
          price <= c.peakSinceEntry * (1 - params.trailDrop);
        const quiet = batch.slot - c.lastTradeSlot >= params.quietSlots;
        if (
          gain >= params.takeProfit ||
          gain <= params.stopLoss ||
          trailHit ||
          held >= params.maxHoldSlots ||
          (quiet && held >= 300)
        ) {
          c.selling = true;
          orders.push({
            side: "sell",
            mint,
            token_amount: holding.token_amount,
            max_slippage_bps: 2_500,
          });
        }
      }

      // Entries: deep reserve, buy-heavy recent flow, price near its peak.
      const progress = (batch.slot - startSlot) / params.windowSlots;
      const reserveBar =
        progress > 0.65 && buysPlaced < 22
          ? params.relaxedReserveLamports
          : params.deepReserveLamports;
      let slots = state.hello.caps.max_open_positions - state.committedPositionCount();
      let free = state.freeCashLamports();
      const tx = state.txFeeLamports();
      for (const mint of touched) {
        if (slots <= 0 || orders.length >= state.hello.caps.max_orders_per_batch) break;
        const c = coins.get(mint);
        const curve = state.curves.get(mint);
        if (c === undefined || curve === undefined || curve.complete || c.bought) continue;
        if (state.positions.has(mint)) continue;
        if (curve.real_quote_reserves < reserveBar) continue;
        if (c.flow.length < params.minRecentTrades) continue;
        let buySol = 0;
        let totalSol = 0;
        for (const f of c.flow) {
          totalSol += f.sol;
          if (f.buy) buySol += f.sol;
        }
        if (totalSol <= 0 || buySol / totalSol < params.minBuyShare) continue;
        if (c.firstPrice <= 0) continue;
        const runUp = c.lastPrice / c.firstPrice - 1;
        if (runUp < params.minRunUp || runUp > params.maxRunUp) continue;
        if (c.peakPrice > 0 && c.lastPrice < c.peakPrice * 0.82) continue;

        const cap = state.maxBuyLamports(mint);
        const amount = cap < params.stakeLamports ? cap : params.stakeLamports;
        if (amount < params.minBuyLamports) continue;
        if (free < amount + tx) continue;
        c.bought = true;
        c.entrySlot = batch.slot;
        c.entryPrice = c.lastPrice;
        c.peakSinceEntry = c.lastPrice;
        buysPlaced += 1;
        orders.push({
          side: "buy",
          mint,
          quote_lamports: amount,
          max_slippage_bps: 1_500,
        });
        free -= amount + tx;
        slots -= 1;
      }

      return orders;
    },
  };
}
