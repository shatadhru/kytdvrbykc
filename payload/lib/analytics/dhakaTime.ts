export const DHAKA_TIMEZONE = 'Asia/Dhaka'
export const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000

export type DateRangePreset = 'today' | '7d' | '30d' | 'month' | 'year' | 'all' | 'custom'

const dhakaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: DHAKA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function getDhakaDateKey(input: Date | string = new Date()): string {
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) {
    return dhakaFormatter.format(new Date())
  }
  return dhakaFormatter.format(d)
}

export function getDhakaParts(input: Date | string = new Date()): {
  year: number
  month: number
  day: number
  dateKey: string
} {
  const dateKey = getDhakaDateKey(input)
  const [y, m, d] = dateKey.split('-').map(Number)
  return { year: y, month: m, day: d, dateKey }
}

export function dhakaStartOfDayUTC(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000+06:00`)
}

export function dhakaEndOfDayUTC(dateKey: string): Date {
  return new Date(`${dateKey}T23:59:59.999+06:00`)
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const base = dhakaStartOfDayUTC(dateKey)
  const shifted = new Date(base.getTime() + deltaDays * 24 * 60 * 60 * 1000)
  return getDhakaDateKey(shifted)
}

export interface ResolvedDateRange {
  preset: DateRangePreset
  from: Date | null
  to: Date | null
  fromKey: string | null
  toKey: string | null
}

export function resolveDateRange(
  presetInput?: string | null,
  customFrom?: string | null,
  customTo?: string | null,
  now: Date = new Date(),
): ResolvedDateRange {
  const preset: DateRangePreset = (
    ['today', '7d', '30d', 'month', 'year', 'all', 'custom'].includes(presetInput || '')
      ? presetInput
      : '30d'
  ) as DateRangePreset

  const todayKey = getDhakaDateKey(now)
  const { year, month } = getDhakaParts(now)

  if (preset === 'all') {
    return { preset, from: null, to: null, fromKey: null, toKey: null }
  }

  if (preset === 'today') {
    return {
      preset,
      from: dhakaStartOfDayUTC(todayKey),
      to: dhakaEndOfDayUTC(todayKey),
      fromKey: todayKey,
      toKey: todayKey,
    }
  }

  if (preset === '7d') {
    const fromKey = shiftDateKey(todayKey, -6)
    return {
      preset,
      from: dhakaStartOfDayUTC(fromKey),
      to: dhakaEndOfDayUTC(todayKey),
      fromKey,
      toKey: todayKey,
    }
  }

  if (preset === '30d') {
    const fromKey = shiftDateKey(todayKey, -29)
    return {
      preset,
      from: dhakaStartOfDayUTC(fromKey),
      to: dhakaEndOfDayUTC(todayKey),
      fromKey,
      toKey: todayKey,
    }
  }

  if (preset === 'month') {
    const fromKey = `${year}-${String(month).padStart(2, '0')}-01`
    return {
      preset,
      from: dhakaStartOfDayUTC(fromKey),
      to: dhakaEndOfDayUTC(todayKey),
      fromKey,
      toKey: todayKey,
    }
  }

  if (preset === 'year') {
    const fromKey = `${year}-01-01`
    return {
      preset,
      from: dhakaStartOfDayUTC(fromKey),
      to: dhakaEndOfDayUTC(todayKey),
      fromKey,
      toKey: todayKey,
    }
  }

  // custom
  const validDateRe = /^\d{4}-\d{2}-\d{2}$/
  const safeFromKey = customFrom && validDateRe.test(customFrom) ? customFrom : shiftDateKey(todayKey, -29)
  const safeToKey = customTo && validDateRe.test(customTo) ? customTo : todayKey
  const [startKey, endKey] = safeFromKey <= safeToKey ? [safeFromKey, safeToKey] : [safeToKey, safeFromKey]

  return {
    preset: 'custom',
    from: dhakaStartOfDayUTC(startKey),
    to: dhakaEndOfDayUTC(endKey),
    fromKey: startKey,
    toKey: endKey,
  }
}

export function getPreviousPeriodRange(from: Date, to: Date): { from: Date; to: Date } {
  const durationMs = Math.max(24 * 60 * 60 * 1000 - 1, to.getTime() - from.getTime())
  const prevTo = new Date(from.getTime() - 1)
  const prevFrom = new Date(prevTo.getTime() - durationMs)
  return { from: prevFrom, to: prevTo }
}

export function formatDhakaDateTime(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d)
}

export function formatDhakaDate(input?: string | Date | null): string {
  if (!input) return '—'
  const d = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d)
}
