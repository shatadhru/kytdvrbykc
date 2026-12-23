"use client"

import React, { useMemo, useState } from "react"
import { Download, ExternalLink, FileText, RotateCcw, ZoomIn, ZoomOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { getDownloadUrl } from "@/payload/utils/download"

export interface PreviewableMaterial {
  title: string
  url: string
  fileName?: string | null
}

function classifyMaterial(url: string): {
  kind: "image" | "pdf" | "drive" | "office" | "link"
  embedUrl: string
} {
  const clean = (url || "").trim()
  if (!clean) return { kind: "link", embedUrl: "" }

  // Google Drive / Docs / Slides
  const driveFileMatch = clean.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i)
  if (driveFileMatch) {
    return {
      kind: "drive",
      embedUrl: `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`,
    }
  }
  const driveIdMatch = clean.match(/drive\.google\.com\/open\?id=([^&#]+)/i)
  if (driveIdMatch) {
    return {
      kind: "drive",
      embedUrl: `https://drive.google.com/file/d/${driveIdMatch[1]}/preview`,
    }
  }
  if (/docs\.google\.com\/(document|presentation|spreadsheets)\/d\//i.test(clean)) {
    const embedUrl = clean.replace(/\/(edit|view)(\?.*)?$/i, "/preview")
    return { kind: "drive", embedUrl }
  }

  // Image
  if (/\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(clean)) {
    return { kind: "image", embedUrl: clean }
  }

  // PDF
  if (/\.pdf(\?.*)?$/i.test(clean)) {
    return { kind: "pdf", embedUrl: clean }
  }

  // Office (PPTX / DOCX / PPT)
  if (/\.(pptx?|docx?)(\?.*)?$/i.test(clean)) {
    return {
      kind: "office",
      embedUrl: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(clean)}`,
    }
  }

  return { kind: "link", embedUrl: clean }
}

export function ClassMaterialPreviewDialog({
  material,
  onClose,
}: {
  material: PreviewableMaterial | null
  onClose: () => void
}) {
  const [zoom, setZoom] = useState(1)

  const parsed = useMemo(
    () => (material ? classifyMaterial(material.url) : null),
    [material],
  )

  const isExternalDrive = Boolean(
    material && /drive\.google\.com|docs\.google\.com/i.test(material.url),
  )
  const downloadHref = material
    ? isExternalDrive
      ? material.url
      : getDownloadUrl(material.url, material.fileName || material.title || "Class-Material")
    : "#"

  return (
    <Dialog
      open={Boolean(material)}
      onOpenChange={(open) => {
        if (!open) {
          setZoom(1)
          onClose()
        }
      }}
    >
      <DialogContent className="max-w-4xl w-[96vw] h-[86vh] sm:h-[88vh] p-0 flex flex-col overflow-hidden gap-0">
        <DialogHeader className="px-4 py-3 border-b border-border flex flex-row items-center justify-between gap-2 space-y-0 shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <FileText className="size-4 text-primary shrink-0" aria-hidden="true" />
            <DialogTitle className="text-sm font-bold truncate">
              {material?.title || "ক্লাস ম্যাটেরিয়াল প্রিভিউ"}
            </DialogTitle>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pr-6">
            {parsed?.kind === "image" && (
              <div className="hidden sm:flex items-center gap-1 mr-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  aria-label="জুম আউট"
                >
                  <ZoomOut className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  onClick={() => setZoom(1)}
                  aria-label="রিসেট জুম"
                >
                  <RotateCcw className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                  aria-label="জুম ইন"
                >
                  <ZoomIn className="size-4" />
                </Button>
              </div>
            )}

            {material && (
              <>
                <Button asChild size="sm" variant="outline" className="h-8 text-xs gap-1.5">
                  <a href={material.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">নতুন ট্যাবে</span>
                  </a>
                </Button>
                <Button asChild size="sm" className="h-8 text-xs gap-1.5">
                  <a
                    href={downloadHref}
                    target={isExternalDrive ? "_blank" : undefined}
                    rel={isExternalDrive ? "noopener noreferrer" : undefined}
                    download={isExternalDrive ? undefined : material.fileName || "material"}
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>ডাউনলোড</span>
                  </a>
                </Button>
              </>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 bg-muted/30 overflow-auto relative flex items-center justify-center">
          {!material || !parsed ? null : parsed.kind === "image" ? (
            <div className="p-4 flex items-center justify-center min-h-full">
              <img
                src={parsed.embedUrl}
                alt={material.title}
                style={{ transform: `scale(${zoom})` }}
                className="max-w-full max-h-[72vh] object-contain rounded-lg transition-transform duration-150"
              />
            </div>
          ) : parsed.kind === "pdf" || parsed.kind === "drive" || parsed.kind === "office" ? (
            <iframe
              src={parsed.embedUrl}
              title={material.title}
              className="w-full h-full border-0 bg-white"
              allow="autoplay"
            />
          ) : (
            <div className="p-8 text-center space-y-3 max-w-sm">
              <FileText className="size-10 mx-auto text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">
                এই ফাইলটি সরাসরি ব্রাউজারে প্রিভিউ করা যাচ্ছে না। নিচের বাটন থেকে ওপেন বা ডাউনলোড করুন।
              </p>
              <Button asChild className="gap-1.5">
                <a href={material.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  <span>ফাইল ওপেন করুন</span>
                </a>
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
