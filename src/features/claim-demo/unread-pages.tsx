import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isModuleLoadError } from "@/core/module-load";

export function UnreadPages({ failed, readCount, progress, onRetry }: {
  failed: string[];
  readCount: number;
  progress: { done: number; total: number } | null;
  onRetry: () => void;
}) {
  if (!failed.length) return null;
  return (
    <div role="alert" className="mb-4 space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
      <div className="flex items-start gap-2 font-medium text-destructive">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span>Incomplete scan — {readCount} card(s) read, {failed.length} page(s) unread</span>
      </div>
      <ul className="list-disc space-y-2 break-words pl-5 text-sm text-destructive">
        {failed.map((message, index) => <li key={index}>{message}</li>)}
      </ul>
      {failed.some(isModuleLoadError) && <p className="text-sm text-destructive">The file reader could not load. Refreshing may discard unsaved edits; saved scans remain available through Resume previous scan.</p>}
      <Button variant="outline" disabled={progress !== null} onClick={onRetry}>
        {progress ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
        {progress ? `Recovering pages ${progress.done} / ${progress.total}` : "Retry unread pages"}
      </Button>
    </div>
  );
}