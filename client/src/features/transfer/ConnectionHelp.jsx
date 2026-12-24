import { Button } from '@/components/ui/button';

export function ConnectionHelp({ onRetry }) {
  return (
    <div role="alert">
      <p className="font-semibold">We couldn’t connect your devices directly.</p>
      <p className="mt-1 text-muted-foreground">
        This can happen on office, school or some mobile networks. Try putting both devices on the
        same Wi-Fi, using a mobile hotspot, or turning off your VPN.
      </p>
      <Button className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
