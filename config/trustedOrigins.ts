const rawOrigins = [
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.BETTER_AUTH_URL,
  'https://utmeducation.com',
  'https://www.utmeducation.com',
  'https://delowarsir.io',
  'http://localhost:3000',
].filter((v): v is string => Boolean(v && v.trim()))

export const trustedOrigins: string[] = Array.from(new Set(rawOrigins))
