import { config } from './config.js';
import { bus } from './bus.js';

/**
 * Registers high-performance order endpoints.
 * - POST /orders/close-all: emits a close-all event and publishes to Redis
 * - POST /orders/open-many: emits an open-many event with an array of orders
 * - POST /bot/activate: emits activation event which can trigger strategy to open positions
 */
export async function registerRoutes(fastify, redis) {
  const { pub } = redis;

  fastify.post('/orders/close-all', async (request, reply) => {
    const reason = request.body?.reason || 'manual';
    const evt = { type: 'close_all', reason, ts: Date.now() };
    bus.emit('orders.close_all', evt);
    // Respond immediately; publish in background for snappier UX
    reply.code(202).send({ ok: true });
    setImmediate(() => pub.publish(config.redisChannelOrders, JSON.stringify(evt)).catch(() => {}));
  });

  fastify.post('/orders/open-many', async (request, reply) => {
    const orders = Array.isArray(request.body?.orders) ? request.body.orders : [];
    const evt = { type: 'open_many', orders, ts: Date.now() };
    bus.emit('orders.open_many', evt);
    reply.code(202).send({ ok: true, count: orders.length });
    setImmediate(() => pub.publish(config.redisChannelOrders, JSON.stringify(evt)).catch(() => {}));
  });

  // Instant market buy/sell convenience endpoints to avoid client-side delays
  fastify.post('/orders/market/buy', async (request, reply) => {
    const { symbol, qty } = request.body || {};
    const evt = { type: 'open_many', orders: [{ symbol, side: 'BUY', qty }], ts: Date.now() };
    bus.emit('orders.open_many', evt);
    reply.code(202).send({ ok: true });
    setImmediate(() => pub.publish(config.redisChannelOrders, JSON.stringify(evt)).catch(() => {}));
  });

  fastify.post('/orders/market/sell', async (request, reply) => {
    const { symbol, qty } = request.body || {};
    const evt = { type: 'open_many', orders: [{ symbol, side: 'SELL', qty }], ts: Date.now() };
    bus.emit('orders.open_many', evt);
    reply.code(202).send({ ok: true });
    setImmediate(() => pub.publish(config.redisChannelOrders, JSON.stringify(evt)).catch(() => {}));
  });

  fastify.post('/bot/activate', async (request, reply) => {
    const params = request.body || {};
    // Ensure default window and multiple positions exposure
    if (typeof params.windowMs === 'undefined') params.windowMs = 30 * 60 * 1000;
    if (typeof params.maxPositions === 'undefined') params.maxPositions = 3;
    const payload = { type: 'bot_activate', params, ts: Date.now() };
    bus.emit('bot.activate', payload);
    reply.code(202).send({ ok: true });
    setImmediate(() => pub.publish(config.redisChannelEvents, JSON.stringify(payload)).catch(() => {}));
  });
}


