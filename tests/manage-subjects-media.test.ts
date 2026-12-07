import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetServerSession = vi.fn()
const mockPayloadInstance = {
  find: vi.fn(),
  findByID: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}
const mockGetPayload = vi.fn().mockResolvedValue(mockPayloadInstance)

vi.mock('payload', () => ({
  getPayload: (...args: any[]) => mockGetPayload(...args),
}))

vi.mock('@payload-config', () => ({
  default: {},
}))

vi.mock('@delmaredigital/payload-better-auth', () => ({
  getServerSession: (...args: any[]) => mockGetServerSession(...args),
}))

vi.mock('@/lib/apiKeyAuth', async () => await import('../payload/lib/apiKeyAuth'))
vi.mock(
  '@/lib/manageCourseValidation',
  async () => await import('../payload/lib/manageCourseValidation'),
)
vi.mock('@/payload/access/adminOnly', () => ({ default: () => true }))
vi.mock('../payload/collections/ecommerch/Product', () => ({ lessonFields: [] }))

import {
  parseVideoSource,
  flattenSubjectsToLessons,
  normalizeCourseSubjectsPayload,
  buildSubjectsFromLessons,
} from '../payload/lib/manageCourseValidation'
import { POST as uploadMedia } from '../app/api/v1/manage/media/route'
import { POST as createSubject, GET as listSubjects } from '../app/api/v1/manage/subjects/route'
import { PUT as updateSubject } from '../app/api/v1/manage/subjects/[id]/route'
import { PUT as reorderLessons } from '../app/api/v1/manage/courses/[id]/lessons/route'
import { PUT as updateCourse } from '../app/api/v1/manage/courses/[id]/route'
import { Subjects } from '../payload/collections/ecommerch/Subjects'

