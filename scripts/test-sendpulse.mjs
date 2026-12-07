#!/usr/bin/env node
/**
 * CLI test script for SendPulse REST API (no OAuth).
 * Usage: node scripts/test-sendpulse.mjs recipient@example.com
 */
import fs from 'fs'
import path from 'path'

// Load .env if present
const envPath = path.resolve(process.cwd(), '.env')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
    }
  }
}

const apiKey = process.env.SENDPULSE_API_KEY?.trim()
const baseUrl = (process.env.SENDPULSE_API_BASE_URL?.trim() || 'https://api.sendpulse.com').replace(/\/$/, '')
const fromEmail = process.env.SENDPULSE_API_FROM_EMAIL?.trim() || 'devtest@sendpulseemail.com'
const fromName = process.env.SENDPULSE_API_FROM_NAME?.trim() || 'DelowarSir LMS'
const toEmail = process.argv[2]?.trim()

if (!apiKey) {
  console.error('❌ SENDPULSE_API_KEY is missing in environment.')
  process.exit(1)
}

async function main() {
  console.log('1) Verifying SendPulse auth (GET /user/info)...')
  const infoRes = await fetch(`${baseUrl}/user/info`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  })
  const infoText = await infoRes.text()
  if (!infoRes.ok) {
    console.error(`❌ verifyAuth failed (HTTP ${infoRes.status}):`, infoText)
    process.exit(1)
  }
  console.log('✅ verifyAuth OK:', infoText.slice(0, 200))

  if (!toEmail) {
    console.log('ℹ️ Pass a recipient email as argument to send a test email: node scripts/test-sendpulse.mjs you@example.com')
    return
  }

  console.log(`2) Sending test email to ${toEmail} from ${fromEmail}...`)
  const sendRes = await fetch(`${baseUrl}/smtp/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: {
        subject: 'SendPulse Test Email',
        html: '<p>Hello from DelowarSir LMS SendPulse integration.</p>',
        text: 'Hello from DelowarSir LMS SendPulse integration.',
        from: { email: fromEmail, name: fromName },
        to: [{ email: toEmail }],
      },
    }),
  })
  const sendText = await sendRes.text()
  if (!sendRes.ok) {
    console.error(`❌ sendEmail failed (HTTP ${sendRes.status}):`, sendText)
    process.exit(1)
  }
  console.log('✅ sendEmail OK:', sendText)
}

main().catch((err) => {
  console.error('❌ Error:', err.message)
  process.exit(1)
})
