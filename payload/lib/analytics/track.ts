'use client'

const viewedInSession = new Set<string>()

function sendAnalyticsEvents(events: Array<{ type: 'course_view' | 'add_to_cart'; courseId: string }>) {
  if (typeof window === 'undefined' || events.length === 0) return
  try {
    const body = JSON.stringify({ events })
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' })
      const sent = navigator.sendBeacon('/api/analytics/track', blob)
      if (sent) return
    }
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Analytics must never interrupt user experience
  }
}

export function trackCourseView(courseId: string): void {
  if (!courseId || viewedInSession.has(courseId)) return
  viewedInSession.add(courseId)

  const win = typeof window !== 'undefined' ? (window as Window & { requestIdleCallback?: (cb: () => void) => number }) : null
  const schedule =
    win && typeof win.requestIdleCallback === 'function'
      ? win.requestIdleCallback.bind(win)
      : (cb: () => void) => setTimeout(cb, 300)

  schedule(() => {
    sendAnalyticsEvents([{ type: 'course_view', courseId }])
  })
}

export function trackAddToCart(courseId: string): void {
  if (!courseId) return
  sendAnalyticsEvents([{ type: 'add_to_cart', courseId }])
}
