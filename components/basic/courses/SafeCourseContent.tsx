'use client'

import React, { useState } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { ExternalLink, ImageOff, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

/**
 * Renders lightweight Markdown + Clickable Zoomable Images + LaTeX
 * ($...$, $$...$$, \(...\), \[...\], chemistry \ce{...})
 * safely without allowing arbitrary HTML injection.
 */
function isSafeUrl(url: string): boolean {
  if (url.startsWith('/media/') || url.startsWith('/api/media/') || url.startsWith('/')) {
    return !url.startsWith('//') && !url.includes('..')
  }
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function isLikelyImageUrl(url: string): boolean {
  if (/\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(url)) return true
  if (/\/storage\/v1\/object\/(public|sign)\//i.test(url) && !/\.pdf(\?|$)/i.test(url)) return true
  if (/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url)) return true
  return false
}

/**
 * Converts basic mhchem \ce{...} expressions to KaTeX-compatible \mathrm{...}
 * so SSC Chemistry reactions (e.g. \ce{2H2 + O2 -> 2H2O}) render cleanly.
 */
function expandSimpleMhchem(expr: string): string {
  return expr.replace(/\\ce\{([^{}]+)\}/g, (_m, body: string) => {
    const converted = body
      .replace(/<=>/g, ' \\rightleftharpoons ')
      .replace(/->/g, ' \\rightarrow ')
      .replace(/<-/g, ' \\leftarrow ')
      .replace(/([A-Za-z)\]])(\d+)/g, '$1_{$2}')
      .replace(/([A-Za-z)\]])(\d*[+-])(?=\s|$|\+)/g, '$1^{$2}')
    return `\\mathrm{${converted}}`
  })
}

function normalizeLatexExpr(expr: string): string {
  let s = expr.trim()
  // Fix double-escaped LaTeX commands from JSON/CSV imports (e.g. \\frac -> \frac)
  s = s.replace(
    /\\\\(frac|sqrt|times|div|pm|mp|cdot|le|leq|ge|geq|ne|neq|approx|equiv|rightarrow|leftarrow|Rightarrow|Leftarrow|rightleftharpoons|alpha|beta|gamma|delta|Delta|theta|lambda|mu|pi|sigma|omega|Omega|phi|rho|sin|cos|tan|cot|sec|csc|log|ln|lim|sum|int|infty|degree|circ|text|mathrm|mathbf|mathbb|vec|hat|bar|overline|underline|left|right|begin|end|ce)\b/g,
    '\\$1',
  )
  s = expandSimpleMhchem(s)
  // Wrap standalone Bengali runs outside existing \text{...} so KaTeX renders Bangla crisply
  if (/[\u0980-\u09FF]/.test(s)) {
    const parts = s.split(/(\\text\{[^{}]*\})/g)
    s = parts
      .map((part) =>
        part.startsWith('\\text{')
          ? part
          : part.replace(/([\u0980-\u09FF]+(?:\s+[\u0980-\u09FF]+)*)/g, '\\text{$1}'),
      )
      .join('')
  }
  return s
}

export function renderLatexToHtml(expr: string, displayMode: boolean): string {
  try {
    const safeExpr = normalizeLatexExpr(expr)
    if (!safeExpr) return ''
    // Use throwOnError: true inside try/catch so broken LLM LaTeX NEVER shows ugly red KaTeX error text!
    return katex.renderToString(safeExpr, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: false,
    })
  } catch {
    return ''
  }
}

/**
 * Validates all LaTeX expressions in a text string (used by Question Checker).
 */
export function validateLatexInText(raw: string): { valid: boolean; errors: string[] } {
  if (!raw || !raw.trim()) return { valid: true, errors: [] }
  const normalized = normalizeMathAndSpacing(raw)
  const errors: string[] = []

  const check = (expr: string, displayMode: boolean) => {
    try {
      katex.renderToString(normalizeLatexExpr(expr), {
        displayMode,
        throwOnError: true,
        strict: false,
        trust: false,
      })
    } catch (e: any) {
      errors.push(e?.message ? String(e.message).slice(0, 120) : `Invalid LaTeX: ${expr.slice(0, 40)}`)
    }
  }

  const blockRe = /\$\$([\s\S]+?)\$\$/g
  let m: RegExpExecArray | null
  const withoutBlocks = normalized.replace(blockRe, (_full, inner) => {
    check(inner, true)
    return ' '
  })

  const inlineRe = /\$([^$\n]+?)\$/g
  while ((m = inlineRe.exec(withoutBlocks)) !== null) {
    const inner = m[1].trim()
    if (!inner || /^\d[\d,.]*$/.test(inner)) continue
    check(inner, false)
  }

  // Detect unbalanced $ signs
  const stripped = withoutBlocks.replace(inlineRe, '')
  const strayDollars = (stripped.match(/(?<!\\)\$/g) || []).length
  if (strayDollars % 2 === 1) {
    errors.push('অসম্পূর্ণ বা জোড়াবিহীন $ চিহ্ন পাওয়া গেছে')
  }

  return { valid: errors.length === 0, errors }
}

