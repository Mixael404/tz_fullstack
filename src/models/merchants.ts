import mongoose from 'mongoose';

interface IMerchant {
  name: string;
  feePercent: number;
  webhookSecret: string;
}

const merchantSchema = new mongoose.Schema<IMerchant>({
  name: {
    type: String,
    required: true,
  },
  feePercent: {
    type: Number,
    required: true,
    default: 0,
  },
  webhookSecret: {
    type: String,
    required: true,
  },
}, { timestamps: true });

export default mongoose.model<IMerchant>('Merchant', merchantSchema);
