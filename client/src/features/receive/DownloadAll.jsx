import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TransferStatus } from '@/features/transfer/TransferStatus';
import { countFiles, formatBytes } from '@/lib/format';

const ZIP_TEXT = {
  building: 'Putting your files into one ZIP. Keep this tab open.',
  saved: 'Your files are in one ZIP in your downloads.',
  failed: 'Your browser couldn’t build the ZIP. Try downloading the files one at a time.',
};

function describeResult({ fileCount, doneCount, failedCount }) {
  if (doneCount === 0 && failedCount === 0) return 'Download cancelled.';
  if (failedCount > 0) {
    return `${failedCount} of ${countFiles(fileCount)} didn’t arrive. The list below says why.`;
  }
  return `${countFiles(doneCount)} arrived and matched the original${doneCount === 1 ? '' : 's'}.`;
}

/** One button for everything, plus combined progress. */
export function DownloadAll({ files, batch, zipStatus, connected, onDownload, onCancelAll }) {
  const total = files.reduce((sum, { size }) => sum + size, 0);
  const active = batch?.active ?? false;
  return (
    <div className="mt-6">
      {active ? (
        <Button
          variant="outline"
          className="h-12 text-base font-semibold has-[>svg]:px-6"
          onClick={onCancelAll}
        >
          <X /> Cancel all
        </Button>
      ) : (
        <Button
          className="h-12 text-base font-semibold has-[>svg]:px-6"
          disabled={!connected || zipStatus === 'building'}
          onClick={() => onDownload(files)}
        >
          <Download /> Download all ({formatBytes(total)})
        </Button>
      )}
      {active && (
        <div className="mt-4">
          <p className="mb-2 font-semibold tabular-nums">
            {batch.doneCount} of {countFiles(batch.fileCount)} done
          </p>
          <TransferStatus transfer={batch} label="All downloads" />
        </div>
      )}
      <p role="status" className="mt-3 empty:hidden">
        {batch && !active && describeResult(batch)}
        {!active && zipStatus && ` ${ZIP_TEXT[zipStatus]}`}
      </p>
    </div>
  );
}
