import mongoose from 'mongoose';

const count = { type: Number, default: 0 };

// One anonymous record per UTC day. The id is the date, such as "2026-12-24".
const dailyStatSchema = new mongoose.Schema(
  { _id: String, sharesCreated: count, transfersCompleted: count, bytesTransferred: count },
  { versionKey: false },
);

export const DailyStat = mongoose.model('DailyStat', dailyStatSchema);

/** Add to today's totals, for example `{ sharesCreated: 1 }`. */
export async function addToDailyStats(increments) {
  const today = new Date().toISOString().slice(0, 10);
  await DailyStat.updateOne({ _id: today }, { $inc: increments }, { upsert: true });
}
