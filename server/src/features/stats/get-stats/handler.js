import { DailyStat } from '../../../platform/daily-stats.js';

export async function getStats() {
  const [totals] = await DailyStat.aggregate([
    {
      $group: {
        _id: null,
        sharesCreated: { $sum: '$sharesCreated' },
        transfersCompleted: { $sum: '$transfersCompleted' },
        bytesTransferred: { $sum: '$bytesTransferred' },
      },
    },
    { $project: { _id: 0 } },
  ]);
  return totals ?? { sharesCreated: 0, transfersCompleted: 0, bytesTransferred: 0 };
}
