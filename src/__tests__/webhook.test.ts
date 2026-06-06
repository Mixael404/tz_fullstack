import crypto from 'crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app';
import Merchant from '../models/merchants';
import Invoice from '../models/invoice';
import { setupTestDB, teardownTestDB, clearTestDB } from './helpers';

const WEBHOOK_SECRET = 'test-webhook-secret';

const redisMock = {
  get: jest.fn().mockResolvedValue(null),
  setex: jest.fn().mockResolvedValue('OK'),
  set: jest.fn().mockResolvedValue('OK'),
};

jest.mock('../db/redis', () => ({
  redis: redisMock,
  connectRedis: jest.fn().mockResolvedValue(undefined),
}));

function sign(body: object, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(body))
    .digest('hex');
}

function validHeaders(body: object, secret = WEBHOOK_SECRET) {
  return {
    'x-signature': sign(body, secret),
    'x-timestamp': String(Math.floor(Date.now() / 1000)),
    'x-nonce': crypto.randomUUID(),
  };
}

let merchantId: mongoose.Types.ObjectId;
let invoiceId: mongoose.Types.ObjectId;

beforeAll(setupTestDB);
afterAll(teardownTestDB);

beforeEach(async () => {
  await clearTestDB();
  redisMock.get.mockResolvedValue(null);
  redisMock.set.mockResolvedValue('OK');

  const merchant = await Merchant.create({
    name: 'Test',
    feePercent: 0.02,
    webhookSecret: WEBHOOK_SECRET,
  });
  merchantId = merchant._id as mongoose.Types.ObjectId;

  const invoice = await Invoice.create({
    merchantId,
    currency: 'USD',
    amount: 10000,
    fee: 200,
    amountToReceive: 9800,
  });
  invoiceId = invoice._id as mongoose.Types.ObjectId;
});

describe('POST /webhook — signature verification', () => {
  test('accepts request with valid signature', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };
    const res = await request(app)
      .post('/webhook')
      .set(validHeaders(body))
      .send(body);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('paid');
  });

  test('rejects request with wrong signature', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };
    const res = await request(app)
      .post('/webhook')
      .set({ ...validHeaders(body), 'x-signature': 'a'.repeat(64) })
      .send(body);

    expect(res.status).toBe(401);
  });

  test('rejects request with wrong secret', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };
    const res = await request(app)
      .post('/webhook')
      .set(validHeaders(body, 'wrong-secret'))
      .send(body);

    expect(res.status).toBe(401);
  });

  test('rejects expired timestamp', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };
    const expiredTs = String(Math.floor(Date.now() / 1000) - 600);
    const res = await request(app)
      .post('/webhook')
      .set({ ...validHeaders(body), 'x-timestamp': expiredTs })
      .send(body);

    expect(res.status).toBe(400);
  });

  test('rejects request with missing headers', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };
    const res = await request(app).post('/webhook').send(body);
    expect(res.status).toBe(400);
  });
});

describe('POST /webhook — idempotency', () => {
  test('processes paid status exactly once on repeated delivery', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };

    const first = await request(app)
      .post('/webhook')
      .set(validHeaders(body))
      .send(body);

    expect(first.status).toBe(200);
    expect(first.body.status).toBe('paid');

    const invoice = await Invoice.findById(invoiceId);
    expect(invoice?.status).toBe('paid');

    const second = await request(app)
      .post('/webhook')
      .set(validHeaders(body))
      .send(body);

    expect(second.status).toBe(200);
    expect(second.body.alreadyProcessed).toBe(true);
    expect(second.body.status).toBe('paid');

    const invoiceAfter = await Invoice.findById(invoiceId);
    expect(invoiceAfter?.status).toBe('paid');
  });

  test('rejects duplicate nonce', async () => {
    const body = { invoiceId: invoiceId.toString(), status: 'paid' };
    const headers = validHeaders(body);

    await request(app).post('/webhook').set(headers).send(body);

    redisMock.set.mockResolvedValueOnce(null);

    const res = await request(app).post('/webhook').set(headers).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/duplicate nonce/i);
  });

  test('failed status does not change already paid invoice', async () => {
    const paidBody = { invoiceId: invoiceId.toString(), status: 'paid' };
    await request(app).post('/webhook').set(validHeaders(paidBody)).send(paidBody);

    const failedBody = { invoiceId: invoiceId.toString(), status: 'failed' };
    const res = await request(app)
      .post('/webhook')
      .set(validHeaders(failedBody))
      .send(failedBody);

    expect(res.status).toBe(200);
    expect(res.body.alreadyProcessed).toBe(true);

    const invoice = await Invoice.findById(invoiceId);
    expect(invoice?.status).toBe('paid');
  });
});
