/**
 * Lightweight, secure export & print utilities (CSV, JSON, Colorful Print-to-PDF).
 * Prevents CSV formula injection and HTML/XSS injection.
 */

export function escapeHtml(value: unknown): string {
  const str = String(value ?? '')
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>,
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  triggerBlobDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8;',
  })
  triggerBlobDownload(blob, filename.endsWith('.json') ? filename : `${filename}.json`)
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/**
 * Prints a standalone HTML document via a hidden iframe so modal portals,
 * transforms, and popup blockers never break printing or PDF saving.
 */
export function printHtmlDocument(html: string): void {
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.style.visibility = 'hidden'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument || iframe.contentWindow?.document
  if (!doc) {
    iframe.remove()
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  const doPrint = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => iframe.remove(), 2500)
    }
  }

  if (doc.readyState === 'complete') {
    setTimeout(doPrint, 150)
  } else {
    iframe.onload = () => setTimeout(doPrint, 150)
  }
}

export interface PdfReportOptions {
  title: string
  subtitle?: string
  badgeText?: string
  accentGradient?: string
  summaryCards?: Array<{ label: string; value: string; color?: string }>
  columns: string[]
  rows: Array<Array<unknown>>
}

export function printColorfulPdfReport(opts: PdfReportOptions): void {
  const generatedAt = new Date().toLocaleString('bn-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const gradient = opts.accentGradient || 'linear-gradient(135deg, #059669 0%, #0284c7 100%)'

  const summaryHtml =
    opts.summaryCards && opts.summaryCards.length > 0
      ? `<div class="summary-grid">
          ${opts.summaryCards
            .map(
              (c) => `
            <div class="summary-card" style="border-top: 3px solid ${escapeHtml(c.color || '#059669')}">
              <div class="summary-label">${escapeHtml(c.label)}</div>
              <div class="summary-value">${escapeHtml(c.value)}</div>
            </div>`,
            )
            .join('')}
        </div>`
      : ''

  const html = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(opts.title)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Segoe UI', 'Noto Sans Bengali', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; background: #fff; }
    .banner { background: ${gradient}; color: #fff; padding: 18px 22px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .banner h1 { margin: 0; font-size: 20px; font-weight: 800; }
    .banner p { margin: 4px 0 0; font-size: 12px; opacity: 0.92; }
    .badge { background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.35); padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; }
    .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; }
    .summary-label { font-size: 11px; color: #64748b; font-weight: 600; }
    .summary-value { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; border-radius: 10px; overflow: hidden; border: 1px solid #cbd5e1; }
    thead th { background: #0f172a; color: #fff; text-align: left; padding: 9px 10px; font-weight: 700; white-space: nowrap; }
    tbody td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; word-break: break-word; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .footer { margin-top: 14px; padding-top: 10px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <div class="banner">
    <div>
      <h1>${escapeHtml(opts.title)}</h1>
      <p>${escapeHtml(opts.subtitle || 'Unique Teaching Method (UTM) • অফিশিয়াল রিপোর্ট')}</p>
    </div>
    <div class="badge">${escapeHtml(opts.badgeText || `তৈরি: ${generatedAt}`)}</div>
  </div>
  ${summaryHtml}
  <table>
    <thead>
      <tr>${opts.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${opts.rows
        .map(
          (r) =>
            `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
        )
        .join('')}
    </tbody>
  </table>
  <div class="footer">
    <span>কোম্পানি তথ্য | ট্রেড লাইসেন্স নং : 011B-155E | TIN নম্বর : 476655532048</span>
    <span>মোট রেকর্ড: ${opts.rows.length} | delowarsir.io</span>
  </div>
</body>
</html>`

  printHtmlDocument(html)
}
