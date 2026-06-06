import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import Invoice from '../models/invoice';
import { getMerchantById } from '../services/merchantCache';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const { amount, currency, merchantId } = req.body;

    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive integer (minor currency units, e.g. cents)' });
    }
    if (!currency || typeof currency !== 'string') {
      return res.status(400).json({ error: 'currency is required' });
    }
    if (!merchantId || !mongoose.isValidObjectId(merchantId)) {
      return res.status(400).json({ error: 'merchantId must be a valid ObjectId' });
    }

    const merchant = await getMerchantById(merchantId);
    if (!merchant) {
      return res.status(404).json({ error: 'Merchant not found' });
    }

    const fee = Math.round(amount * merchant.feePercent);
    const amountToReceive = amount - fee;

    const invoice = await Invoice.create({
      merchantId: new mongoose.Types.ObjectId(merchantId),
      currency: currency.toUpperCase(),
      amount,
      fee,
      amountToReceive,
    });

    return res.status(201).json({
      invoiceId: invoice._id,
      amount: invoice.amount,
      fee: invoice.fee,
      amountToReceive: invoice.amountToReceive,
      currency: invoice.currency,
      status: invoice.status,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid invoice id' });
    }

    const invoice = await Invoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    return res.json({
      invoiceId: invoice._id,
      merchantId: invoice.merchantId,
      amount: invoice.amount,
      fee: invoice.fee,
      amountToReceive: invoice.amountToReceive,
      currency: invoice.currency,
      status: invoice.status,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
