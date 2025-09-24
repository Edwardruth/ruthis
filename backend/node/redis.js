import Redis from 'ioredis';
import { config } from './config.js';
import { EventEmitter } from 'events';

export function createRedisClients(logger) {
	const disableRedis = (process.env.DISABLE_REDIS || '').toLowerCase() === 'true' || config.redisUrl === 'none';
	if (disableRedis) {
		const emitter = new EventEmitter();
		const sub = new EventEmitter();
		const pub = {
			publish: async (channel, message) => {
				// Immediately echo to local subscriber for simplicity
				setImmediate(() => sub.emit('message', channel, message));
				return 1;
			}
		};
		// Provide subscribe API similar to ioredis
		sub.subscribe = async () => 1;
		// Mimic event lifecycle
		setImmediate(() => {
			logger.info('[redis:pub] mock ready');
			logger.info('[redis:sub] mock ready');
		});
		return { pub, sub };
	}

	const opts = {
		enableReadyCheck: true,
		lazyConnect: false,
		keepAlive: 1,
		connectTimeout: 5000,
		commandTimeout: 4000,
		enableOfflineQueue: true,
		maxRetriesPerRequest: null, // don't fail commands due to per-request retry cap
		retryStrategy(times) {
			// decorrelated jitter backoff: base 100ms, cap 3000ms
			const base = 100;
			const cap = 3000;
			const sleep = Math.min(cap, Math.floor(base * Math.pow(2, Math.random() * times)));
			return sleep;
		},
		reconnectOnError(err) {
			const msg = err?.message || '';
			// reconnect on READONLY or connection reset/protocol errors
			if (msg.includes('READONLY') || msg.includes('ECONNRESET') || msg.includes('NR_CLOSED')) {
				return true;
			}
			return false;
		}
	};

	const pub = new Redis(config.redisUrl, opts);
	const sub = new Redis(config.redisUrl, opts);

	const onError = (label) => (err) => logger.error({ err }, `[redis:${label}] error`);
	const onConnect = (label) => () => logger.info(`[redis:${label}] connected`);
	const onReady = (label) => () => logger.info(`[redis:${label}] ready`);

	pub.on('error', onError('pub'));
	sub.on('error', onError('sub'));
	pub.on('connect', onConnect('pub'));
	sub.on('connect', onConnect('sub'));
	pub.on('ready', onReady('pub'));
	sub.on('ready', onReady('sub'));

	return { pub, sub };
}


