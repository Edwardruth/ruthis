import Fastify from 'fastify';
import { config } from './config.js';
import { createRedisClients } from './redis.js';
import { registerRoutes } from './routes.js';
import { bus } from './bus.js';
import { initStrategy } from './strategy.js';
import { initHistory, getRecent } from './history.js';
import cors from '@fastify/cors';

async function start() {
  const fastify = Fastify({ logger: { level: process.env.LOG_LEVEL || 'info' } });
  const logger = fastify.log;
  await fastify.register(cors, {
    origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/],
    methods: ['GET','POST','DELETE','PUT','OPTIONS'],
    credentials: false
  });
  const redis = createRedisClients(logger);
  initHistory(logger);

  // Subscribe to incoming order events from other producers if needed
  await redis.sub.subscribe(config.redisChannelOrders);
  await redis.sub.subscribe(config.redisChannelEvents);

  redis.sub.on('message', (channel, message) => {
    try {
      const payload = JSON.parse(message);
      bus.emit(`redis.${channel}`, payload);
    } catch (err) {
      logger.error({ err, channel, message }, 'Failed to parse Redis message');
    }
  });

  await registerRoutes(fastify, redis);

  // Strategy: on bot activation, compute and publish multiple orders
  initStrategy({
    publisher: async (evt) => redis.pub.publish(config.redisChannelOrders, JSON.stringify(evt)),
    logger
  });

  const autoActivate = async () => {
    if ((process.env.AUTO_ACTIVATE || 'true').toLowerCase() !== 'true') return;
    const params = {
      symbol: process.env.SYMBOL || 'BTCUSDT',
      side: process.env.SIDE || 'BUY',
      baseQty: process.env.BASE_QTY || '0.03',
      leverage: process.env.LEVERAGE || '1',
      maxPositions: Number(process.env.MAX_POSITIONS || 3),
      windowMs: Number(process.env.WINDOW_MS || 30 * 60 * 1000)
    };
    const payload = { type: 'bot_activate', params, ts: Date.now() };
    // Emit locally so strategy kicks in immediately
    bus.emit('bot.activate', payload);
    // Publish to Redis so external workers can react
    await redis.pub.publish(config.redisChannelEvents, JSON.stringify(payload));
    logger.info({ params }, 'Bot auto-activated on startup');
  };

  fastify.get('/health', async () => ({ status: 'ok' }));
  fastify.get('/history', async (request) => {
    const limit = request.query?.limit;
    return { items: getRecent(limit) };
  });

  await fastify.listen({ port: config.port, host: config.host });
  // Fire auto-activation after server is ready
  autoActivate().catch((err) => logger.error({ err }, 'Auto-activate failed'));
}

start().catch((err) => {
  console.error('Order service failed to start', err);
  process.exit(1);
});


