import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app';
import Merchant from '../models/merchants';
import Invoice from '../models/invoice';
import { setupTestDB, teardownTestDB, clearTestDB } from './helpers';

jest.mock('../db/redis', () => ({
  redis: {
    get: jest.fn().mockResolvedValue(null),
    setex: jest.fn().mockResolvedValue('OK'),
    set: jest.fn().mockResolvedValue('OK'),
  },
  connectRedis: jest.fn().mockResolvedValue(undefined),
}));

let merchantId: string;

beforeAll(async () => {
  await setupTestDB();
  const merchant = await Merchant.create({
    name: 'Test Merchant',
    feePercent: 0.02,
    webhookSecret: 'test-secret',
  });
  merchantId = merchant._id.toString();
});

afterAll(teardownTestDB);
afterEach(clearTestDB);

describe('POST /invoice', () => {
  test('creates invoice and calculates fee correctly', async () => {
    const res = await request(app).post('/invoice').send({
      amount: 10000,
      currency: 'USD',
      merchantId,
    });

    expect(res.status).toBe(201);
    expect(res.body.amount).toBe(10000);
    expect(res.body.fee).toBe(200);
    expect(res.body.amountToReceive).toBe(9800);
    expect(res.body.currency).toBe('USD');
    expect(res.body.status).toBe('pending');
    expect(res.body.invoiceId).toBeDefined();
  });

  test('rounds fee to integer', async () => {
    const res = await request(app).post('/invoice').send({
      amount: 1001,
      currency: 'USD',
      merchantId,
    });

    expect(res.status).toBe(201);
    expect(Number.isInteger(res.body.fee)).toBe(true);
    expect(res.body.amountToReceive).toBe(res.body.amount - res.body.fee);
  });

  test('returns 400 for non-integer amount', async () => {
    const res = await request(app).post('/invoice').send({
      amount: 100.5,
      currency: 'USD',
      merchantId,
    });
    expect(res.status).toBe(400);
  });

  test('returns 400 for zero amount', async () => {
    const res = await request(app).post('/invoice').send({
      amount: 0,
      currency: 'USD',
      merchantId,
    });
    expect(res.status).toBe(400);
  });

  test('returns 400 for missing currency', async () => {
    const res = await request(app).post('/invoice').send({
      amount: 1000,
      merchantId,
    });
    expect(res.status).toBe(400);
  });

  test('returns 404 for unknown merchantId', async () => {
    const res = await request(app).post('/invoice').send({
      amount: 1000,
      currency: 'USD',
      merchantId: new mongoose.Types.ObjectId().toString(),
    });
    expect(res.status).toBe(404);
  });
});

describe('GET /invoice/:id', () => {
  test('returns invoice by id', async () => {
    const merchant = await Merchant.create({
      name: 'TMP',
      feePercent: 0.01,
      webhookSecret: 's',
    });
    const invoice = await Invoice.create({
      merchantId: merchant._id,
      currency: 'USD',
      amount: 5000,
      fee: 50,
      amountToReceive: 4950,
    });

    const res = await request(app).get(`/invoice/${invoice._id}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(res.body.amount).toBe(5000);
  });

  test('returns 404 for unknown id', async () => {
    const res = await request(app).get(`/invoice/${new mongoose.Types.ObjectId()}`);
    expect(res.status).toBe(404);
  });

  test('returns 400 for invalid id format', async () => {
    const res = await request(app).get('/invoice/not-an-id');
    expect(res.status).toBe(400);
  });
});
