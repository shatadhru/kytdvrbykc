'use client'

import React from 'react'
import {
  CLASS_TYPE_LABELS,
  formatBanglaDate,
  toBanglaDigits,
  type CourseRoutineDTO,
} from '@/payload/lib/routines'

const SOLAIMAN_FONT = 'var(--font-solaiman-lipi), "SolaimanLipi", var(--font-sans), sans-serif'

export interface RoutinePdfTemplateProps {
  brand: {
    name: string
    tagline: string
    logoDataUrl: string | null
  }
  student?: {
    name: string
    imageDataUrl: string | null
    sscBatch: string
    hscBatch: string
  } | null
  routines: CourseRoutineDTO[]
}

function getRoutinePeriodLabel(r: CourseRoutineDTO): string {
  if (r.routineType === 'permanent') return 'স্থায়ী রুটিন'
  return r.monthLabel?.trim() || 'চলতি মাস'
}

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'UTM'
  )
}

const FB_ROW_PALETTE = [
  { accent: '#059669', softBg: '#ecfdf5', pillText: '#065f46', border: '#a7f3d0' },
  { accent: '#2563eb', softBg: '#eff6ff', pillText: '#1e40af', border: '#bfdbfe' },
  { accent: '#7c3aed', softBg: '#f5f3ff', pillText: '#5b21b6', border: '#ddd6fe' },
  { accent: '#e11d48', softBg: '#fff1f2', pillText: '#9f1239', border: '#fecdd3' },
  { accent: '#d97706', softBg: '#fffbeb', pillText: '#92400e', border: '#fde68a' },
  { accent: '#0d9488', softBg: '#f0fdfa', pillText: '#115e59', border: '#99f6e4' },
] as const

/**
 * Red & Green institutional A4 sheet (SolaimanLipi + pure hex inline CSS).
 */
