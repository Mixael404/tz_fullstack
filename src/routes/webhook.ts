import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Invoice from '../models/invoice';
import { getMerchantById } from '../services/merchantCache';
import { redis } from '../db/redis';
import config from '../config';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const signature = req.headers['x-signature'] as string | undefined;
    const timestamp = req.headers['x-timestamp'] as string | undefined;
    const nonce = req.headers['x-nonce'] as string | undefined;

    if (!signature || !timestamp || !nonce) {
      return res.status(400).json({ error: 'Missing required headers: X-Signature, X-Timestamp, X-Nonce' });
    }

    const now = Math.floor(Date.now() / 1000);
    const ts = parseInt(timestamp, 10);
    if (isNaN(ts) || Math.abs(now - ts) > config.webhookTimestampTolerance) {
      return res.status(400).json({ error: 'Timestamp is expired or invalid' });
    }

    const { invoiceId, status } = req.body;

    if (!invoiceId || !mongoose.isValidObjectId(invoiceId)) {
      return res.status(400).json({ error: 'invoiceId must be a valid ObjectId' });
    }
    if (status !== 'paid' && status !== 'failed') {
      return res.status(400).json({ error: 'status must be paid or failed' });
    }

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const merchant = await getMerchantById(invoice.merchantId.toString());
    if (!merchant) {
      return res.status(404).json({ error: 'Merchant not found' });
    }

    const rawBody: Buffer = (req as any).rawBody;
    const expected = crypto
      .createHmac('sha256', merchant.webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'hex');
    const expBuf = Buffer.from(expected, 'hex');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(401).json({ error: 'Invalid signature' });
    }

    const nonceKey = `nonce:${nonce}`;
    const stored = await redis.set(nonceKey, '1', 'EX', config.webhookTimestampTolerance * 2, 'NX');
    if (stored === null) {
      return res.status(400).json({ error: 'Duplicate nonce' });
    }

    const updated = await Invoice.findOneAndUpdate(
      { _id: invoiceId, status: 'pending' },
      { $set: { status } },
      { new: true },
    );

    if (!updated) {
      return res.json({ invoiceId, status: invoice.status, alreadyProcessed: true });
    }

    return res.json({ invoiceId, status: updated.status });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
