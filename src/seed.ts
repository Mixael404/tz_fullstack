import { connectMongo } from './db/mongoose';
import { mongoose } from './db/mongoose';
import Merchant from './models/merchants';

async function seed(): Promise<void> {
  await connectMongo();

  const existing = await Merchant.findOne({ name: 'Demo Merchant' });
  if (existing) {
    console.log('Seed merchant already exists');
    console.log('  _id:          ', existing._id.toString());
    console.log('  feePercent:   ', existing.feePercent);
    console.log('  webhookSecret:', existing.webhookSecret);
    return;
  }

  const merchant = await Merchant.create({
    name: 'Demo Merchant',
    feePercent: 0.02,
    webhookSecret: 'demo-secret-change-in-production',
  });

  console.log('Merchant created:');
  console.log('  _id:          ', merchant._id.toString());
  console.log('  name:         ', merchant.name);
  console.log('  feePercent:   ', merchant.feePercent);
  console.log('  webhookSecret:', merchant.webhookSecret);
}

seed()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => mongoose.disconnect());