describe('parseVideoSource', () => {
  it('handles empty values gracefully', () => {
    expect(parseVideoSource('')).toEqual({ valid: true, type: 'empty' })
    expect(parseVideoSource(null)).toEqual({ valid: true, type: 'empty' })
  })

  it('parses YouTube URLs and raw 11-character IDs', () => {
    expect(parseVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toMatchObject({
      valid: true,
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    })
    expect(parseVideoSource('https://youtu.be/dQw4w9WgXcQ')).toMatchObject({
      valid: true,
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    })
    expect(parseVideoSource('https://youtube.com/shorts/dQw4w9WgXcQ')).toMatchObject({
      valid: true,
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    })
    expect(parseVideoSource('dQw4w9WgXcQ')).toMatchObject({
      valid: true,
      type: 'youtube',
      videoId: 'dQw4w9WgXcQ',
    })
  })

  it('parses Vimeo URLs', () => {
    expect(parseVideoSource('https://vimeo.com/123456789')).toMatchObject({
      valid: true,
      type: 'vimeo',
      videoId: '123456789',
      embedUrl: 'https://player.vimeo.com/video/123456789',
    })
  })

  it('accepts valid direct http(s) video URLs and rejects unsafe schemes', () => {
    expect(parseVideoSource('https://res.cloudinary.com/demo/video/upload/sample.mp4')).toMatchObject(
      {
        valid: true,
        type: 'direct',
      },
    )
    expect(parseVideoSource('javascript:alert(1)').valid).toBe(false)
    expect(parseVideoSource('data:text/html,<script>').valid).toBe(false)
    expect(parseVideoSource('not a valid video').valid).toBe(false)
  })
})

describe('Subject & Lesson normalization and flattening', () => {
  it('normalizes subjects and flattens them into ordered lessons', () => {
    const { subjects, error } = normalizeCourseSubjectsPayload([
      {
        subjectRef: 'sub-1',
        overrideSubjectLessons: false,
        subjectName: 'Physics',
        lessons: [
          {
            lessonTitle: 'Vectors',
            youtubeVideoIdOrUrl: 'dQw4w9WgXcQ',
            order: 1,
          },
        ],
      },
      {
        subjectName: 'Chemistry',
        lessons: [
          {
            lessonTitle: 'Atoms',
            classNoteUrl: 'https://res.cloudinary.com/demo/raw/upload/note.pdf',
            order: 1,
          },
        ],
      },
    ])

    expect(error).toBeUndefined()
    expect(subjects).toHaveLength(2)
    expect(subjects[0].subjectSlug).toBe('physics')

    const flattened = flattenSubjectsToLessons(subjects)
    expect(flattened).toHaveLength(2)
    expect(flattened[0]).toMatchObject({ lessonTitle: 'Vectors', subjectSlug: 'physics' })
    expect(flattened[1]).toMatchObject({ lessonTitle: 'Atoms', subjectSlug: 'chemistry' })
  })

  it('rejects invalid video or slide URLs inside subjects', () => {
    const { error } = normalizeCourseSubjectsPayload([
      {
        subjectName: 'Math',
        lessons: [{ lessonTitle: 'Algebra', classSlideUrl: 'javascript:alert(1)' }],
      },
    ])
    expect(error).toContain('classSlideUrl')
  })

  it('preserves subjectRef and overrideSubjectLessons when rebuilding subjects from lessons', () => {
    const rebuilt = buildSubjectsFromLessons(
      [{ id: 'l1', lessonTitle: 'Class 1', subjectName: 'Physics', subjectSlug: 'physics' }],
      [
        {
          subjectRef: { id: 'master-phy' },
          overrideSubjectLessons: true,
          subjectName: 'Physics',
          subjectSlug: 'physics',
          description: 'Master physics',
        },
      ],
    )
    expect(rebuilt[0]).toMatchObject({
      subjectRef: 'master-phy',
      overrideSubjectLessons: true,
      description: 'Master physics',
    })
  })
})

describe('Manage Media & Subjects API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetServerSession.mockResolvedValue({
      user: { id: 'admin-1', role: 'admin' },
    })
  })

  it('rejects unauthenticated media upload', async () => {
    mockGetServerSession.mockResolvedValue(null)
    const req = new NextRequest('http://localhost/api/v1/manage/media', { method: 'POST' })
    const res = await uploadMedia(req, {} as any)
    expect(res.status).toBe(401)
  })

  it('rejects unsupported file extensions on media upload', async () => {
    const form = new FormData()
    form.append('file', new File(['#!/bin/sh'], 'script.sh', { type: 'text/x-sh' }))
    const req = new NextRequest('http://localhost/api/v1/manage/media', {
      method: 'POST',
      body: form,
    })
    const res = await uploadMedia(req, {} as any)
    expect(res.status).toBe(400)
  })

  it('uploads valid PDF/image to Payload media (Cloudinary)', async () => {
    mockPayloadInstance.create.mockResolvedValue({
      id: 'media-123',
      filename: 'lecture.pdf',
      alt: 'Lecture Note',
      mimeType: 'application/pdf',
      cloudinary: { secure_url: 'https://res.cloudinary.com/demo/raw/upload/lecture.pdf' },
    })

    const form = new FormData()
    form.append('file', new File(['%PDF-1.4'], 'lecture.pdf', { type: 'application/pdf' }))
    form.append('alt', 'Lecture Note')

    const req = new NextRequest('http://localhost/api/v1/manage/media', {
      method: 'POST',
      body: form,
    })
    const res = await uploadMedia(req, {} as any)
    const json = await res.json()

    expect(res.status).toBe(201)
    expect(json.success).toBe(true)
    expect(json.media).toMatchObject({
      id: 'media-123',
      url: 'https://res.cloudinary.com/demo/raw/upload/lecture.pdf',
    })
    expect(mockPayloadInstance.create).toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'media', overrideAccess: true }),
    )
  })

  it('lists subjects with linkedCoursesCount', async () => {
    mockPayloadInstance.find
      .mockResolvedValueOnce({
        totalDocs: 1,
        docs: [
          {
            id: 'sub-1',
            name: 'Physics',
            slug: 'physics',
            code: 'PHY101',
            order: 1,
            lessons: [{ id: 'l1', lessonTitle: 'Motion' }],
          },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'course-1',
            title: 'HSC 2026',
            slug: 'hsc-2026',
            subjects: [{ subjectRef: 'sub-1', overrideSubjectLessons: false }],
          },
        ],
      })

    const req = new NextRequest('http://localhost/api/v1/manage/subjects')
    const res = await listSubjects(req, {} as any)
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.subjects[0].linkedCoursesCount).toBe(1)
    expect(json.subjects[0].totalLessons).toBe(1)
  })

  it('creates a master subject and rejects duplicate slugs', async () => {
    mockPayloadInstance.find.mockResolvedValueOnce({ docs: [{ id: 'existing' }] })
    const dupReq = new NextRequest('http://localhost/api/v1/manage/subjects', {
      method: 'POST',
      body: JSON.stringify({ name: 'Physics', slug: 'physics' }),
    })
    const dupRes = await createSubject(dupReq, {} as any)
    expect(dupRes.status).toBe(409)

    mockPayloadInstance.find.mockResolvedValueOnce({ docs: [] })
    mockPayloadInstance.create.mockResolvedValueOnce({ id: 'sub-2', name: 'Math', slug: 'math' })
    const okReq = new NextRequest('http://localhost/api/v1/manage/subjects', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Math',
        slug: 'math',
        lessons: [{ lessonTitle: 'Calculus 1', youtubeVideoIdOrUrl: 'dQw4w9WgXcQ' }],
      }),
    })
    const okRes = await createSubject(okReq, {} as any)
    expect(okRes.status).toBe(201)
  })

  it('updates a master subject and returns syncedCoursesCount', async () => {
    mockPayloadInstance.findByID.mockResolvedValueOnce({
      id: 'sub-1',
      name: 'Physics',
      slug: 'physics',
    })
    mockPayloadInstance.update.mockResolvedValueOnce({
      id: 'sub-1',
      name: 'Physics Updated',
      slug: 'physics',
    })
    mockPayloadInstance.find.mockResolvedValueOnce({ totalDocs: 3, docs: [] })

    const req = new NextRequest('http://localhost/api/v1/manage/subjects/sub-1', {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Physics Updated',
        lessons: [{ lessonTitle: 'New Class', youtubeVideoIdOrUrl: 'https://youtu.be/dQw4w9WgXcQ' }],
      }),
    })
    const res = await updateSubject(req, { params: Promise.resolve({ id: 'sub-1' }) })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(json.syncedCoursesCount).toBe(3)
  })

  it('preserves subjectRef and overrideSubjectLessons when reordering lessons via PUT /lessons', async () => {
    mockPayloadInstance.findByID.mockResolvedValueOnce({
      id: 'course-1',
      title: 'HSC Physics',
      lessons: [
        { id: 'l1', lessonTitle: 'Class 1', subjectName: 'Physics', subjectSlug: 'physics', order: 1 },
        { id: 'l2', lessonTitle: 'Class 2', subjectName: 'Physics', subjectSlug: 'physics', order: 2 },
      ],
      subjects: [
        {
          subjectRef: 'master-phy',
          overrideSubjectLessons: false,
          subjectName: 'Physics',
          subjectSlug: 'physics',
          description: 'Master Physics',
        },
      ],
    })
    mockPayloadInstance.update.mockResolvedValueOnce({ id: 'course-1' })

    const req = new NextRequest('http://localhost/api/v1/manage/courses/course-1/lessons', {
      method: 'PUT',
      body: JSON.stringify({ orderedLessonIds: ['l2', 'l1'] }),
    })
    const res = await reorderLessons(req, { params: Promise.resolve({ id: 'course-1' }) })
    expect(res.status).toBe(200)

    const updateCall = mockPayloadInstance.update.mock.calls[0][0]
    expect(updateCall.data.subjects[0]).toMatchObject({
      subjectRef: 'master-phy',
      overrideSubjectLessons: false,
      description: 'Master Physics',
    })
    expect(updateCall.data.lessons.map((l: any) => l.id)).toEqual(['l2', 'l1'])
  })

  it('syncs subjects when updating lessons directly via PUT /courses/[id]', async () => {
    mockPayloadInstance.findByID.mockResolvedValueOnce({
      id: 'course-1',
      title: 'HSC Physics',
      slug: 'hsc-physics',
      subjects: [
        {
          subjectRef: 'master-phy',
          overrideSubjectLessons: true,
          subjectName: 'Physics',
          subjectSlug: 'physics',
        },
      ],
    })
    mockPayloadInstance.update.mockResolvedValueOnce({
      id: 'course-1',
      title: 'HSC Physics',
      slug: 'hsc-physics',
      priceInBDT: 0,
      _status: 'published',
    })

    const req = new NextRequest('http://localhost/api/v1/manage/courses/course-1', {
      method: 'PUT',
      body: JSON.stringify({
        lessons: [{ id: 'l1', lessonTitle: 'Updated Class', subjectName: 'Physics', subjectSlug: 'physics' }],
      }),
    })
    const res = await updateCourse(req, { params: Promise.resolve({ id: 'course-1' }) })
    expect(res.status).toBe(200)

    const updateCall = mockPayloadInstance.update.mock.calls[0][0]
    expect(updateCall.data.subjects[0]).toMatchObject({
      subjectRef: 'master-phy',
      overrideSubjectLessons: true,
    })
  })

  it('Subjects afterChange hook cascades cleared description and lessons to non-overridden courses', async () => {
    const afterChange = Subjects.hooks?.afterChange?.[0]
    expect(afterChange).toBeTypeOf('function')

    mockPayloadInstance.find.mockResolvedValueOnce({
      docs: [
        {
          id: 'course-sync',
          subjects: [
            {
              subjectRef: 'sub-1',
              overrideSubjectLessons: false,
              subjectName: 'Physics',
              subjectSlug: 'physics',
              description: 'Old description',
              lessons: [{ id: 'old-l', lessonTitle: 'Old' }],
            },
          ],
        },
        {
          id: 'course-override',
          subjects: [
            {
              subjectRef: 'sub-1',
              overrideSubjectLessons: true,
              subjectName: 'Physics',
              subjectSlug: 'physics',
              description: 'Custom description',
              lessons: [{ id: 'custom-l', lessonTitle: 'Custom' }],
            },
          ],
        },
      ],
    })
    mockPayloadInstance.update.mockResolvedValue({})

    await afterChange!({
      doc: {
        id: 'sub-1',
        name: 'Physics v2',
        slug: 'physics',
        description: '',
        lessons: [],
      },
      req: { payload: mockPayloadInstance } as any,
    } as any)

    expect(mockPayloadInstance.update).toHaveBeenCalledTimes(1)
    expect(mockPayloadInstance.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'products',
        id: 'course-sync',
        data: {
          subjects: [
            expect.objectContaining({
              subjectName: 'Physics v2',
              description: '',
              lessons: [],
            }),
          ],
        },
      }),
    )
  })
})
