import { Check, Copy } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

export function ShareLink({ link }) {
  const [copied, setCopied] = useState(false);
  const field = useRef(null);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Clipboard access can be blocked. Select the link so it can be copied by hand.
      field.current.select();
    }
  }

  return (
    <div>
      <label htmlFor="share-link" className="font-semibold">
        Share link
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="share-link"
          ref={field}
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
          className="h-12 min-w-0 shrink-0 rounded-md border-2 border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:flex-1 sm:shrink"
        />
        <Button className="h-12 text-base font-semibold has-[>svg]:px-6" onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      <div className="mt-5 flex items-center gap-5">
        {/* Drawn in the browser. Scanners need dark on light, so it ignores the theme. */}
        <QRCodeSVG
          value={link}
          size={148}
          marginSize={3}
          bgColor="#ffffff"
          fgColor="#0a2a33"
          title="QR code for the share link"
          className="shrink-0 rounded-lg"
        />
        <div>
          <p className="font-semibold">Or scan it with a phone</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Anyone with the link or this code can download the files, so show them only to people
            you trust.
          </p>
        </div>
      </div>
      <span role="status" className="sr-only">
        {copied ? 'Link copied' : ''}
      </span>
    </div>
  );
}
