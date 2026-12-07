import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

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
vi.mock('@/lib/manageCourseValidation', async () => await import('../payload/lib/manageCourseValidation'))

import {
  validateApiKey,
  requireAdminOrApiKey,
  handleManageOptions,
} from '../payload/lib/apiKeyAuth'
import {
  sanitizeSlug,
  isValidHttpUrl,
  isSafeVideoIdOrUrl,
  parseJsonBody,
  buildSubjectsFromLessons,
  parsePositiveInt,
  validateCourseStatus,
  normalizeIdArray,
} from '../payload/lib/manageCourseValidation'
import { POST as createCourse } from '../app/api/v1/manage/courses/route'
import {
  POST as addLesson,
  PUT as reorderLessons,
} from '../app/api/v1/manage/courses/[id]/lessons/route'
import {
  PUT as updateLesson,
  DELETE as deleteLesson,
} from '../app/api/v1/manage/courses/[id]/lessons/[lessonId]/route'

describe('manageCourseValidation', () => {
  it('sanitizes slugs cleanly', () => {
    expect(sanitizeSlug('  SSC 2026 Full Batch!! ')).toBe('ssc-2026-full-batch')
    expect(sanitizeSlug('---hello---world---')).toBe('hello-world')
    expect(sanitizeSlug('***')).toBe('')
  })

  it('validates only http and https URLs', () => {
    expect(isValidHttpUrl('https://res.cloudinary.com/demo/image.png')).toBe(true)
    expect(isValidHttpUrl('http://localhost:3000/img.png')).toBe(true)
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isValidHttpUrl('data:text/html,<script>')).toBe(false)
    expect(isValidHttpUrl('not-a-url')).toBe(false)
  })

  it('parses positive integers safely with max clamp', () => {
    expect(parsePositiveInt(null, 1)).toBe(1)
    expect(parsePositiveInt('abc', 50, 100)).toBe(50)
    expect(parsePositiveInt('-5', 1, 100)).toBe(1)
    expect(parsePositiveInt('0', 1, 100)).toBe(1)
    expect(parsePositiveInt('500', 50, 100)).toBe(100)
    expect(parsePositiveInt('25', 50, 100)).toBe(25)
  })

  it('validates course status', () => {
    expect(validateCourseStatus('published')).toBe('published')
    expect(validateCourseStatus('draft')).toBe('draft')
    expect(validateCourseStatus('archived')).toBeNull()
    expect(validateCourseStatus(undefined)).toBeNull()
  })

  it('normalizes category/teacher ID arrays', () => {
    expect(normalizeIdArray(['a', 'b', 'a', { id: 'c' }, ''])).toEqual(['a', 'b', 'c'])
    expect(normalizeIdArray('not-an-array')).toBeNull()
  })

  it('validates video IDs and URLs safely', () => {
    expect(isSafeVideoIdOrUrl('')).toBe(true)
    expect(isSafeVideoIdOrUrl('dQw4w9WgXcQ')).toBe(true)
    expect(isSafeVideoIdOrUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true)
    expect(isSafeVideoIdOrUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeVideoIdOrUrl('data:text/html,<script>')).toBe(false)
  })

  it('parses JSON bodies safely and rejects non-objects or malformed JSON', async () => {
    const badReq = new Request('http://localhost/test', { method: 'POST', body: '{bad' })
    expect((await parseJsonBody(badReq)).data).toBeNull()

    const arrayReq = new Request('http://localhost/test', { method: 'POST', body: '[1,2]' })
    expect((await parseJsonBody(arrayReq)).data).toBeNull()

    const goodReq = new Request('http://localhost/test', {
      method: 'POST',
      body: JSON.stringify({ title: 'Course' }),
    })
    expect((await parseJsonBody(goodReq)).data).toEqual({ title: 'Course' })
  })

  it('builds grouped subjects from flat lessons', () => {
    const subjects = buildSubjectsFromLessons([
      { id: '1', lessonTitle: 'L1', subjectName: 'Physics' },
      { id: '2', lessonTitle: 'L2', subjectName: 'Physics' },
      { id: '3', lessonTitle: 'L3', subjectName: 'Chemistry' },
    ])
    expect(subjects).toHaveLength(2)
    expect(subjects[0]).toMatchObject({ subjectName: 'Physics', subjectSlug: 'physics' })
    expect(subjects[0].lessons).toHaveLength(2)
    expect(subjects[1]).toMatchObject({ subjectName: 'Chemistry', subjectSlug: 'chemistry' })
  })
})

