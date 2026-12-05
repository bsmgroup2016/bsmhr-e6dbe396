import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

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
      <Button variant="outline" disabled={progress !== null} onClick={onRetry}>
        {progress ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
        {progress ? `Recovering pages ${progress.done} / ${progress.total}` : "Retry unread pages"}
      </Button>
    </div>
  );
}