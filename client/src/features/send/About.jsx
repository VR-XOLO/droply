import { LIMITS } from '@droply/shared';
import { useEffect, useState } from 'react';
import { WindowCard } from '@/components/WindowCard';
import { getStats } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { wakeServer } from '@/lib/server-status';

const HOURS = LIMITS.shareTtlMs / (60 * 60 * 1000);

const STEPS = [
  ['Pick your files', 'Choose files or whole folders, then create a link.'],
  [
    'Share the link',
    `Send it or show the QR code. Up to ${LIMITS.maxReceivers} people can download at the same time.`,
  ],
  [
    'Keep your tab open',
    `Files come straight from your browser, so the link works while this tab is open, for up to ${HOURS} hours.`,
  ],
];

const BETWEEN_BROWSERS = [
  'Everything inside your files',
  'File and folder names',
  'The key that unlocks them, which is the last part of the link',
];

const ON_OUR_SERVER = [
  'How many files you share and their total size',
  'When the link was created and when it stops working',
  'Daily totals, with nothing that says who shared what',
];

function Facts({ items }) {
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item} className="px-4 py-3">
          {item}
        </li>
      ))}
    </ul>
  );
}

function Totals() {
  const [stats, setStats] = useState(null);

  // Waking the server now means it is usually ready before the first link is created.
  useEffect(() => {
    let current = true;
    wakeServer()
      .then(getStats)
      .then((result) => current && setStats(result))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  if (!stats?.transfersCompleted) return null;
  const { bytesTransferred, transfersCompleted } = stats;
  return (
    <p className="mt-16 border-t pt-8 font-display text-2xl font-bold text-balance sm:text-3xl">
      {formatBytes(bytesTransferred)} sent browser to browser so far, in{' '}
      {transfersCompleted.toLocaleString('en')}{' '}
      {transfersCompleted === 1 ? 'download' : 'downloads'}.
    </p>
  );
}

/** Below the file picker: how it works, what stays private, and public totals. */
export function About() {
  return (
    <>
      <section className="mt-20 border-t pt-10">
        <h2 className="text-3xl font-extrabold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-3">
          {STEPS.map(([title, text], index) => (
            <li key={title}>
              <h3 className="font-display text-lg font-bold">
                {index + 1}. {title}
              </h3>
              <p className="mt-1 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="mt-16">
        <h2 className="text-3xl font-extrabold tracking-tight">What stays between you</h2>
        <p className="mt-3 max-w-[62ch] text-lg text-muted-foreground">
          Files are encrypted in your browser and unlocked in theirs. Our server only introduces the
          two browsers to each other.
        </p>
        <div className="mt-6 grid items-start gap-6 md:grid-cols-2">
          <WindowCard title="Only in your browsers">
            <Facts items={BETWEEN_BROWSERS} />
          </WindowCard>
          <WindowCard title="Stored on our server">
            <Facts items={ON_OUR_SERVER} />
          </WindowCard>
        </div>
        <p className="mt-4 max-w-[70ch] text-muted-foreground">
          There is one exception, and only if you ask for it. Suggest with AI sends the files you
          pick to Google Gemini through our server. We don’t keep them, and the description you
          approve is encrypted before we store it.
        </p>
        <p className="mt-4 max-w-[70ch] text-muted-foreground">
          To connect directly, your browser and theirs learn each other’s IP address, as in a video
          call. Public servers run by Google and Cloudflare see your IP address to help find a
          route.
        </p>
      </section>
      <Totals />
    </>
  );
}
