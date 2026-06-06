import Merchant from '../models/merchants';
import { redis } from '../db/redis';
import config from '../config';

export interface CachedMerchant {
  _id: string;
  name: string;
  feePercent: number;
  webhookSecret: string;
}

export async function getMerchantById(id: string): Promise<CachedMerchant | null> {
  const cacheKey = `merchant:${id}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached) as CachedMerchant;
  }

  const merchant = await Merchant.findById(id).lean();
  if (!merchant) {
    return null;
  }

  const value: CachedMerchant = {
    _id: merchant._id.toString(),
    name: merchant.name,
    feePercent: merchant.feePercent,
    webhookSecret: merchant.webhookSecret,
  };

  await redis.setex(cacheKey, config.merchantCacheTtl, JSON.stringify(value));
  return value;
}
