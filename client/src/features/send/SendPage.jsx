import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScanWarning } from '@/features/ai/ScanWarning';
import { useLocalScan } from '@/features/ai/use-local-scan';
import { About } from '@/features/send/About';
import { Crossing } from '@/features/send/Crossing';
import { FileList } from '@/features/send/FileList';
import { canPickFolders, PickFiles } from '@/features/send/PickFiles';
import { createShareController } from '@/features/send/share-controller';
import { SharePanel } from '@/features/send/SharePanel';
import { useFileDrop } from '@/features/send/use-file-drop';
import { useFileList } from '@/features/send/use-file-list';

const BIG_BUTTON = 'h-12 px-7 text-base font-semibold';

function Intro({ files, focusHeading, onShare }) {
  const heading = useRef(null);
  const hasFiles = files.items.length > 0;

  useEffect(() => {
    if (focusHeading) heading.current.focus();
  }, [focusHeading]);

  return (
    <div>
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-5xl leading-[0.95] font-extrabold tracking-tight outline-none sm:text-7xl"
      >
        Send files straight across.
      </h1>
      <p className="mt-6 max-w-[46ch] text-lg text-muted-foreground">
        Pick your files, share the link, and they move directly from your browser to the other
        person’s.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        {hasFiles && (
          <Button size="lg" className={BIG_BUTTON} onClick={onShare}>
            Create link
          </Button>
        )}
        <PickFiles
          size="lg"
          variant={hasFiles ? 'outline' : 'default'}
          className={BIG_BUTTON}
          onAdd={files.add}
        >
          {hasFiles ? 'Add files' : 'Choose files'}
        </PickFiles>
        {canPickFolders && (
          <PickFiles folder size="lg" variant="outline" className={BIG_BUTTON} onAdd={files.add}>
            {hasFiles ? 'Add folder' : 'Choose folder'}
          </PickFiles>
        )}
      </div>
      {!hasFiles && (
        <p className="mt-3 text-muted-foreground">You can also drop them anywhere on this page.</p>
      )}
      <p role="status" className="mt-3 font-medium empty:hidden">
        {files.notice}
      </p>
    </div>
  );
}

export function SendPage() {
  const files = useFileList();
  const [controller, setController] = useState(null);
  const [hasShared, setHasShared] = useState(false);
  const dragging = useFileDrop(!controller, files.add);
  const hasFiles = files.items.length > 0;
  const warnings = useLocalScan(files.items);

  // Leaving this page ends the share.
  useEffect(() => () => controller?.stop(), [controller]);

  function share() {
    const next = createShareController(files.items);
    setController(next);
    setHasShared(true);
    next.start();
  }

  return (
    <>
      <title>Droply: send files browser to browser</title>
      <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        {controller ? (
          <SharePanel
            controller={controller}
            files={files.items}
            warnings={warnings}
            onStop={() => setController(null)}
          />
        ) : (
          <Intro files={files} focusHeading={hasShared} onShare={share} />
        )}
        {hasFiles ? (
          <div className="min-w-0">
            <FileList items={files.items} onRemove={controller ? undefined : files.remove} />
            <ScanWarning warnings={warnings} />
          </div>
        ) : (
          <Crossing />
        )}
      </div>
      {!controller && <About />}
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-20 grid place-items-center rounded-3xl border-4 border-dashed border-primary bg-background/90">
          <p className="font-display text-4xl font-extrabold sm:text-6xl">Drop to add</p>
        </div>
      )}
    </>
  );
}
