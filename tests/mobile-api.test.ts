import { describe, it, expect } from 'vitest'
import {
  getMobileCorsHeaders,
  isAllowedMobileOrWebOrigin,
  isValidMobileRedirectUri,
} from '../payload/lib/mobileCors'
import { encryptVideoUrl, decryptVideoHash } from '../payload/utils/videoHash'

describe('Mobile CORS & Origin Allowlist', () => {
  it('allows Tauri, Capacitor, and production web origins', () => {
    expect(isAllowedMobileOrWebOrigin('tauri://localhost')).toBe(true)
    expect(isAllowedMobileOrWebOrigin('http://tauri.localhost')).toBe(true)
    expect(isAllowedMobileOrWebOrigin('https://tauri.localhost')).toBe(true)
    expect(isAllowedMobileOrWebOrigin('capacitor://localhost')).toBe(true)
    expect(isAllowedMobileOrWebOrigin('https://delowarsir.io')).toBe(true)
    expect(isAllowedMobileOrWebOrigin('https://utmeducation.com')).toBe(true)
  })

  it('rejects untrusted origins and returns empty CORS headers', () => {
    expect(isAllowedMobileOrWebOrigin('https://evil.example')).toBe(false)
    const req = new Request('https://delowarsir.io/api/mobile/home', {
      headers: { origin: 'https://evil.example' },
    })
    expect(getMobileCorsHeaders(req)).toEqual({})
  })

  it('returns credentialed CORS headers with set-auth-token exposed for Tauri', () => {
    const req = new Request('https://delowarsir.io/api/mobile/home', {
      headers: { origin: 'tauri://localhost' },
    })
    const headers = getMobileCorsHeaders(req)
    expect(headers['Access-Control-Allow-Origin']).toBe('tauri://localhost')
    expect(headers['Access-Control-Allow-Credentials']).toBe('true')
    expect(headers['Access-Control-Expose-Headers']).toContain('set-auth-token')
  })
})

describe('Mobile OAuth Deep-Link Redirect Guard', () => {
  it('accepts valid delowarsir:// callback URIs', () => {
    expect(isValidMobileRedirectUri('delowarsir://auth/callback')).toBe(true)
  })

  it('rejects open-redirect and non-delowarsir schemes', () => {
    expect(isValidMobileRedirectUri('https://evil.com/steal')).toBe(false)
    expect(isValidMobileRedirectUri('javascript:alert(1)')).toBe(false)
    expect(isValidMobileRedirectUri('delowarsir://auth/callback?evil=1')).toBe(false)
    expect(isValidMobileRedirectUri('')).toBe(false)
  })
})

describe('Video Token Encryption & User Binding', () => {
  it('encrypts and decrypts for the bound user and class', () => {
    const token = encryptVideoUrl('https://youtu.be/dQw4w9WgXcQ', {
      userId: 'user-123',
      classId: 'lesson-456',
    })
    const ok = decryptVideoHash(token, {
      currentUserId: 'user-123',
      classId: 'lesson-456',
    })
    expect(ok).toEqual({ success: true, url: 'https://youtu.be/dQw4w9WgXcQ' })
  })

  it('blocks token sharing to a different user', () => {
    const token = encryptVideoUrl('https://youtu.be/dQw4w9WgXcQ', {
      userId: 'user-123',
      classId: 'lesson-456',
    })
    const denied = decryptVideoHash(token, {
      currentUserId: 'user-999',
      classId: 'lesson-456',
    })
    expect(denied.success).toBe(false)
  })
})
