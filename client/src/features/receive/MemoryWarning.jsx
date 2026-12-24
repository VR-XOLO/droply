import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatBytes } from '@/lib/format';

/** Asks before a large download that this browser has to hold in memory. */
export function MemoryWarning({ files, onConfirm, onClose }) {
  const [opener] = useState(() => document.activeElement);
  const total = files.reduce((sum, { size }) => sum + size, 0);
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent
        className="border-2 border-foreground bg-card"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-2xl font-bold">
            This is a big download for this browser
          </AlertDialogTitle>
          <AlertDialogDescription className="text-base">
            It has to hold all {formatBytes(total)} in memory before saving, which can fail on a
            phone or a busy computer. Chrome or Edge on a computer saves straight to disk instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Download anyway</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
