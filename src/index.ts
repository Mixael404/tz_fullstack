import app from './app';
import { connectMongo } from './db/mongoose';
import { connectRedis } from './db/redis';
import config from './config';

async function bootstrap(): Promise<void> {
  await connectMongo();
  await connectRedis();

  app.listen(config.port, () => {
    console.log(`Server running on port ${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
