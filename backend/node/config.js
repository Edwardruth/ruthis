export const config = {
  port: Number(process.env.ORDER_SERVICE_PORT || 5050),
  host: process.env.ORDER_SERVICE_HOST || '0.0.0.0',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  redisChannelOrders: process.env.REDIS_CHANNEL_ORDERS || 'orders',
  redisChannelEvents: process.env.REDIS_CHANNEL_EVENTS || 'order-events'
};


