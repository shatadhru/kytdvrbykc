# SendPulse REST API Integration (No OAuth)

Lightweight, production-ready SendPulse email integration using `SENDPULSE_API_KEY` (`Bearer` token) for password reset OTPs and transactional emails.

## Environment Variables

```env
SENDPULSE_API_KEY=your_sendpulse_api_key
SENDPULSE_API_FROM_EMAIL=devtest@sendpulseemail.com
SENDPULSE_API_FROM_NAME=DelowarSir LMS
SENDPULSE_API_BASE_URL=https://api.sendpulse.com
```

## Usage

```ts
import { verifyAuth, sendEmail } from '@/lib/sendpulse'

await verifyAuth()

await sendEmail({
  to: 'student@example.com',
  subject: 'Password Reset Code',
  html: '<p>Your code is <strong>123456</strong></p>',
  text: 'Your code is 123456',
})
```

## CLI Test

```sh
node scripts/test-sendpulse.mjs recipient@example.com
```

## SendPulse SMTP Test (Demo) Plan Notes

- New accounts start on the **SMTP Test** plan. Its sender `devtest@sendpulseemail.com` is pre-verified and Active out of the box, so a test email can be sent immediately.
- In demo mode, SendPulse overrides the sender to `SP test <devtest@sendpulseemail.com>` and prepends the subject with `"For development purposes only: "` regardless of the `from` or `subject` you pass. This is expected behavior on the Test plan.
- `devtest@sendpulseemail.com` is available **only** on the Test plan and is removed after you verify your own domain and sender. On Free/paid plans, set `SENDPULSE_API_FROM_EMAIL` to your own verified sender; sending from an unverified sender returns **HTTP 422** (`"Sender is not valid"`).
- Test plan quotas (50 emails total, 10 per hour) are handled gracefully via HTTP `429` error messages.
