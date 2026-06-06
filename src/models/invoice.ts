import mongoose from 'mongoose';

type InvoiceStatus = 'pending' | 'paid' | 'failed';

export interface IInvoice {
  merchantId: mongoose.Types.ObjectId;
  currency: string;
  amount: number;
  fee: number;
  amountToReceive: number;
  status: InvoiceStatus;
  createdAt: Date;
  updatedAt: Date;
}

const invoiceSchema = new mongoose.Schema<IInvoice>(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'Merchant',
    },
    currency: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    fee: {
      type: Number,
      required: true,
    },
    amountToReceive: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'pending',
    },
  },
  { timestamps: true },
);

export default mongoose.model<IInvoice>('Invoice', invoiceSchema);