describe('apiKeyAuth & requireAdminOrApiKey', () => {
  const ORIGINAL_ENV = { ...process.env }

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.LMS_API_KEY = 'super-secret-test-key-12345'
    delete process.env.ALLOWED_MANAGE_ORIGINS
  })

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
  })

  it('authorizes valid x-api-key header', () => {
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      headers: { 'x-api-key': 'super-secret-test-key-12345' },
    })
    expect(validateApiKey(req)).toEqual({ authorized: true })
  })

  it('authorizes valid Authorization Bearer header', () => {
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      headers: { authorization: 'Bearer super-secret-test-key-12345' },
    })
    expect(validateApiKey(req)).toEqual({ authorized: true })
  })

  it('rejects wrong API key even if admin session exists', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: '1', role: 'admin' } })
    const handler = requireAdminOrApiKey(async () => NextResponse.json({ ok: true }))
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      headers: { 'x-api-key': 'wrong-key' },
    })
    const res = await handler(req, {})
    expect(res.status).toBe(401)
    expect(mockGetServerSession).not.toHaveBeenCalled()
  })

  it('returns 401 when no API key and no session', async () => {
    mockGetServerSession.mockResolvedValue(null)
    const handler = requireAdminOrApiKey(async () => NextResponse.json({ ok: true }))
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses')
    const res = await handler(req, {})
    expect(res.status).toBe(401)
  })

  it('returns 403 when authenticated user is not admin', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: '2', role: 'student' } })
    const handler = requireAdminOrApiKey(async () => NextResponse.json({ ok: true }))
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses')
    const res = await handler(req, {})
    expect(res.status).toBe(403)
  })

  it('allows authenticated admin session and sets Cache-Control: no-store', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: '1', role: 'admin' } })
    const handler = requireAdminOrApiKey(async () => NextResponse.json({ success: true }))
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses')
    const res = await handler(req, {})
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })

  it('blocks cross-origin CSRF on cookie-authenticated mutating requests', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: '1', role: 'admin' } })
    const handler = requireAdminOrApiKey(async () => NextResponse.json({ success: true }))
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil-site.example',
      },
    })
    const res = await handler(req, {})
    expect(res.status).toBe(403)
    expect(mockGetServerSession).not.toHaveBeenCalled()
  })

  it('sets CORS headers only for explicitly allowed origins on OPTIONS', () => {
    process.env.ALLOWED_MANAGE_ORIGINS = 'https://admin-app.example'
    const allowedReq = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      method: 'OPTIONS',
      headers: { origin: 'https://admin-app.example' },
    })
    const allowedRes = handleManageOptions(allowedReq)
    expect(allowedRes.status).toBe(204)
    expect(allowedRes.headers.get('Access-Control-Allow-Origin')).toBe('https://admin-app.example')

    const deniedReq = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      method: 'OPTIONS',
      headers: { origin: 'https://untrusted.example' },
    })
    const deniedRes = handleManageOptions(deniedReq)
    expect(deniedRes.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})

