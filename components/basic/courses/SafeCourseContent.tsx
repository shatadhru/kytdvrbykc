'use client'

import React from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'

/**
 * Renders lightweight Markdown + Images + LaTeX ($...$, $$...$$, \(...\), \[...\])
 * safely without allowing arbitrary HTML injection.
 */
function isSafeUrl(url: string): boolean {
  if (url.startsWith('/media/') || url.startsWith('/api/media/') || url.startsWith('/')) {
    return !url.startsWith('//')
  }
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function normalizeMathAndSpacing(raw: string): string {
  return raw
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, inner) => `$${inner.trim()}$`)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function renderLatex(expr: string, displayMode: boolean): string {
  try {
    // Wrap any accidental Bengali runs inside \text{...} so KaTeX renders cleanly
    const safeExpr = expr
      .trim()
      .replace(/([\u0980-\u09FF]+(?:\s+[\u0980-\u09FF]+)*)/g, '\\text{$1}')
    return katex.renderToString(safeExpr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    return ''
  }
}

function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(!\[[^\]]*\]\([^)]+\)|\$\$[^$\n]+\$\$|\$(?!\s)[^$\n]*?(?<!\s)\$|\[[^\]]+\]\([^)]+\)|\*\*[^*\n]+\*\*|`[^`\n]+`|(?:https?:\/\/|\/media\/|\/api\/media\/file\/)[^\s<)]+)/g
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
      const alt = token.slice(2, splitIdx) || 'Course visual'
      const src = token.slice(splitIdx + 2, -1).trim()
      if (isSafeUrl(src)) {
        parts.push(
          <img
            key={k}
            src={src}
            alt={alt}
            loading="lazy"
            className="my-2 max-h-72 w-auto max-w-full rounded-xl border border-border/60 object-contain"
          />
        )
      }
    } else if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
      const html = renderLatex(token.slice(2, -2), true)
      parts.push(
        html ? (
          <div
            key={k}
            className="my-1.5 overflow-x-auto rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-foreground max-w-full"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code key={k}>{token}</code>
        )
      )
    } else if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      const inner = token.slice(1, -1)
      // Skip pure currency like $100 or $1,500
      if (/^\d[\d,.]*$/.test(inner.trim())) {
        parts.push(token)
      } else {
        const html = renderLatex(inner, false)
        parts.push(
          html ? (
            <span
              key={k}
              className="inline align-baseline mx-0.5 [&_.katex]:text-[0.95em]"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <code key={k}>{token}</code>
          )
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
          </a>
        )
      } else {
        parts.push(label)
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={k} className="font-bold text-sky-700 dark:text-sky-300">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={k}
          className="px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-mono break-all"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('/media/') || token.startsWith('/api/media/file/')) {
      parts.push(
        <img
          key={k}
          src={token}
          alt="Attached media"
          loading="lazy"
          className="my-2 max-h-72 w-auto max-w-full rounded-xl border border-border/60 object-contain"
        />
      )
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      if (/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(token)) {
        parts.push(
          <img
            key={k}
            src={token}
            alt="Image"
            loading="lazy"
            className="my-2 max-h-72 w-auto max-w-full rounded-xl border border-border/60 object-contain"
          />
        )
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
          </a>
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
          const html = renderLatex(trimmedSeg.slice(2, -2), true)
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
              </ul>
            )
            listItems = []
          }
        }

        const flushOl = (key: string) => {
          if (olItems.length > 0) {
            elements.push(
              <ol key={key} className="list-decimal pl-5 space-y-1 marker:text-sky-600 font-medium">
                {olItems}
              </ol>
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
            </div>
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
              </blockquote>
            )
          } else if (line.startsWith('### ')) {
            flushAll(key)
            elements.push(
              <h4 key={key} className="text-sm font-bold text-emerald-700 dark:text-emerald-300 pt-1.5">
                {renderInlineTokens(line.slice(4), key)}
              </h4>
            )
          } else if (line.startsWith('## ')) {
            flushAll(key)
            elements.push(
              <h3 key={key} className="text-base font-bold text-sky-700 dark:text-sky-300 pt-2">
                {renderInlineTokens(line.slice(3), key)}
              </h3>
            )
          } else if (line.startsWith('# ')) {
            flushAll(key)
            elements.push(
              <h2 key={key} className="text-lg font-bold text-sky-700 dark:text-sky-300 pt-2">
                {renderInlineTokens(line.slice(2), key)}
              </h2>
            )
          } else if (/^\d+\.\s+/.test(line)) {
            flushList(`ul-${key}`)
            olItems.push(
              <li key={key}>{renderInlineTokens(line.replace(/^\d+\.\s+/, ''), key)}</li>
            )
          } else if (line.startsWith('- ') || line.startsWith('* ')) {
            flushOl(`ol-${key}`)
            listItems.push(
              <li key={key}>{renderInlineTokens(line.slice(2), key)}</li>
            )
          } else {
            flushAll(key)
            elements.push(
              <p key={key}>{renderInlineTokens(line, key)}</p>
            )
          }
        })

        flushAll(`end-${segIdx}`)
        return <React.Fragment key={`seg-${segIdx}`}>{elements}</React.Fragment>
      })}
    </div>
  )
}
