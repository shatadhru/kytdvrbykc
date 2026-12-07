'use client'

import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'

/**
 * Preloads a remote/local image into a data: URL if CORS allows,
 * returning null cleanly if blocked so html-to-image never throws a tainted-canvas error.
 */
export async function resolveCorsSafeDataUrl(src?: string | null): Promise<string | null> {
  if (!src || !src.trim()) return null
  const clean = src.trim()
  if (clean.startsWith('data:')) return clean

  try {
    const res = await fetch(clean, { mode: 'cors', credentials: 'omit' })
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function sanitizeDownloadFilename(raw: string, ext: string): string {
  const cleaned = raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 80)
  return `${cleaned || 'utm-class-routine'}.${ext}`
}

async function captureNodeToPng(
  node: HTMLElement,
  opts: { pixelRatio: number; width?: number; height?: number }
): Promise<string> {
  // Ensure fonts are ready before rasterizing
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {})
  }

  const baseOptions = {
    pixelRatio: opts.pixelRatio,
    width: opts.width,
    height: opts.height,
    cacheBust: false,
    backgroundColor: '#ffffff',
    style: {
      opacity: '1',
      visibility: 'visible',
    },
  }

  try {
    return await toPng(node, baseOptions)
  } catch (err) {
    // Fallback if a cross-origin stylesheet blocks font/cssRule inspection
    console.warn('Primary toPng capture failed, retrying with skipFonts:', err)
    return await toPng(node, { ...baseOptions, skipFonts: true })
  }
}

/**
 * Captures a fixed-width A4 DOM node to crisp multi-page PDF and triggers direct browser download.
 */
export async function downloadElementAsPdf(node: HTMLElement, fileBaseName: string): Promise<void> {
  const dataUrl = await captureNodeToPng(node, { pixelRatio: 2 })

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = (err) => reject(err)
    image.src = dataUrl
  })

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()

  const imgWidthMm = pageWidth
  const imgHeightMm = (img.height * imgWidthMm) / img.width

  let heightLeft = imgHeightMm
  let position = 0

  pdf.addImage(dataUrl, 'PNG', 0, position, imgWidthMm, imgHeightMm, undefined, 'FAST')
  heightLeft -= pageHeight

  while (heightLeft > 2) {
    position = heightLeft - imgHeightMm
    pdf.addPage()
    pdf.addImage(dataUrl, 'PNG', 0, position, imgWidthMm, imgHeightMm, undefined, 'FAST')
    heightLeft -= pageHeight
  }

  pdf.save(sanitizeDownloadFilename(fileBaseName, 'pdf'))
}

/**
 * Captures an exact 1:1 square DOM node (500x500 -> exact 500x500px PNG) and triggers download.
 */
export async function downloadElementAsPng(node: HTMLElement, fileBaseName: string): Promise<void> {
  const dataUrl = await captureNodeToPng(node, {
    pixelRatio: 1,
    width: 500,
    height: 500,
  })

  const link = document.createElement('a')
  link.href = dataUrl
  link.download = sanitizeDownloadFilename(fileBaseName, 'png')
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
