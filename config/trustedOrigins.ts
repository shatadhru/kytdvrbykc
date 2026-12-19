const rawOrigins = [
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.BETTER_AUTH_URL,
  'https://utmeducation.com',
  'https://www.utmeducation.com',
  'https://delowarsir.io',
  'https://www.delowarsir.io',
  'http://localhost:3000',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'capacitor://localhost',
].filter((v): v is string => Boolean(v && v.trim()))

export const trustedOrigins: string[] = Array.from(new Set(rawOrigins))
