import 'dotenv/config';

const config = {
  port: parseInt(process.env.PORT ?? '3000', 10),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/payment-service',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  webhookTimestampTolerance: parseInt(process.env.WEBHOOK_TIMESTAMP_TOLERANCE ?? '300', 10),
  merchantCacheTtl: parseInt(process.env.MERCHANT_CACHE_TTL ?? '60', 10),
};

export default config;
