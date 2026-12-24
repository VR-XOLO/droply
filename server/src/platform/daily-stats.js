import mongoose from 'mongoose';

const count = { type: Number, default: 0 };

// One anonymous record per UTC day. The id is the date, such as "2026-12-24".
const dailyStatSchema = new mongoose.Schema(
  {
    _id: String,
    sharesCreated: count,
    transfersCompleted: count,
    bytesTransferred: count,
    aiRequests: count,
  },
  { versionKey: false },
);

export const DailyStat = mongoose.model('DailyStat', dailyStatSchema);

const DUPLICATE_KEY = 11000;

const today = () => new Date().toISOString().slice(0, 10);

/** Add to today's totals, for example `{ sharesCreated: 1 }`. */
export async function addToDailyStats(increments) {
  await DailyStat.updateOne({ _id: today() }, { $inc: increments }, { upsert: true });
}

/**
 * Count one AI request, unless today's are used up. Returns whether it may go ahead.
 * Kept in the database so a restart does not reset it.
 */
export async function takeDailyAiRequest(limit) {
  // Once the limit is reached nothing matches, so the upsert collides with today's record.
  // Two first requests of the day can also collide, which is why it tries twice.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await DailyStat.updateOne(
        { _id: today(), aiRequests: { $not: { $gte: limit } } },
        { $inc: { aiRequests: 1 } },
        { upsert: true, setDefaultsOnInsert: false },
      );
      return true;
    } catch (error) {
      if (error.code !== DUPLICATE_KEY) throw error;
    }
  }
  return false;
}