export function RoutinePdfExportSheet({ brand, student, routines }: RoutinePdfTemplateProps) {
  const todayBangla = formatBanglaDate(new Date().toISOString().slice(0, 10))
  const batchLabel = student?.sscBatch || student?.hscBatch || 'নিয়মিত ব্যাচ'

  return (
    <div
      style={{
        width: '794px',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: SOLAIMAN_FONT,
        padding: '28px',
        boxSizing: 'border-box',
      }}
    >
      {/* Top Red-to-Green Accent Bar */}
      <div
        style={{
          height: '6px',
          width: '100%',
          borderRadius: '999px',
          background: 'linear-gradient(90deg, #dc2626 0%, #059669 45%, #047857 100%)',
          marginBottom: '16px',
        }}
      />

      {/* Institutional Header */}
      <div
        style={{
          borderRadius: '16px',
          background: 'linear-gradient(135deg, #065f46 0%, #047857 68%, #059669 100%)',
          color: '#ffffff',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          borderBottom: '4px solid #dc2626',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {brand.logoDataUrl ? (
            <img
              src={brand.logoDataUrl}
              alt={brand.name}
              style={{
                height: '52px',
                width: 'auto',
                maxWidth: '140px',
                objectFit: 'contain',
                backgroundColor: '#ffffff',
                borderRadius: '10px',
                padding: '6px 10px',
              }}
            />
          ) : (
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                color: '#047857',
                fontWeight: 900,
                fontSize: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid #dc2626',
              }}
            >
              UTM
            </div>
          )}
          <div>
            <div style={{ fontSize: '21px', fontWeight: 700, lineHeight: 1.2 }}>{brand.name}</div>
            <div style={{ fontSize: '12px', color: '#d1fae5', marginTop: '3px' }}>
              {brand.tagline} • অফিশিয়াল ক্লাস রুটিন
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <span
            style={{
              display: 'inline-block',
              backgroundColor: '#dc2626',
              color: '#ffffff',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.06em',
              padding: '4px 10px',
              borderRadius: '999px',
            }}
          >
            CLASS SCHEDULE
          </span>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#ecfdf5', marginTop: '6px' }}>
            তারিখ: {todayBangla}
          </div>
        </div>
      </div>

      {/* Optional Student Identity Strip */}
      {student && (
        <div
          style={{
            marginTop: '16px',
            borderRadius: '14px',
            border: '1.5px solid #a7f3d0',
            backgroundColor: '#f0fdf4',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {student.imageDataUrl ? (
              <img
                src={student.imageDataUrl}
                alt={student.name}
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '999px',
                  objectFit: 'cover',
                  border: '2.5px solid #059669',
                }}
              />
            ) : (
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '999px',
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '17px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2.5px solid #dc2626',
                }}
              >
                {getInitials(student.name)}
              </div>
            )}
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#dc2626' }}>
                শিক্ষার্থীর পরিচিতি
              </div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', lineHeight: 1.25 }}>
                {student.name}
              </div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#047857', marginTop: '2px' }}>
                ব্যাচ: {batchLabel}
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                display: 'inline-block',
                backgroundColor: '#047857',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 700,
                padding: '5px 12px',
                borderRadius: '999px',
              }}
            >
              ভেরিফাইড স্টুডেন্ট কপি
            </div>
            <div style={{ fontSize: '11px', color: '#475569', marginTop: '5px', fontWeight: 600 }}>
              মোট রুটিন: {toBanglaDigits(routines.length)}টি
            </div>
          </div>
        </div>
      )}

      {/* Routine Blocks */}
      <div style={{ marginTop: '18px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {routines.map((routine) => {
          const periodLabel = getRoutinePeriodLabel(routine)
          return (
            <div
              key={routine.id}
              style={{
                borderRadius: '14px',
                border: '1.5px solid #cbd5e1',
                overflow: 'hidden',
                backgroundColor: '#ffffff',
              }}
            >
              <div
                style={{
                  backgroundColor: '#047857',
                  color: '#ffffff',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  borderBottom: '3px solid #dc2626',
                }}
              >
                <div>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>{routine.title}</div>
                  {routine.courses.length > 0 && (
                    <div style={{ fontSize: '11px', color: '#d1fae5', marginTop: '2px' }}>
                      কোর্স: {routine.courses.map((c) => c.title).join(' • ')}
                    </div>
                  )}
                </div>
                <span
                  style={{
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '4px 11px',
                    borderRadius: '999px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {periodLabel}
                </span>
              </div>

              {routine.entries.length > 0 && (
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '13px',
                    textAlign: 'left',
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        backgroundColor: '#ecfdf5',
                        color: '#064e3b',
                        borderBottom: '1.5px solid #a7f3d0',
                      }}
                    >
                      <th style={{ padding: '10px 10px', fontWeight: 700, width: '44px' }}>ক্রম</th>
                      <th style={{ padding: '10px 10px', fontWeight: 700 }}>তারিখ ও বার</th>
                      <th style={{ padding: '10px 10px', fontWeight: 700 }}>সময়</th>
                      <th style={{ padding: '10px 10px', fontWeight: 700 }}>বিষয় ও শিক্ষক</th>
                      <th style={{ padding: '10px 10px', fontWeight: 700 }}>অধ্যায় / টপিক</th>
                      <th style={{ padding: '10px 10px', fontWeight: 700 }}>ধরন</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routine.entries.map((row, idx) => (
                      <tr
                        key={row.id}
                        style={{
                          backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                          borderBottom: '1px solid #e2e8f0',
                        }}
                      >
                        <td style={{ padding: '9px 10px', fontWeight: 700, color: '#dc2626' }}>
                          {toBanglaDigits(idx + 1)}
                        </td>
                        <td style={{ padding: '9px 10px', fontWeight: 700, color: '#0f172a' }}>
                          {row.dayBangla}
                          {row.date ? (
                            <div style={{ fontSize: '11px', color: '#475569', fontWeight: 400 }}>
                              {formatBanglaDate(row.date)}
                            </div>
                          ) : null}
                        </td>
                        <td
                          style={{
                            padding: '9px 10px',
                            fontWeight: 700,
                            color: '#047857',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.timeSlot}
                        </td>
                        <td style={{ padding: '9px 10px', fontWeight: 700, color: '#0f172a' }}>
                          {row.subjectName}
                          {row.teacherName ? (
                            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 400 }}>
                              {row.teacherName}
                            </div>
                          ) : null}
                        </td>
                        <td style={{ padding: '9px 10px', color: '#334155' }}>
                          {row.topic || 'নিয়মিত সিলেবাস অনুযায়ী ক্লাস'}
                        </td>
                        <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: row.classType === 'exam' ? '#fef2f2' : '#ecfdf5',
                              color: row.classType === 'exam' ? '#b91c1c' : '#047857',
                              border: `1px solid ${row.classType === 'exam' ? '#fecaca' : '#a7f3d0'}`,
                            }}
                          >
                            {CLASS_TYPE_LABELS[row.classType] || 'লাইভ ক্লাস'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {routine.notes && (
                <div
                  style={{
                    padding: '10px 14px',
                    backgroundColor: '#fef2f2',
                    borderTop: '1px solid #fecaca',
                    fontSize: '12px',
                    color: '#7f1d1d',
                    fontWeight: 600,
                  }}
                >
                  <strong style={{ color: '#dc2626' }}>নির্দেশনা: </strong>
                  {routine.notes}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Footer */}
      <div
        style={{
          marginTop: '20px',
          paddingTop: '12px',
          borderTop: '1.5px dashed #cbd5e1',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '12px',
          color: '#475569',
          fontWeight: 600,
        }}
      >
        <span>
          <strong style={{ color: '#047857' }}>{brand.name}</strong> • ডিজিটাল ক্লাসরুম
        </span>
        <span style={{ color: '#dc2626' }}>delowarsir.io</span>
      </div>
    </div>
  )
}

/**
 * Exact 500x500 px Editorial Multi-Color 1:1 Facebook Post Image
 * - SolaimanLipi font
 * - 2-column grid per row showing Date/Day, Time, Subject, and Chapter (অধ্যায়)
 * - Footer with current website address + current contact number + crisp SVG icons
 */
export function RoutineFacebookSquareCard({
  brand,
  routine,
  courseTitle,
}: {
  brand: {
    name: string
    tagline: string
    logoDataUrl: string | null
    websiteHost?: string
    contactPhone?: string
  }
  routine: CourseRoutineDTO
  courseTitle?: string
}) {
  const periodLabel = getRoutinePeriodLabel(routine)
  const visibleRows = routine.entries.slice(0, 10)
  const displayCourse =
    courseTitle?.trim() || routine.courses[0]?.title || routine.title
  const websiteHost = brand.websiteHost?.trim() || 'delowarsir.io'
  const contactPhone = brand.contactPhone?.trim() || '01892935949'

  return (
    <div
      style={{
        width: '500px',
        height: '500px',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: SOLAIMAN_FONT,
        padding: '16px 18px 14px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
      }}
    >
      <div>
        {/* Crisp Multi-Color Top Editorial Accent Line */}
        <div
          style={{
            display: 'flex',
            height: '4px',
            borderRadius: '999px',
            overflow: 'hidden',
            marginBottom: '10px',
            gap: '3px',
          }}
        >
          <div style={{ flex: 1, backgroundColor: '#059669' }} />
          <div style={{ flex: 1, backgroundColor: '#2563eb' }} />
          <div style={{ flex: 1, backgroundColor: '#7c3aed' }} />
          <div style={{ flex: 1, backgroundColor: '#e11d48' }} />
          <div style={{ flex: 1, backgroundColor: '#d97706' }} />
        </div>

        {/* Clean White Header: Logo + Brand on left, Direct Month Pill on right */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {brand.logoDataUrl ? (
              <img
                src={brand.logoDataUrl}
                alt={brand.name}
                style={{
                  height: '28px',
                  width: 'auto',
                  maxWidth: '84px',
                  objectFit: 'contain',
                }}
              />
            ) : (
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '7px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                UTM
              </div>
            )}
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
              {brand.name}
            </span>
          </div>

          <span
            style={{
              backgroundColor: '#fff1f2',
              color: '#be123c',
              border: '1px solid #fda4af',
              fontSize: '11px',
              fontWeight: 700,
              padding: '3px 10px',
              borderRadius: '999px',
              whiteSpace: 'nowrap',
            }}
          >
            {periodLabel}
          </span>
        </div>

        {/* Course Heading */}
        <div style={{ marginTop: '8px', marginBottom: '10px' }}>
          <div
            style={{
              fontSize: '17px',
              fontWeight: 700,
              color: '#0f172a',
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {displayCourse}
          </div>
          <div
            style={{
              fontSize: '11px',
              color: '#64748b',
              marginTop: '1px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {routine.title}
          </div>
        </div>

        {/* 2-Column Compact Subject + Chapter Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '7px',
          }}
        >
          {visibleRows.map((row, idx) => {
            const pal = FB_ROW_PALETTE[idx % FB_ROW_PALETTE.length]
            const shortDate = row.date ? formatBanglaDate(row.date).split(',')[0] : ''
            return (
              <div
                key={row.id}
                style={{
                  borderRadius: '9px',
                  border: `1px solid ${pal.border}`,
                  borderLeft: `4px solid ${pal.accent}`,
                  backgroundColor: pal.softBg,
                  padding: '6px 9px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  minHeight: '54px',
                  boxSizing: 'border-box',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '4px',
                    fontSize: '10px',
                  }}
                >
                  <span style={{ fontWeight: 700, color: pal.pillText, whiteSpace: 'nowrap' }}>
                    {shortDate ? `${shortDate} • ` : ''}
                    {row.dayBangla}
                  </span>
                  <span
                    style={{
                      backgroundColor: '#ffffff',
                      color: pal.accent,
                      border: `1px solid ${pal.border}`,
                      borderRadius: '999px',
                      padding: '1px 6px',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.timeSlot}
                  </span>
                </div>

                <div style={{ marginTop: '3px', lineHeight: 1.25 }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>
                    {row.subjectName}
                  </span>
                  {row.topic ? (
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: pal.pillText }}>
                      {' — '}
                      {row.topic}
                    </span>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Footer with Current Web Address + Contact Number + Crisp SVG Icons */}
      <div
        style={{
          paddingTop: '8px',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          fontSize: '11.5px',
          fontWeight: 700,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            color: '#047857',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '999px',
            padding: '3px 10px',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
          <span>{websiteHost}</span>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            color: '#be123c',
            backgroundColor: '#fff1f2',
            border: '1px solid #fecdd3',
            borderRadius: '999px',
            padding: '3px 10px',
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#e11d48" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
          <span>{contactPhone}</span>
        </div>
      </div>
    </div>
  )
}
