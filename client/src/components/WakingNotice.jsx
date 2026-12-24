import { serverStatus } from '@/lib/server-status';
import { useStore } from '@/lib/store';

/** Explains a long first wait. Free hosting puts the server to sleep when nobody uses it. */
export function WakingNotice() {
  const { waking } = useStore(serverStatus);
  return (
    <p role="status" className="mt-3 max-w-[50ch] text-lg text-muted-foreground empty:hidden">
      {waking && 'Our server was asleep and is waking up. This can take about a minute.'}
    </p>
  );
}
