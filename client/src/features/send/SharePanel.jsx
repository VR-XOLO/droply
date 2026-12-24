import { ERROR_CODES, LIMITS } from '@droply/shared';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { AiPanel } from '@/features/ai/AiPanel';
import { ReceiverList } from '@/features/send/ReceiverList';
import { ShareLink } from '@/features/send/ShareLink';
import { WakingNotice } from '@/components/WakingNotice';
import { useStore } from '@/lib/store';

function EndedMessage({ errorCode }) {
  if (errorCode === ERROR_CODES.shareExpired) {
    return 'This link has expired. Create a new one to keep sharing.';
  }
  return 'This link has stopped working because the connection to Droply was lost for too long.';
}

function CreateFailed({ errorCode }) {
  if (errorCode === ERROR_CODES.rateLimited) {
    return 'A lot of links have been created from your network. Wait a few minutes, then try again.';
  }
  return 'We couldn’t reach Droply’s server. Check your connection and try again.';
}

/** Shown once a link has been requested. The parent keeps the controller. */
export function SharePanel({ controller, files, warnings, onStop }) {
  const { status, link, receivers, errorCode, aiAvailable } = useStore(controller.store);
  const live = status === 'live' || status === 'reconnecting';
  const present = receivers.filter((receiver) => receiver.status !== 'left').length;

  const heading = useRef(null);
  const settled = status !== 'creating';

  // The button that was pressed is gone, so keyboard and screen reader users start here.
  useEffect(() => {
    if (settled) heading.current?.focus();
  }, [settled, live]);

  useEffect(() => {
    if (!live) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [live]);

  if (status === 'creating') {
    return (
      <div className="text-lg text-muted-foreground">
        <p role="status">Creating your link…</p>
        <WakingNotice />
      </div>
    );
  }

  if (!live) {
    return (
      <div role="alert">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-4xl font-extrabold tracking-tight outline-none"
        >
          {status === 'error' ? 'Couldn’t create a link' : 'Sharing has stopped'}
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          {status === 'error' ? (
            <CreateFailed errorCode={errorCode} />
          ) : (
            <EndedMessage errorCode={errorCode} />
          )}
        </p>
        <Button className="mt-6 h-12 px-6 text-base font-semibold" onClick={onStop}>
          Back to your files
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-4xl leading-none font-extrabold tracking-tight outline-none sm:text-5xl"
      >
        Ready to send
      </h1>
      <p className="mt-4 mb-6 text-lg text-muted-foreground">
        Keep this tab open until everyone has their files.
      </p>
      <ShareLink link={link} />
      {status === 'reconnecting' && (
        <p role="status" className="mt-4 font-semibold">
          Reconnecting to Droply. New people can’t join until this is back.
        </p>
      )}
      <div className="mt-8 mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-bold">People</h2>
        <span className="text-sm text-muted-foreground">
          {present} of {LIMITS.maxReceivers} places used
        </span>
      </div>
      <ReceiverList receivers={receivers} onRetry={controller.retry} onCancel={controller.cancel} />
      {present > 1 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Everyone shares your upload speed, so it is slower with more people.
        </p>
      )}
      {aiAvailable && <AiPanel controller={controller} files={files} warnings={warnings} />}
      <Button variant="outline" className="mt-10" onClick={onStop}>
        Stop sharing
      </Button>
    </div>
  );
}
