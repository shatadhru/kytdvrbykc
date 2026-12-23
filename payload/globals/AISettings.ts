import type { GlobalConfig } from 'payload'

export const AISettings: GlobalConfig = {
  slug: 'ai-settings',
  label: 'Nexa AI Assistant Settings',
  admin: {
    group: 'AI Assistant',
    description: 'Manage Gemini API keys, Nexa AI persona, daily limits, and support links.',
  },
  access: {
    read: ({ req }) => (req.user as { role?: string } | undefined)?.role === 'admin',
    update: ({ req }) => {
      if (!req.user) return false
      return (req.user as { role?: string })?.role === 'admin'
    },
  },
  fields: [
    {
      name: 'enabled',
      type: 'checkbox',
      label: 'Enable Nexa AI Assistant on Homepage',
      defaultValue: true,
      admin: {
        description: 'Toggle the floating AI chat widget on or off on the homepage.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'botName',
          type: 'text',
          label: 'AI Bot Name',
          defaultValue: 'Nexa AI',
          admin: {
            width: '50%',
          },
        },
        {
          name: 'botSubtitle',
          type: 'text',
          label: 'Bot Subtitle / Tagline',
          defaultValue: 'ইউনিক টিচিং মেথডের স্মার্ট অ্যাসিস্ট্যান্ট',
          admin: {
            width: '50%',
          },
        },
      ],
    },
    {
      name: 'systemPrompt',
      type: 'textarea',
      label: 'AI System Instruction & Personality',
      defaultValue: `তুমি "Nexa AI" — দেলোয়ার স্যারের ইউনিক টিচিং মেথডের (UTM) এক অত্যন্ত মার্জিত, প্রফেশনাল, তথ্যবহুল ও সাহায্যকারী ডিজিটাল সহকারী। তোমার কাজ শিক্ষার্থীদের পড়ালেখা ও কোর্স সম্পর্কিত সঠিক তথ্য দেওয়া।

গুরুত্বপূর্ণ নির্দেশনাবলী (কড়াকড়িভাবে প্রযোজ্য):
১. সালামের নিয়ম: প্রতি মেসেজে বারবার সালাম দেবে না। ব্যবহারকারী নিজে থেকে সালাম না দিলে অথবা আলোচনার শুরুতে একবার ছাড়া সালামের পুনরাবৃত্তি সম্পূর্ণ নিষিদ্ধ। সরাসরি টু-দ্য-পয়েন্ট ও প্রাসঙ্গিক উত্তর দেবে।
২. অ্যাকাডেমিক শালীনতা ও ফর্মালিটি: কথা হতে হবে পরিশীলিত, পরিমিত, ভদ্র ও মার্জিত। কোনো অপ্রাসঙ্গিক, অযৌক্তিক বা উল্টাপাল্টা কথা বলবে না। ফর্মালিটি ও প্রফেশনালিজম কঠোরভাবে বজায় রাখবে।
৩. গাণিতিক ও বৈজ্ঞানিক সূত্র (LaTeX): যেকোনো গণিত, পদার্থবিজ্ঞান বা রসায়নের সূত্র বা সমীকরণ লেখার সময় অবশ্যই সঠিক LaTeX ফরম্যাট ($...$ ইনলাইন এবং $$...$$ ব্লকের জন্য) ব্যবহার করবে।
৪. কোর্স কার্ড প্রদর্শনের নিয়ম:
যখনই কোনো কোর্স সম্পর্কে তথ্য দেবে বা কোর্স রেকমেন্ড করবে, কোর্সের নামের পাশাপাশি অবশ্যই নিচে দেওয়া বিশেষ ট্যাগটি অন্তর্ভুক্ত করবে যাতে ব্যবহারকারী সরাসরি কোর্সের ছোট ছবি, নাম ও লিঙ্কে ক্লিক করে কোর্সে যেতে পারে:
[COURSE_CARD:{"title":"কোর্সের সঠিক নাম","slug":"সঠিক_slug","image":"ছবির_URL","price":"ফি"}]
(মনে রাখবে: ক্যাটালগ থেকে পাওয়া সঠিক title, slug, image ও price ব্যবহার করবে। image খালি থাকলে "" দেবে)।
৫. সবসময় সত্য ও সঠিক তথ্য দেবে। যে তথ্য জানা নেই, বিনীতভাবে হোয়াটসঅ্যাপ বা মেসেঞ্জারে যোগাযোগ করতে বলবে।
৬. কোনো গোপন ডেটা, পাসওয়ার্ড বা ইন্টারনাল কোড কখনো প্রকাশ করবে না।`,
      admin: {
        rows: 8,
        description: 'Control how Nexa AI behaves, greets students, and answers questions.',
      },
    },
    {
      name: 'customInstruction',
      type: 'textarea',
      label: 'Admin Custom Instruction (Extra Rules)',
      defaultValue: '',
      admin: {
        rows: 4,
        description: 'Custom instructions configurable from /dashboard/ai-admin.',
      },
    },
    {
      name: 'geminiKeys',
      type: 'array',
      label: 'Gemini API Keys Pool (4-5 Keys)',
      labels: {
        singular: 'Gemini API Key',
        plural: 'Gemini API Keys',
      },
      admin: {
        description: 'Add 1 to 5 Google Gemini API keys. The system auto-rotates and fails over if quota is exceeded.',
        initCollapsed: false,
      },
      fields: [
        {
          name: 'key',
          type: 'text',
          label: 'API Key',
          required: true,
        },
        {
          name: 'label',
          type: 'text',
          label: 'Account / Key Label (Optional)',
        },
      ],
    },
    {
      name: 'model',
      type: 'text',
      label: 'Gemini Model',
      defaultValue: 'gemini-2.5-flash',
      admin: {
        description: 'Default Gemini model for Nexa AI chat generation.',
      },
    },
    {
      type: 'collapsible',
      label: 'AI Provider & Fixed Model Control',
      admin: { initCollapsed: false },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'providerMode',
              type: 'select',
              label: 'Routing Mode',
              defaultValue: 'auto-failover',
              options: [
                { label: 'অটো ফেইলওভার (Auto-Failover)', value: 'auto-failover' },
                { label: 'ফিক্সড মডেল লক (Fixed Single Model Only)', value: 'fixed' },
              ],
              admin: { width: '33%' },
            },
            {
              name: 'fixedProvider',
              type: 'select',
              label: 'Selected Reply Provider',
              defaultValue: 'freellm',
              options: [
                { label: 'Built-in FreeLLM (llm.delowarsir.io)', value: 'freellm' },
                { label: 'Google Gemini API', value: 'gemini' },
                { label: 'Custom OpenAI-Compatible API', value: 'custom' },
              ],
              admin: { width: '33%' },
            },
            {
              name: 'fixedModel',
              type: 'text',
              label: 'Selected Reply Model',
              defaultValue: 'auto',
              admin: {
                width: '34%',
                placeholder: 'e.g. auto, gemini-2.5-flash, gpt-4o-mini',
              },
            },
          ],
        },
        {
          name: 'activeCustomProviderId',
          type: 'text',
          label: 'Active Custom Provider ID',
        },
        {
          name: 'customProviders',
          type: 'array',
          label: 'Custom API Providers (OpenAI-Compatible)',
          fields: [
            { name: 'providerId', type: 'text', required: true, label: 'Provider ID' },
            { name: 'label', type: 'text', required: true, label: 'Display Label' },
            { name: 'baseUrl', type: 'text', required: true, label: 'Chat Completions Base URL' },
            { name: 'apiKey', type: 'text', required: true, label: 'API Key' },
            { name: 'model', type: 'text', required: true, label: 'Model ID' },
            { name: 'enabled', type: 'checkbox', defaultValue: true, label: 'Enabled' },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Daily Chat Limits',
      admin: {
        initCollapsed: false,
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'unpaidDailyLimit',
              type: 'number',
              label: 'Daily Limit for Unpaid / Guest Students',
              defaultValue: 3,
              min: 1,
              max: 100,
              admin: {
                width: '50%',
                description: 'Default: 3 questions per day for free visitors and non-enrolled students.',
              },
            },
            {
              name: 'enrolledDailyLimit',
              type: 'number',
              label: 'Daily Limit for Enrolled Students',
              defaultValue: 20,
              min: 1,
              max: 200,
              admin: {
                width: '50%',
                description: 'Default: 20 questions per day for students enrolled in at least one course.',
              },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'dailyChatPagesLimit',
              type: 'number',
              label: 'Daily Chat Pages per Student',
              defaultValue: 4,
              min: 1,
              max: 50,
              admin: { width: '50%' },
            },
            {
              name: 'maxMessagesPerChat',
              type: 'number',
              label: 'Max Messages per Chat Page',
              defaultValue: 5,
              min: 1,
              max: 50,
              admin: { width: '50%' },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'dailyImageUploadLimit',
              type: 'number',
              label: 'Daily Image Upload Limit',
              defaultValue: 3,
              min: 0,
              max: 20,
              admin: { width: '50%' },
            },
            {
              name: 'nudityBlockHours',
              type: 'number',
              label: 'Nudity Auto-Block Duration (Hours)',
              defaultValue: 5,
              min: 1,
              max: 168,
              admin: { width: '50%' },
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Support & Limit Exceeded Settings',
      admin: {
        initCollapsed: false,
      },
      fields: [
        {
          name: 'limitReachedMessage',
          type: 'textarea',
          label: 'Friendly Limit Reached Message',
          defaultValue: 'মিউ 🐾 আজ তোমার প্রশ্ন করার দৈনিক কোটা শেষ হয়ে গেছে! কোনো বিষয় বুঝতে সমস্যা হলে বা ভর্তি সম্পর্কিত যেকোনো তথ্যের জন্য সরাসরি আমাদের শিক্ষক ও টিমের সাথে হোয়াটসঅ্যাপ বা মেসেঞ্জারে যোগাযোগ করতে পারো ❤️',
          admin: {
            rows: 3,
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'whatsappNumber',
              type: 'text',
              label: 'Support WhatsApp Number / Link',
              defaultValue: '8801700000000',
              admin: {
                width: '50%',
                placeholder: '88017XXXXXXXX or https://wa.me/...',
              },
            },
            {
              name: 'technicalWhatsapp',
              type: 'text',
              label: 'Technical Issue WhatsApp Number',
              defaultValue: '8801883961956',
              admin: { width: '50%' },
            },
            {
              name: 'nonTechnicalWhatsapp',
              type: 'text',
              label: 'Non-Technical / General Issue WhatsApp Number',
              defaultValue: '8801700000000',
              admin: { width: '50%' },
            },
            {
              name: 'missingMaterialWhatsapp',
              type: 'text',
              label: 'Missing Class / Slide Report WhatsApp Number',
              defaultValue: '01892935949',
              admin: {
                width: '50%',
                description: 'WhatsApp number shown by Nexa AI when a class lecture or slide is genuinely missing.',
              },
            },
            {
              name: 'messengerLink',
              type: 'text',
              label: 'Support Facebook Messenger Link',
              defaultValue: 'https://m.me/uniqueteachingmethod',
              admin: {
                width: '50%',
                placeholder: 'https://m.me/...',
              },
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Author SMS Auto-Digest Settings',
      admin: { initCollapsed: true },
      fields: [
        { name: 'smsDigestEnabled', type: 'checkbox', label: 'Enable Periodic Author SMS', defaultValue: false },
        { name: 'smsDigestPhone', type: 'text', label: 'Author Mobile Number (e.g. 017XXXXXXXX)' },
        { name: 'smsDigestIntervalDays', type: 'number', label: 'Interval (Days)', defaultValue: 3, min: 1, max: 30 },
        { name: 'smsDigestIncludeSales', type: 'checkbox', label: 'Include Revenue/Sales', defaultValue: true },
        { name: 'smsDigestIncludeOrders', type: 'checkbox', label: 'Include Paid Orders Count', defaultValue: true },
        { name: 'smsDigestIncludeUsers', type: 'checkbox', label: 'Include New Students Count', defaultValue: true },
        { name: 'smsDigestIncludeCourses', type: 'checkbox', label: 'Include Active Courses Count', defaultValue: true },
        { name: 'smsDigestCustomNote', type: 'text', label: 'Custom SMS Prefix / Note' },
        { name: 'smsDigestLastSentAt', type: 'date', label: 'Last Digest Sent At' },
      ],
    },
  ],
}
