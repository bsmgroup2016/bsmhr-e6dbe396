import { useState } from "react";
import { Download, FolderOpen, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { monthlyClaimFiles, type MonthlyClaimFile } from "@/lib/monthly-claim-files";
import { downloadR2File } from "@/lib/r2";
import { toast } from "sonner";

export function MonthlyClaimFilesDialog({ month }: { month: string }) {
  const [files, setFiles] = useState<MonthlyClaimFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  async function load() {
    setLoading(true); setError(""); setFiles([]);
    try { setFiles(await monthlyClaimFiles(month)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load files"); }
    finally { setLoading(false); }
  }
  async function download(file: MonthlyClaimFile) {
    setDownloading(file.key);
    try { await downloadR2File(file.key, file.original_name); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Could not download file"); }
    finally { setDownloading(null); }
  }
  const groups = [
    ["time-cards", "Time cards"], ["claim-sheets", "Claim sheets"],
    ["summaries", "Claim summaries"], ["salary-sheets", "Salary sheets"],
  ];
  return <Dialog onOpenChange={open => { if (open) void load(); }}>
    <DialogTrigger asChild><Button variant="outline"><FolderOpen className="h-4 w-4" />Month files</Button></DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>Month files · {month}</DialogTitle></DialogHeader>
      {loading && <div role="status" className="flex items-center gap-2 py-6 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading files…</div>}
      {error && <div className="space-y-3"><p role="alert" className="text-sm text-destructive">{error}</p><Button variant="outline" onClick={() => void load()}>Try again</Button></div>}
      {!loading && !error && groups.map(([kind, label]) => {
        const matching = files.filter(file => kind === "time-cards" ? file.folder === `time-cards/${month}` : file.folder === `claims/${month}/${kind}`);
        return <section key={kind} className="border-t pt-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><FolderOpen className="h-4 w-4 text-muted-foreground" />{label}<span className="font-normal text-muted-foreground">{matching.length}</span></h3>
          {!matching.length && <p className="text-sm text-muted-foreground">No saved files</p>}
          {matching.map(file => <div key={file.key} className="flex items-center gap-3 border-b py-3 last:border-b-0">
            <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{file.original_name}</p><p className="text-xs text-muted-foreground">{new Date(file.created_at).toLocaleString("en-SG", { timeZone: "Asia/Singapore" })} · {(file.size / 1024).toFixed(0)} KB</p></div>
            <Button variant="ghost" size="icon" aria-label={`Download ${file.original_name}`} disabled={downloading !== null} onClick={() => void download(file)}>{downloading === file.key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</Button>
          </div>)}
        </section>;
      })}
    </DialogContent>
  </Dialog>;
}