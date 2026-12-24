import { ProgressBar } from '@/components/ProgressBar';
import { formatBytes, formatDuration } from '@/lib/format';

/** Progress bar with amount, speed and time left. */
export function TransferStatus({ transfer, label }) {
  const { bytes, totalBytes, speed, secondsLeft } = transfer;
  return (
    <div>
      <ProgressBar value={bytes} max={totalBytes} label={label} />
      <p className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground tabular-nums">
        <span>
          {formatBytes(bytes)} of {formatBytes(totalBytes)}
        </span>
        {speed > 0 && bytes < totalBytes && (
          <span>
            {formatBytes(speed)}/s, {formatDuration(secondsLeft)} left
          </span>
        )}
      </p>
    </div>
  );
}
