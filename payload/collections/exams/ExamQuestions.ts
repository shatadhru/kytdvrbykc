import type { CollectionConfig } from 'payload'
import { EXAM_BOARDS, EXAM_SUBJECTS } from '@/lib/exams/constants'

const isStaff = ({ req }: { req: { user?: unknown } }) => {
  const role = (req.user as { role?: string } | undefined)?.role
  return role === 'admin' || role === 'teacher'
}

export const ExamQuestions: CollectionConfig = {
  slug: 'exam-questions',
  labels: {
    singular: 'প্রশ্ন (Exam Question)',
    plural: 'প্রশ্নব্যাংক (Exam Questions)',
  },
  admin: {
    useAsTitle: 'questionText',
    defaultColumns: ['type', 'subject', 'chapterNumber', 'boards', 'year', 'updatedAt'],
    group: 'Exams',
  },
  access: {
    // Students NEVER query this collection directly (keeps correctOption & modelAnswer server-side)
    read: isStaff,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  fields: [
    {
      name: 'type',
      type: 'select',
      required: true,
      defaultValue: 'mcq',
      index: true,
      options: [
        { label: 'MCQ (বহুনির্বাচনি)', value: 'mcq' },
        { label: 'CQ (সৃজনশীল)', value: 'cq' },
      ],
    },
    {
      name: 'classLevel',
      type: 'text',
      defaultValue: 'SSC',
      index: true,
      label: 'শ্রেণি (SSC / HSC / General)',
    },
    {
      name: 'subject',
      type: 'text',
      required: true,
      index: true,
      label: 'বিষয় কোড (Subject Key)',
    },
    {
      name: 'subjectName',
      type: 'text',
      index: true,
      label: 'বিষয়ের নাম (Subject Name)',
    },
    {
      name: 'chapterNumber',
      type: 'number',
      required: true,
      defaultValue: 1,
      index: true,
      label: 'অধ্যায় নম্বর',
    },
    {
      name: 'chapterName',
      type: 'text',
      index: true,
      label: 'অধ্যায়ের নাম',
    },
    {
      name: 'topic',
      type: 'text',
      label: 'টপিক',
    },
    {
      name: 'boards',
      type: 'select',
      hasMany: true,
      index: true,
      label: 'বোর্ডসমূহ',
      options: EXAM_BOARDS.map((b) => ({ label: b.label, value: b.value })),
    },
    {
      name: 'year',
      type: 'number',
      label: 'সাল (Year)',
    },
    {
      name: 'rawSourceTags',
      type: 'text',
      label: 'মূল বোর্ড/স্কুল ট্যাগ',
    },
    {
      name: 'stimulus',
      type: 'textarea',
      label: 'উদ্দীপক (CQ Stimulus / Table)',
    },
    {
      name: 'questionText',
      type: 'textarea',
      required: true,
      label: 'প্রশ্ন (Question Text)',
    },
    {
      name: 'options',
      type: 'group',
      label: 'MCQ বিকল্পসমূহ',
      fields: [
        { name: 'a', type: 'text', label: 'ক (A)' },
        { name: 'b', type: 'text', label: 'খ (B)' },
        { name: 'c', type: 'text', label: 'গ (C)' },
        { name: 'd', type: 'text', label: 'ঘ (D)' },
      ],
    },
    {
      name: 'correctOption',
      type: 'select',
      label: 'সঠিক উত্তর (MCQ)',
      options: [
        { label: 'ক (A)', value: 'a' },
        { label: 'খ (B)', value: 'b' },
        { label: 'গ (C)', value: 'c' },
        { label: 'ঘ (D)', value: 'd' },
      ],
    },
    {
      name: 'explanation',
      type: 'textarea',
      label: 'ব্যাখ্যা / সমাধান',
    },
    {
      name: 'cqParts',
      type: 'array',
      label: 'সৃজনশীল অংশসমূহ (ক, খ, গ, ঘ)',
      fields: [
        { name: 'label', type: 'text', required: true, label: 'অংশ (ক/খ/গ/ঘ)' },
        { name: 'marks', type: 'number', required: true, defaultValue: 1, label: 'নম্বর' },
        { name: 'text', type: 'textarea', required: true, label: 'প্রশ্ন' },
        { name: 'modelAnswer', type: 'textarea', label: 'আদর্শ উত্তর' },
      ],
    },
    {
      name: 'images',
      type: 'array',
      label: 'প্রশ্নের চিত্রসমূহ (Supabase exam-images)',
      fields: [
        { name: 'url', type: 'text', required: true },
        { name: 'caption', type: 'text' },
      ],
    },
    {
      name: 'sourceKey',
      type: 'text',
      unique: true,
      index: true,
      label: 'Import Source Key',
    },
  ],
  timestamps: true,
}
