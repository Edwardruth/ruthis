import Decimal from 'decimal.js';
import { bus } from './bus.js';
import { config } from './config.js';

/**
 * Simple 30-min analysis mock: splits desired notional/qty across N positions.
 * Real implementation should fetch OHLCV for 30 minutes and compute signals.
 */
export function initStrategy({ publisher, logger }) {
  const analyzeAndBuildOrders = (params) => {
    const now = Date.now();
    const windowMs = Number(params.windowMs || 30 * 60 * 1000);
    const endTs = now;
    const startTs = endTs - windowMs;

    const symbol = params.symbol || 'BTCUSDT';
    const allowShorts = Boolean(params.allowShorts || false);
    const requestedSide = (params.side || 'BUY').toUpperCase();
    const side = allowShorts ? requestedSide : 'BUY';
    
    // Use custom position values from frontend if provided
    const baseQty = new Decimal(params.baseQty || params.amount || '0.01');
    const positionsCount = Math.max(2, Number(params.maxPositions || 3));
    const leverage = new Decimal(params.leverage || 1);
    
    // Use custom price if provided, otherwise use current market price
    const customPrice = params.price || params.entryPrice;
    const price = customPrice ? new Decimal(customPrice) : null;

    const orders = [];
    const step = baseQty.div(positionsCount);

    for (let i = 0; i < positionsCount; i++) {
      const qty = step.mul(i + 1).mul(leverage).toDecimalPlaces(8, Decimal.ROUND_DOWN);
      const order = { 
        symbol, 
        side, 
        qty: qty.toNumber(), 
        meta: { startTs, endTs, idx: i, allowShorts }
      };
      
      // Add custom price if provided
      if (price) {
        order.price = price.toNumber();
      }
      
      orders.push(order);
    }

    return orders;
  };

  bus.on('bot.activate', async (payload) => {
    try {
      const params = payload?.params || {};
      const orders = analyzeAndBuildOrders(params);
      await publisher({ type: 'open_many', orders, ts: Date.now() });
      logger.info({ count: orders.length }, 'Strategy published multiple orders');
    } catch (err) {
      logger.error({ err }, 'Strategy failed to publish orders');
    }
  });
}


