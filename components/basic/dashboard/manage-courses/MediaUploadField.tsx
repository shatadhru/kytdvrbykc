"use client"

import React, { useId, useRef, useState } from "react"
import { toast } from "sonner"
import {
  DocumentTextBoldDuotone,
  EyeBoldDuotone,
  GalleryBoldDuotone,
  TrashBinTrashBoldDuotone,
  UploadMinimalisticBoldDuotone,
} from "solar-icon-set"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import {
  ClassMaterialPreviewDialog,
  type PreviewableMaterial,
} from "@/components/basic/video-player/ClassMaterialPreviewDialog"

interface MediaUploadFieldProps {
  label: string
  accept: string
  mode: "image" | "document"
  storageTarget?: "cloudinary" | "supabase"
  folderHint?: string
  mediaId?: string | null
  url: string
  altHint?: string
  placeholder?: string
  onUploaded: (result: { id: string; url: string; filename?: string }) => void
  onUrlChange: (url: string) => void
  onClear?: () => void
  className?: string
}

export function MediaUploadField({
  label,
  accept,
  mode,
  storageTarget = "cloudinary",
  folderHint = "lessons",
  mediaId,
  url,
  altHint,
  placeholder = "https://...",
  onUploaded,
  onUrlChange,
  onClear,
  className,
}: MediaUploadFieldProps) {
  const inputId = useId()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null)
  const [previewItem, setPreviewItem] = useState<PreviewableMaterial | null>(null)

  const isSupabaseUrl = /\/storage\/v1\/object\/public\/class-materials\//i.test(url || "")
  const isDriveUrl = /drive\.google\.com|docs\.google\.com/i.test(url || "")

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    setIsUploading(true)
    try {
      const formData = new FormData()
      formData.append("file", file)
      if (storageTarget === "supabase") {
        formData.append("folder", folderHint)
        const res = await fetch("/api/admin/courses/upload-material", {
          method: "POST",
          body: formData,
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.success || !data.material?.url) {
          throw new Error(data.error || "ফাইল আপলোড করা যায়নি।")
        }
        setUploadedFilename(data.material.fileName || file.name)
        onUploaded({
          id: "",
          url: String(data.material.url),
          filename: data.material.fileName || file.name,
        })
        toast.success("ফাইল Supabase Storage-এ আপলোড হয়েছে।")
      } else {
        if (altHint) formData.append("alt", altHint)

        const res = await fetch("/api/v1/manage/media", {
          method: "POST",
          body: formData,
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.success || !data.media) {
          throw new Error(data.error || "ফাইল আপলোড করা যায়নি।")
        }

        setUploadedFilename(data.media.filename || file.name)
        onUploaded({
          id: String(data.media.id),
          url: String(data.media.url || ""),
          filename: data.media.filename || file.name,
        })
        toast.success("ফাইল Cloudinary-তে আপলোড হয়েছে।")
      }
    } catch (err: any) {
      toast.error(err?.message || "ফাইল আপলোড ব্যর্থ হয়েছে।")
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={inputId} className="text-xs font-semibold">
          {label}
        </Label>
        <div className="flex items-center gap-2">
          {isSupabaseUrl ? (
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Supabase Storage যুক্ত
            </span>
          ) : isDriveUrl ? (
            <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
              Google Drive লিংক
            </span>
          ) : mediaId ? (
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Cloudinary যুক্ত
            </span>
          ) : null}
          {url && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setPreviewItem({
                  title: uploadedFilename || altHint || label,
                  url,
                  fileName: uploadedFilename,
                })
              }
              className="h-7 px-2 text-[11px] gap-1 text-primary"
            >
              <EyeBoldDuotone size={13} />
              <span>প্রিভিউ</span>
            </Button>
          )}
        </div>
      </div>

      <ClassMaterialPreviewDialog
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={accept}
          onChange={handleFileChange}
          className="sr-only"
          aria-label={`${label} ফাইল নির্বাচন`}
        />

        <Button
          type="button"
          variant="outline"
          disabled={isUploading}
          onClick={() => fileRef.current?.click()}
          className="min-h-11 sm:min-h-9 shrink-0 gap-1.5 text-xs font-semibold border-emerald-500/35 hover:bg-emerald-500/10"
        >
          <UploadMinimalisticBoldDuotone size={16} color="#10b981" />
          <span>{isUploading ? "আপলোড হচ্ছে..." : "ফাইল আপলোড"}</span>
        </Button>

        <Input
          id={inputId}
          type="url"
          value={url}
          onChange={(e) => onUrlChange(e.target.value)}
          placeholder={placeholder}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className="min-h-11 sm:min-h-9 text-base sm:text-sm flex-1"
        />

        {(url || mediaId) && onClear && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              setUploadedFilename(null)
              onClear()
            }}
            title="মুছে ফেলুন"
            aria-label="Clear file"
            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 shrink-0 text-destructive hover:bg-destructive/10"
          >
            <TrashBinTrashBoldDuotone size={16} />
          </Button>
        )}
      </div>

      {/* Preview */}
      {mode === "image" && url && (
        <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/20 p-2">
          <div className="size-14 shrink-0 overflow-hidden rounded-lg border border-border bg-muted flex items-center justify-center">
            <img src={url} alt={altHint || label} className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-foreground truncate">
              {uploadedFilename || "ছবি সংযুক্ত রয়েছে"}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">{url}</p>
          </div>
          <Button asChild type="button" variant="ghost" size="sm" className="h-9 px-2.5 text-xs gap-1">
            <a href={url} target="_blank" rel="noopener noreferrer">
              <EyeBoldDuotone size={14} />
              <span>দেখুন</span>
            </a>
          </Button>
        </div>
      )}

      {mode === "document" && (url || uploadedFilename) && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            {mode === "document" ? (
              <DocumentTextBoldDuotone size={16} color="#0ea5e9" className="shrink-0" />
            ) : (
              <GalleryBoldDuotone size={16} color="#10b981" className="shrink-0" />
            )}
            <span className="text-xs text-foreground truncate">
              {uploadedFilename || url}
            </span>
          </div>
          {url && (
            <Button asChild type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs gap-1 shrink-0">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <EyeBoldDuotone size={14} />
                <span>খুলুন</span>
              </a>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
