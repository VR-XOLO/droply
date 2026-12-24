import { Button } from '@/components/ui/button';
import { ConnectionHelp } from '@/features/transfer/ConnectionHelp';
import { TransferStatus } from '@/features/transfer/TransferStatus';
import { countFiles, formatBytes } from '@/lib/format';

const CONNECTION_TEXT = {
  connecting: 'Connecting…',
  connected: 'Connected',
  failed: 'Couldn’t connect',
  left: 'Left',
};

function describeResult({ fileCount, doneCount, failedCount, doneBytes }) {
  if (failedCount > 0) return `Received ${doneCount} of ${countFiles(fileCount)}`;
  if (doneCount === 0) return 'Download cancelled';
  return `Received ${countFiles(doneCount)}, ${formatBytes(doneBytes)}`;
}

function Transfer({ number, transfer, onCancel }) {
  const { active, fileCount, doneCount, currentPath } = transfer;
  if (!active) return <p className="mt-1">{describeResult(transfer)}</p>;
  const position = Math.min(doneCount + transfer.failedCount + 1, fileCount);
  return (
    <div className="mt-2">
      <div className="mb-2 flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate" title={currentPath}>
          {fileCount > 1 && `${position} of ${fileCount}: `}
          {currentPath}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={onCancel}
          aria-label={`Cancel sending to person ${number}`}
        >
          Cancel
        </Button>
      </div>
      <TransferStatus transfer={transfer} label={`Sending to person ${number}`} />
    </div>
  );
}

function Receiver({ receiver, onRetry, onCancel }) {
  const { number, status, transfer } = receiver;
  return (
    <li className="py-4">
      <div className="flex justify-between gap-4">
        <h3 className="font-semibold">Person {number}</h3>
        <span className="text-muted-foreground">{CONNECTION_TEXT[status]}</span>
      </div>
      {status === 'failed' && (
        <div className="mt-2">
          <ConnectionHelp onRetry={onRetry} />
        </div>
      )}
      {transfer && <Transfer number={number} transfer={transfer} onCancel={onCancel} />}
    </li>
  );
}

export function ReceiverList({ receivers, onRetry, onCancel }) {
  if (receivers.length === 0) {
    return <p className="text-muted-foreground">Nobody has opened the link yet.</p>;
  }
  return (
    <ul className="divide-y border-y">
      {receivers.map((receiver) => (
        <Receiver
          key={receiver.id}
          receiver={receiver}
          onRetry={() => onRetry(receiver.id)}
          onCancel={() => onCancel(receiver.id)}
        />
      ))}
    </ul>
  );
}
