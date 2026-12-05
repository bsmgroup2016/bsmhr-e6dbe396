import { useState } from "react";
import { Maximize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function CardPreview({ url, name, isPdf }: { url: string; name: string; isPdf: boolean }) {
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const tools = <div className="flex flex-wrap items-center gap-1">
    <Button size="icon" variant="outline" title="Zoom out" aria-label="Zoom out" disabled={zoom <= 100} onClick={() => setZoom(v => Math.max(100, v - 25))}><ZoomOut className="size-4" /></Button>
    <output className="w-12 text-center text-xs" aria-label="Card zoom">{zoom}%</output>
    <Button size="icon" variant="outline" title="Zoom in" aria-label="Zoom in" disabled={zoom >= 300} onClick={() => setZoom(v => Math.min(300, v + 25))}><ZoomIn className="size-4" /></Button>
    <Button size="icon" variant="outline" title="Fit to width" aria-label="Fit to width" onClick={() => setZoom(100)}><RotateCcw className="size-4" /></Button>
    {!expanded && <Button size="icon" variant="outline" title="Expand card" aria-label="Expand card" onClick={() => setExpanded(true)}><Maximize2 className="size-4" /></Button>}
  </div>;
  const image = isPdf ? <iframe src={url} title={`Original card for ${name}`} className="h-full min-h-[480px] w-full" /> : failed ? <p role="alert" className="p-4 text-sm text-destructive">Could not display this card. Return to Upload and resume the saved scan.</p> : <div className="grid" style={{ gridTemplateColumns: `${zoom}%` }}><img src={url} alt={`Scanned card for ${name}`} onError={() => setFailed(true)} className="block h-auto w-full max-w-none" /></div>;
  return <figure className="min-w-0 self-start overflow-hidden rounded-lg border bg-card lg:sticky lg:top-4">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b p-2"><span className="text-sm font-medium">Original card</span>{tools}</div>
    <div className="h-[480px] overflow-auto bg-muted/30 lg:h-[600px]" aria-label="Original card preview">{image}</div>
    <Dialog open={expanded} onOpenChange={setExpanded}><DialogContent className="flex h-[calc(100dvh-2rem)] max-w-5xl flex-col overflow-hidden" aria-describedby={undefined}><DialogTitle>Original card · {name}</DialogTitle>{tools}<div className="min-h-0 flex-1 overflow-auto bg-muted/30">{image}</div></DialogContent></Dialog>
  </figure>;
}