import { shareIdSchema } from '@droply/shared';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { MessagePage } from '@/app/MessagePage';
import { Button } from '@/components/ui/button';
import { WakingNotice } from '@/components/WakingNotice';
import { WindowCard } from '@/components/WindowCard';
import { DescriptionCard } from '@/features/ai/DescriptionCard';
import { isEmptyDescription } from '@/features/ai/description';
import { DownloadAll } from '@/features/receive/DownloadAll';
import { DownloadItem } from '@/features/receive/DownloadItem';
import { MemoryWarning } from '@/features/receive/MemoryWarning';
import { describeProblem } from '@/features/receive/messages';
import { createReceiveController } from '@/features/receive/receive-controller';
import { mustUseMemory } from '@/features/receive/saving';
import { ConnectionHelp } from '@/features/transfer/ConnectionHelp';
import { isLinkKey } from '@/features/transfer/crypto';
import { CLIENT_ERRORS } from '@/lib/api';
import { countFiles, formatBytes } from '@/lib/format';
import { useStore } from '@/lib/store';

const HEADING = 'text-4xl leading-none font-extrabold tracking-tight sm:text-5xl';

function Problem({ code, onRetry }) {
  if (code === CLIENT_ERRORS.connectionFailed) return <ConnectionHelp onRetry={onRetry} />;
  const { title, text, canRetry } = describeProblem(code);
  return (
    <div role="alert">
      <h1 className={HEADING}>{title}</h1>
      <p className="mt-4 max-w-[50ch] text-lg text-muted-foreground">{text}</p>
      {canRetry && (
        <Button className="mt-6 h-12 px-6 text-base font-semibold" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

function Receive({ shareId, linkKey }) {
  const [controller] = useState(() => createReceiveController({ shareId, linkKey }));
  const { status, errorCode, share, description, files, downloads, batch, zipStatus } = useStore(
    controller.store,
  );
  const [largeFiles, setLargeFiles] = useState(null); // waiting for a yes to the memory warning
  const connected = status === 'connected';
  const busy = Boolean(batch?.active) || zipStatus === 'building';

  const start = useCallback(
    (wanted) => controller.download(wanted.map(({ id }) => id)),
    [controller],
  );
  const download = useCallback(
    (wanted) => (mustUseMemory(wanted) ? setLargeFiles(wanted) : start(wanted)),
    [start],
  );

  useEffect(() => {
    controller.start();
    return controller.stop;
  }, [controller]);

  useEffect(() => {
    if (!busy) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const total = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <title>Receive files | Droply</title>
      {status === 'stopped' && <Problem code={errorCode} onRetry={controller.start} />}
      {connected && <h1 className={HEADING}>Your files are ready</h1>}
      {(status === 'connecting' || status === 'waiting') && (
        <div role="status">
          <h1 className={HEADING}>
            {status === 'waiting' ? 'Waiting for the sender' : 'Connecting to the sender'}
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            {share
              ? `They’re sharing ${countFiles(share.fileCount)}, ${formatBytes(share.totalBytes)} in total.`
              : 'This usually takes a few seconds.'}
          </p>
          <WakingNotice />
        </div>
      )}
      <span role="status" className="sr-only">
        {connected ? 'Connected. Your files are ready.' : ''}
      </span>
      {description && !isEmptyDescription(description) && <DescriptionCard {...description} />}
      {files.length > 1 && (
        <DownloadAll
          files={files}
          batch={batch}
          zipStatus={zipStatus}
          connected={connected}
          onDownload={download}
          onCancelAll={controller.cancelAll}
        />
      )}
      {files.length > 0 && (
        <WindowCard title={countFiles(files.length)} aside={formatBytes(total)} className="mt-8">
          <ul className="max-h-[70vh] divide-y overflow-y-auto">
            {files.map((file) => (
              <DownloadItem
                key={file.id}
                file={file}
                download={downloads[file.id]}
                connected={connected}
                onDownload={download}
                onCancel={controller.cancel}
              />
            ))}
          </ul>
        </WindowCard>
      )}
      {connected && (
        <p className="mt-4 text-muted-foreground">
          Keep this tab open while files download. They come straight from the sender’s browser, and
          each one is checked against the original when it arrives.
        </p>
      )}
      {largeFiles && (
        <MemoryWarning
          files={largeFiles}
          onConfirm={() => start(largeFiles)}
          onClose={() => setLargeFiles(null)}
        />
      )}
    </div>
  );
}

export function ReceivePage() {
  const { shareId } = useParams();
  const linkKey = useLocation().hash.slice(1);

  if (!shareIdSchema.safeParse(shareId).success || !isLinkKey(linkKey)) {
    const { title, text } = describeProblem(CLIENT_ERRORS.badKey);
    return (
      <MessagePage title={title} action="Go to the start page">
        {text}
      </MessagePage>
    );
  }
  // A different link is a different share, so start again from nothing.
  return <Receive key={shareId + linkKey} shareId={shareId} linkKey={linkKey} />;
}