export function normalizeMathAndSpacing(raw: string): string {
  let s = raw
    .replace(/\r\n/g, '\n')
    // Strip ugly standalone horizontal divider lines (---, ----, ***, ___) from AI outputs
    .replace(/^\s*(?:[-–—]{3,}|\*{3,}|_{3,})\s*$/gm, '')
    // Normalize \[...\] and \(...\) into $$...$$ and $...$
    .replace(/\\\[\s*([\s\S]+?)\s*\\\]/g, (_m, inner) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(\s*([\s\S]+?)\s*\\\)/g, (_m, inner) => {
      const t = inner.trim()
      if (!t || t === '-' || t === '–') return t
      return `$${t}$`
    })
    // Collapse empty math delimiters ($$ $$ or $ $)
    .replace(/\$\$\s*\$\$/g, '')
    .replace(/(?<!\$)\$\s+\$(?!\$)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  // Fix stray single unbalanced $ on a line (e.g. "$500" or accidental LLM typo) by escaping it
  s = s
    .split('\n')
    .map((line) => {
      if (line.includes('$$')) return line
      const matches = line.match(/(?<!\\)\$/g)
      if (matches && matches.length % 2 === 1) {
        return line.replace(/(?<!\\)\$/, '\\$')
      }
      return line
    })
    .join('\n')

  return s
}

export function ZoomableImage({
  src,
  alt,
  caption,
  className = '',
  maxHeightClass = 'max-h-72',
}: {
  src: string
  alt: string
  caption?: string
  className?: string
  maxHeightClass?: string
}) {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(1)

  if (!isSafeUrl(src)) return null

  if (failed) {
    return (
      <div className="my-2 inline-flex items-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <ImageOff className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
        <span className="truncate max-w-[260px]">{caption || alt || 'ছবি লোড হয়নি'}</span>
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2 shrink-0"
        >
          লিংক খুলুন
        </a>
      </div>
    )
  }

  return (
    <>
      <figure className={`my-2 inline-block max-w-full ${className}`}>
        <button
          type="button"
          onClick={() => {
            setZoom(1)
            setOpen(true)
          }}
          className="group relative block max-w-full overflow-hidden rounded-xl border border-border/80 bg-background/80 p-1.5 text-left transition hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary cursor-zoom-in"
          aria-label={`বড় করে দেখুন: ${caption || alt}`}
        >
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            className={`${maxHeightClass} w-auto max-w-full rounded-lg object-contain bg-white/95 dark:bg-zinc-900/60`}
          />
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white opacity-85 transition group-hover:opacity-100">
            <ZoomIn className="size-3" aria-hidden="true" />
            বড় করে দেখুন
          </span>
        </button>
        {caption && (
          <figcaption className="mt-1 text-[11px] text-muted-foreground text-center">
            {caption}
          </figcaption>
        )}
      </figure>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl w-[95vw] max-h-[92vh] flex flex-col gap-3 p-4 sm:p-5">
          <DialogHeader className="flex-row items-center justify-between gap-2 space-y-0 pr-8">
            <DialogTitle className="text-sm font-bold truncate">
              {caption || alt || 'চিত্র প্রিভিউ'}
            </DialogTitle>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="size-8"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
              >
                <ZoomOut className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2 text-xs tabular-nums"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
              >
                <RotateCcw className="size-3 mr-1" />
                {Math.round(zoom * 100)}%
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="size-8"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
              >
                <ZoomIn className="size-3.5" />
              </Button>
              <Button asChild size="icon" variant="outline" className="size-8">
                <a href={src} target="_blank" rel="noopener noreferrer" aria-label="নতুন ট্যাবে খুলুন">
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-auto rounded-xl border border-border bg-muted/30 p-3 flex items-center justify-center min-h-[260px]">
            <img
              src={src}
              alt={alt}
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              className="max-h-[72vh] max-w-full rounded-lg object-contain transition-transform bg-white"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(!\[[^\]]*\]\((?:https?:\/\/|\/)[^)\s]+\)|\$\$[^$\n]+\$\$|\$[^$\n]+?\$|\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\)|\*\*[^*\n]+\*\*|`[^`\n]+`|(?:https?:\/\/|\/media\/|\/api\/media\/file\/)[^\s<)]+)/g
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    const k = `${keyPrefix}-${match.index}`

    if (token.startsWith('![') && token.includes('](')) {
      const splitIdx = token.indexOf('](')
      const alt = token.slice(2, splitIdx).trim() || 'চিত্র'
      const src = token.slice(splitIdx + 2, -1).trim()
      if (isSafeUrl(src)) {
        parts.push(<ZoomableImage key={k} src={src} alt={alt} caption={alt !== 'চিত্র' ? alt : undefined} />)
      }
    } else if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
      const html = renderLatexToHtml(token.slice(2, -2), true)
      parts.push(
        html ? (
          <div
            key={k}
            className="my-1.5 overflow-x-auto rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-foreground max-w-full"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code key={k}>{token}</code>
        ),
      )
    } else if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      const inner = token.slice(1, -1).trim()
      // Skip pure currency like $100 or $1,500
      if (!inner || /^\d[\d,.]*$/.test(inner)) {
        parts.push(token)
      } else {
        const html = renderLatexToHtml(inner, false)
        parts.push(
          html ? (
            <span
              key={k}
              className="inline align-baseline mx-0.5 [&_.katex]:text-[0.98em]"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <code key={k}>{token}</code>
          ),
        )
      }
    } else if (token.startsWith('[') && token.includes('](')) {
      const closeBracket = token.indexOf('](')
      const label = token.slice(1, closeBracket)
      const url = token.slice(closeBracket + 2, -1).trim()
      if (isSafeUrl(url)) {
        parts.push(
          <a
            key={k}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary font-semibold underline underline-offset-2 hover:text-primary/80 break-words"
          >
            {label}
          </a>,
        )
      } else {
        parts.push(label)
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={k} className="font-bold text-sky-700 dark:text-sky-300">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={k}
          className="px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-mono break-all"
        >
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('/media/') || token.startsWith('/api/media/file/')) {
      parts.push(<ZoomableImage key={k} src={token} alt="সংযুক্ত চিত্র" />)
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      if (isLikelyImageUrl(token)) {
        parts.push(<ZoomableImage key={k} src={token} alt="চিত্র" />)
      } else if (isSafeUrl(token)) {
        parts.push(
          <a
            key={k}
            href={token}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2 hover:text-primary/80 break-all"
          >
            {token}
          </a>,
        )
      } else {
        parts.push(token)
      }
    } else {
      parts.push(token)
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

export function SafeCourseContent({
  content,
  className = '',
}: {
  content: string
  className?: string
}) {
  if (!content || !content.trim()) return null

  const normalized = normalizeMathAndSpacing(content)
  const segments = normalized.split(/(```[\s\S]*?```|\$\$[\s\S]+?\$\$)/g)

  return (
    <div className={`space-y-1.5 text-sm leading-relaxed text-muted-foreground min-w-0 break-words ${className}`}>
      {segments.map((segment, segIdx) => {
        const trimmedSeg = segment.trim()
        if (!trimmedSeg) return null

        if (trimmedSeg.startsWith('```') && trimmedSeg.endsWith('```') && trimmedSeg.length >= 6) {
          const inner = trimmedSeg.slice(3, -3)
          const firstNewline = inner.indexOf('\n')
          const codeBody = firstNewline >= 0 ? inner.slice(firstNewline + 1) : inner
          return (
            <pre
              key={`code-${segIdx}`}
              className="my-2 overflow-x-auto rounded-xl border border-border bg-muted/70 px-3.5 py-2.5 text-xs font-mono text-foreground max-w-full"
            >
              <code>{codeBody.trim()}</code>
            </pre>
          )
        }

        if (trimmedSeg.startsWith('$$') && trimmedSeg.endsWith('$$') && trimmedSeg.length > 4) {
          const html = renderLatexToHtml(trimmedSeg.slice(2, -2), true)
          if (!html) return null
          return (
            <div
              key={`math-${segIdx}`}
              className="my-2 overflow-x-auto rounded-xl border border-indigo-500/25 bg-indigo-500/5 px-3.5 py-2.5 text-foreground max-w-full"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        }

        const lines = trimmedSeg.split(/\r?\n/)
        const elements: React.ReactNode[] = []
        let listItems: React.ReactNode[] = []
        let olItems: React.ReactNode[] = []
        let tableRows: string[][] = []

        const flushList = (key: string) => {
          if (listItems.length > 0) {
            elements.push(
              <ul key={key} className="list-disc pl-5 space-y-1 marker:text-indigo-500">
                {listItems}
              </ul>,
            )
            listItems = []
          }
        }

        const flushOl = (key: string) => {
          if (olItems.length > 0) {
            elements.push(
              <ol key={key} className="list-decimal pl-5 space-y-1 marker:text-sky-600 font-medium">
                {olItems}
              </ol>,
            )
            olItems = []
          }
        }

        const flushTable = (key: string) => {
          if (tableRows.length === 0) return
          const isSeparatorRow = (cells: string[]) =>
            cells.every((c) => /^:?-{2,}:?$/.test(c.trim()))
          const hasHeader = tableRows.length >= 2 && isSeparatorRow(tableRows[1])
          const headerCells = hasHeader ? tableRows[0] : null
          const bodyRows = hasHeader
            ? tableRows.slice(2)
            : tableRows.filter((r) => !isSeparatorRow(r))

          elements.push(
            <div
              key={key}
              tabIndex={0}
              role="region"
              aria-label="Data table"
              className="my-2 overflow-x-auto rounded-xl border border-border bg-card max-w-full"
            >
              <table className="w-full text-xs sm:text-sm border-collapse text-left">
                {headerCells && (
                  <thead className="bg-muted/80 border-b border-border text-foreground">
                    <tr>
                      {headerCells.map((cell, ci) => (
                        <th key={ci} className="px-3 py-2 font-bold whitespace-nowrap">
                          {renderInlineTokens(cell, `${key}-th-${ci}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody className="divide-y divide-border/70">
                  {bodyRows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-muted/30">
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3 py-2 text-foreground align-top">
                          {renderInlineTokens(cell, `${key}-td-${ri}-${ci}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>,
          )
          tableRows = []
        }

        const flushAll = (key: string) => {
          flushList(`ul-${key}`)
          flushOl(`ol-${key}`)
          flushTable(`tbl-${key}`)
        }

        lines.forEach((rawLine, lineIdx) => {
          const line = rawLine.trim()
          const key = `s${segIdx}-l${lineIdx}`
          if (!line) {
            flushAll(key)
            return
          }

          if (line.startsWith('|') && line.endsWith('|') && line.length > 2) {
            flushList(`ul-${key}`)
            flushOl(`ol-${key}`)
            const cells = line
              .slice(1, -1)
              .split('|')
              .map((c) => c.trim())
            tableRows.push(cells)
            return
          }

          flushTable(`tbl-${key}`)

          if (line.startsWith('> ')) {
            flushList(`ul-${key}`)
            flushOl(`ol-${key}`)
            elements.push(
              <blockquote
                key={key}
                className="my-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-amber-900 dark:text-amber-200 font-medium"
              >
                {renderInlineTokens(line.slice(2), key)}
              </blockquote>,
            )
          } else if (line.startsWith('### ')) {
            flushAll(key)
            elements.push(
              <h4 key={key} className="text-sm font-bold text-emerald-700 dark:text-emerald-300 pt-1.5">
                {renderInlineTokens(line.slice(4), key)}
              </h4>,
            )
          } else if (line.startsWith('## ')) {
            flushAll(key)
            elements.push(
              <h3 key={key} className="text-base font-bold text-sky-700 dark:text-sky-300 pt-2">
                {renderInlineTokens(line.slice(3), key)}
              </h3>,
            )
          } else if (line.startsWith('# ')) {
            flushAll(key)
            elements.push(
              <h2 key={key} className="text-lg font-bold text-sky-700 dark:text-sky-300 pt-2">
                {renderInlineTokens(line.slice(2), key)}
              </h2>,
            )
          } else if (/^\d+\.\s+/.test(line)) {
            flushList(`ul-${key}`)
            olItems.push(
              <li key={key}>{renderInlineTokens(line.replace(/^\d+\.\s+/, ''), key)}</li>,
            )
          } else if (line.startsWith('- ') || line.startsWith('* ')) {
            flushOl(`ol-${key}`)
            listItems.push(
              <li key={key}>{renderInlineTokens(line.slice(2), key)}</li>,
            )
          } else {
            flushAll(key)
            elements.push(<p key={key}>{renderInlineTokens(line, key)}</p>)
          }
        })

        flushAll(`end-${segIdx}`)
        return <React.Fragment key={`seg-${segIdx}`}>{elements}</React.Fragment>
      })}
    </div>
  )
}