describe('manage route handlers — validation & subject sync', () => {
  const ORIGINAL_ENV = { ...process.env }

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.LMS_API_KEY = 'super-secret-test-key-12345'
  })

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV }
  })

  it('returns 400 on malformed JSON in POST /api/v1/manage/courses', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      method: 'POST',
      headers: { 'x-api-key': 'super-secret-test-key-12345', 'content-type': 'application/json' },
      body: '{invalid-json',
    })
    const res = await createCourse(req, {})
    expect(res.status).toBe(400)
  })

  it('falls back cleanly if media.create throws when creating course with external thumbnailUrl', async () => {
    mockPayloadInstance.find
      .mockResolvedValueOnce({ docs: [] }) // slug collision check
      .mockResolvedValueOnce({ docs: [] }) // existing media by externalUrl
      .mockResolvedValueOnce({ docs: [{ id: 'fallback-media-1' }] }) // fallback media
    mockPayloadInstance.create
      .mockRejectedValueOnce(new Error('File is required')) // media.create fails
      .mockResolvedValueOnce({
        id: 'course-1',
        title: 'Test Course',
        slug: 'test-course',
        priceInBDT: 500,
        _status: 'published',
      })

    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses', {
      method: 'POST',
      headers: { 'x-api-key': 'super-secret-test-key-12345', 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Test Course',
        slug: 'test-course',
        price: 500,
        thumbnailUrl: 'https://example.com/thumb.png',
      }),
    })
    const res = await createCourse(req, {})
    expect(res.status).toBe(201)
    expect(mockPayloadInstance.create).toHaveBeenCalledTimes(2)
  })

  it('rejects javascript: URLs in lesson slide/note/video fields', async () => {
    mockPayloadInstance.findByID.mockResolvedValueOnce({
      id: 'course-1',
      title: 'Test Course',
      lessons: [],
    })
    const req = new NextRequest('http://localhost:3000/api/v1/manage/courses/course-1/lessons', {
      method: 'POST',
      headers: { 'x-api-key': 'super-secret-test-key-12345', 'content-type': 'application/json' },
      body: JSON.stringify({
        lessonTitle: 'Lesson 1',
        classSlideUrl: 'javascript:alert(1)',
      }),
    })
    const res = await addLesson(req, { params: Promise.resolve({ id: 'course-1' }) })
    expect(res.status).toBe(400)
    expect(mockPayloadInstance.update).not.toHaveBeenCalled()
  })

  it('syncs subjects alongside lessons on add, reorder, update, and delete', async () => {
    const baseLessons = [
      { id: 'l1', lessonTitle: 'One', subjectName: 'Physics', order: 1 },
      { id: 'l2', lessonTitle: 'Two', subjectName: 'Physics', order: 2 },
    ]
    mockPayloadInstance.findByID.mockResolvedValue({
      id: 'course-1',
      title: 'Test Course',
      lessons: baseLessons,
    })
    mockPayloadInstance.update.mockResolvedValue({
      id: 'course-1',
      lessons: baseLessons,
    })

    // 1. Add
    const addReq = new NextRequest('http://localhost:3000/api/v1/manage/courses/course-1/lessons', {
      method: 'POST',
      headers: { 'x-api-key': 'super-secret-test-key-12345', 'content-type': 'application/json' },
      body: JSON.stringify({ lessonTitle: 'Three', subjectName: 'Math' }),
    })
    const addRes = await addLesson(addReq, { params: Promise.resolve({ id: 'course-1' }) })
    expect(addRes.status).toBe(201)
    expect(mockPayloadInstance.update.mock.calls[0][0].data.subjects).toBeDefined()

    // 2. Reorder
    const reorderReq = new NextRequest('http://localhost:3000/api/v1/manage/courses/course-1/lessons', {
      method: 'PUT',
      headers: { 'x-api-key': 'super-secret-test-key-12345', 'content-type': 'application/json' },
      body: JSON.stringify({ orderedLessonIds: ['l2', 'l1'] }),
    })
    const reorderRes = await reorderLessons(reorderReq, { params: Promise.resolve({ id: 'course-1' }) })
    expect(reorderRes.status).toBe(200)
    expect(mockPayloadInstance.update.mock.calls[1][0].data.subjects[0].lessons[0].id).toBe('l2')

    // 3. Update
    const editReq = new NextRequest('http://localhost:3000/api/v1/manage/courses/course-1/lessons/l1', {
      method: 'PUT',
      headers: { 'x-api-key': 'super-secret-test-key-12345', 'content-type': 'application/json' },
      body: JSON.stringify({ lessonTitle: 'One Updated' }),
    })
    const editRes = await updateLesson(editReq, {
      params: Promise.resolve({ id: 'course-1', lessonId: 'l1' }),
    })
    expect(editRes.status).toBe(200)
    expect(mockPayloadInstance.update.mock.calls[2][0].data.subjects).toBeDefined()

    // 4. Delete
    const delReq = new NextRequest('http://localhost:3000/api/v1/manage/courses/course-1/lessons/l1', {
      method: 'DELETE',
      headers: { 'x-api-key': 'super-secret-test-key-12345' },
    })
    const delRes = await deleteLesson(delReq, {
      params: Promise.resolve({ id: 'course-1', lessonId: 'l1' }),
    })
    expect(delRes.status).toBe(200)
    expect(mockPayloadInstance.update.mock.calls[3][0].data.subjects[0].lessons).toHaveLength(1)
  })
})
