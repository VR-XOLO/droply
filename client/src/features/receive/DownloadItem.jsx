import { Download, RotateCw, ShieldCheck, X } from 'lucide-react';
import { memo } from 'react';
import { Button } from '@/components/ui/button';
import { DOWNLOAD_REASONS } from '@/features/transfer/receiver';
import { TransferStatus } from '@/features/transfer/TransferStatus';
import { formatBytes } from '@/lib/format';

const REASON_TEXT = {
  [DOWNLOAD_REASONS.integrity]: 'It didn’t match the original, so it was thrown away.',
  [DOWNLOAD_REASONS.save]: 'It couldn’t be saved. Check that you have enough free space.',
  [DOWNLOAD_REASONS.unreadable]: 'The sender’s browser couldn’t read this file.',
  [DOWNLOAD_REASONS.sender]: 'The sender cancelled this download.',
  [DOWNLOAD_REASONS.connection]: 'The connection was lost before it finished.',
};

const STATUS_TEXT = {
  waiting: 'waiting to start',
  saving: 'finishing',
  failed: 'didn’t finish',
  cancelled: 'cancelled',
};

const ACTIONS = {
  done: { text: 'Again', Icon: Download },
  failed: { text: 'Try again', Icon: RotateCw },
  cancelled: { text: 'Try again', Icon: RotateCw },
};

export const DownloadItem = memo(function DownloadItem({
  file,
  download,
  connected,
  onDownload,
  onCancel,
}) {
  const status = download?.status;
  const active = status === 'waiting' || status === 'receiving' || status === 'saving';
  const { text, Icon } = ACTIONS[status] ?? { text: 'Download', Icon: Download };
  const reason = REASON_TEXT[download?.reason];

  return (
    <li className="px-4 py-3">
      <div className="flex min-h-10 items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate" title={file.path}>
            <span className="text-muted-foreground">{file.folder}</span>
            <span className="font-medium">{file.name}</span>
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatBytes(file.size)}
            {STATUS_TEXT[status] && `, ${STATUS_TEXT[status]}`}
            {status === 'done' && (
              <span className="ml-3 inline-flex items-center gap-1 align-bottom font-semibold text-foreground">
                <ShieldCheck aria-hidden="true" className="size-4" /> Verified
              </span>
            )}
          </p>
        </div>
        {active ? (
          <Button
            variant="outline"
            onClick={() => onCancel(file.id)}
            aria-label={`Cancel ${file.path}`}
          >
            <X /> Cancel
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={!connected}
            onClick={() => onDownload([file])}
            aria-label={`Download ${file.path}${status ? ' again' : ''}`}
          >
            <Icon /> {text}
          </Button>
        )}
      </div>
      {reason && <p className="mt-1 text-sm">{reason}</p>}
      {status === 'receiving' && (
        <div className="mt-2">
          <TransferStatus transfer={download} label={`Downloading ${file.path}`} />
        </div>
      )}
    </li>
  );
});
