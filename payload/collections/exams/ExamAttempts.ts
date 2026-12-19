import type { CollectionConfig } from 'payload'

const isStaff = ({ req }: { req: { user?: unknown } }) => {
  const role = (req.user as { role?: string } | undefined)?.role
  return role === 'admin' || role === 'teacher'
}

export const ExamAttempts: CollectionConfig = {
  slug: 'exam-attempts',
  labels: {
    singular: 'পরীক্ষার খাতা (Exam Attempt)',
    plural: 'পরীক্ষার খাতাসমূহ (Exam Attempts)',
  },
  admin: {
    useAsTitle: 'studentName',
    defaultColumns: ['studentName', 'exam', 'status', 'mcqScore', 'cqScore', 'totalScore', 'submittedAt'],
    group: 'Exams',
  },
  access: {
    read: ({ req }) => {
      if (!req.user) return false
      const role = (req.user as { role?: string }).role
      if (role === 'admin' || role === 'teacher') return true
      return { student: { equals: req.user.id } }
    },
    create: isStaff,
    update: isStaff,
    delete: ({ req }) => (req.user as { role?: string } | undefined)?.role === 'admin',
  },
  fields: [
    {
      // Database-enforced unique one-attempt constraint: `${examId}:${studentId}`
      name: 'attemptKey',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'exam',
      type: 'relationship',
      relationTo: 'exams' as any,
      required: true,
      index: true,
    },
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'studentName',
      type: 'text',
      required: true,
    },
    {
      name: 'studentEmail',
      type: 'text',
    },
    {
      name: 'startedAt',
      type: 'date',
      required: true,
    },
    {
      name: 'deadlineAt',
      type: 'date',
      required: true,
    },
    {
      name: 'submittedAt',
      type: 'date',
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'in_progress',
      index: true,
      options: [
        { label: 'চলমান (In Progress)', value: 'in_progress' },
        { label: 'সাবমিট হয়েছে (Pending CQ Review)', value: 'submitted' },
        { label: 'সময় শেষ (Expired)', value: 'expired' },
        { label: 'মূল্যায়িত (Graded)', value: 'graded' },
      ],
    },
    {
      name: 'answers',
      type: 'json',
      defaultValue: [],
    },
    {
      name: 'answerSheets',
      type: 'json',
      defaultValue: [],
    },
    { name: 'mcqTotal', type: 'number', defaultValue: 0 },
    { name: 'mcqCorrect', type: 'number', defaultValue: 0 },
    { name: 'mcqWrong', type: 'number', defaultValue: 0 },
    { name: 'mcqScore', type: 'number', defaultValue: 0 },
    { name: 'cqTotalMarks', type: 'number', defaultValue: 0 },
    { name: 'cqScore', type: 'number', defaultValue: 0 },
    { name: 'totalScore', type: 'number', defaultValue: 0 },
    { name: 'maxScore', type: 'number', defaultValue: 0 },
    { name: 'percentage', type: 'number', defaultValue: 0 },
    { name: 'passed', type: 'checkbox', defaultValue: false },
    {
      name: 'cqMarks',
      type: 'json',
      defaultValue: [],
    },
    {
      name: 'feedback',
      type: 'textarea',
      label: 'শিক্ষকের মন্তব্য (Feedback)',
    },
    {
      name: 'gradedBy',
      type: 'relationship',
      relationTo: 'users',
    },
    {
      name: 'gradedAt',
      type: 'date',
    },
  ],
  timestamps: true,
}
