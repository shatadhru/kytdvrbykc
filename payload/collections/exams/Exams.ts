import type { CollectionConfig } from 'payload'
import { ALL_BOARD_CODES, EXAM_BOARDS, EXAM_SUBJECTS } from '@/lib/exams/constants'

const isStaff = ({ req }: { req: { user?: unknown } }) => {
  const role = (req.user as { role?: string } | undefined)?.role
  return role === 'admin' || role === 'teacher'
}

export const Exams: CollectionConfig = {
  slug: 'exams',
  labels: {
    singular: 'পরীক্ষা (Exam)',
    plural: 'পরীক্ষাসমূহ (Exams)',
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'kind', 'subject', 'durationMinutes', 'status', 'startAt'],
    group: 'Exams',
  },
  access: {
    read: ({ req }) => {
      if (!req.user) return false
      const role = (req.user as { role?: string }).role
      if (role === 'admin' || role === 'teacher') return true
      return { status: { equals: 'published' } }
    },
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'পরীক্ষার শিরোনাম',
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'নির্দেশনা / বিবরণ',
    },
    {
      name: 'kind',
      type: 'select',
      required: true,
      defaultValue: 'daily',
      index: true,
      label: 'পরীক্ষার ধরন',
      options: [
        { label: 'ডেইলি এক্সাম (Daily Exam)', value: 'daily' },
        { label: 'অধ্যায়ভিত্তিক (Chapter Test)', value: 'chapter' },
        { label: 'মডেল টেস্ট (Model Test)', value: 'model' },
        { label: 'কাস্টম (Custom)', value: 'custom' },
      ],
    },
    {
      name: 'subject',
      type: 'text',
      index: true,
      label: 'বিষয় (Subject Slug)',
      defaultValue: 'chemistry',
    },
    {
      name: 'subjectName',
      type: 'text',
      label: 'বিষয়ের নাম (Display Name)',
    },
    {
      name: 'ownerStudent',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      label: 'ব্যক্তিগত প্র্যাকটিস শিক্ষার্থী (Self-Practice Owner)',
      admin: {
        description: 'শিক্ষার্থী নিজে অধ্যায়ভিত্তিক প্র্যাকটিস এক্সাম তৈরি করলে এটি শুধু তার জন্য প্রদর্শিত হবে।',
      },
    },
    {
      name: 'chapterNumber',
      type: 'number',
      label: 'অধ্যায় (ঐচ্ছিক)',
    },
    {
      name: 'questions',
      type: 'relationship',
      relationTo: 'exam-questions' as any,
      hasMany: true,
      required: true,
      label: 'নির্বাচিত প্রশ্নসমূহ',
    },
    {
      name: 'boardsFilterDefault',
      type: 'select',
      hasMany: true,
      defaultValue: ALL_BOARD_CODES,
      label: 'ডিফল্ট বোর্ডসমূহ',
      options: EXAM_BOARDS.map((b) => ({ label: b.label, value: b.value })),
    },
    {
      name: 'durationMinutes',
      type: 'number',
      required: true,
      defaultValue: 30,
      min: 1,
      max: 300,
      label: 'সময়সীমা (মিনিট)',
    },
    {
      name: 'startAt',
      type: 'date',
      index: true,
      label: 'শুরুর সময় (ঐচ্ছিক)',
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'endAt',
      type: 'date',
      index: true,
      label: 'শেষ হওয়ার সময় (ঐচ্ছিক)',
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'marksPerMcq',
      type: 'number',
      defaultValue: 1,
      min: 0.25,
      label: 'প্রতি MCQ নম্বর',
    },
    {
      name: 'negativeMarking',
      type: 'number',
      defaultValue: 0,
      min: 0,
      label: 'নেগেটিভ মার্কিং (ভুল উত্তরে)',
    },
    {
      name: 'passPercentage',
      type: 'number',
      defaultValue: 40,
      min: 1,
      max: 100,
      label: 'পাস নম্বর (%)',
    },
    {
      name: 'lockMode',
      type: 'select',
      required: true,
      defaultValue: 'per-question',
      label: 'উত্তর লক নিয়ম',
      options: [
        { label: 'প্রতিটি প্রশ্নে প্রথম উত্তরই লক (Strict)', value: 'per-question' },
        { label: 'সাবমিট করার পর লক (On Submit)', value: 'on-submit' },
      ],
    },
    {
      name: 'allowTypedCq',
      type: 'checkbox',
      defaultValue: true,
      label: 'CQ টাইপ করে উত্তর দেওয়ার সুযোগ',
    },
    {
      name: 'allowAnswerSheetUpload',
      type: 'checkbox',
      defaultValue: true,
      label: 'CQ উত্তরপত্র ছবি/PDF আপলোডের সুযোগ',
    },
    {
      name: 'requiresEnrollment',
      type: 'checkbox',
      defaultValue: false,
      label: 'শুধুমাত্র পেইড/এনরোল্ড শিক্ষার্থীদের জন্য',
    },
    {
      name: 'showResult',
      type: 'select',
      defaultValue: 'immediate',
      label: 'ফলাফল প্রদর্শন',
      options: [
        { label: 'সাবমিটের সাথে সাথে', value: 'immediate' },
        { label: 'পরীক্ষার সময় শেষ হওয়ার পর', value: 'after-end' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      label: 'স্ট্যাটাস',
      options: [
        { label: 'ড্রাফট (Draft)', value: 'draft' },
        { label: 'প্রকাশিত (Published)', value: 'published' },
      ],
    },
    {
      name: 'createdBy',
      type: 'relationship',
      relationTo: 'users',
      label: 'তৈরিকারী',
    },
  ],
  timestamps: true,
}
