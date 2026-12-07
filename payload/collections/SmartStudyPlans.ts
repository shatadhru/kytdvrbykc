import type { CollectionConfig } from 'payload'
import adminOnly from '@/payload/access/adminOnly'

export const SmartStudyPlans: CollectionConfig = {
  slug: 'smart-study-plans',
  labels: {
    singular: 'Smart Study Plan',
    plural: 'Smart Study Plans',
  },
  access: {
    create: ({ req }) => Boolean(req.user),
    read: ({ req }) => {
      if ((req.user as { role?: string })?.role === 'admin') return true
      if (!req.user) return false
      return { student: { equals: req.user.id } }
    },
    update: ({ req }) => {
      if ((req.user as { role?: string })?.role === 'admin') return true
      if (!req.user) return false
      return { student: { equals: req.user.id } }
    },
    delete: adminOnly,
  },
  admin: {
    useAsTitle: 'examLabel',
    group: 'LMS',
  },
  fields: [
    { name: 'student', type: 'relationship', relationTo: 'users', required: true, unique: true },
    { name: 'examDate', type: 'text', required: true },
    { name: 'examLabel', type: 'text', defaultValue: 'সম্ভাব্য পরীক্ষা' },
    { name: 'dailyTargetLessons', type: 'number', defaultValue: 2 },
    { name: 'prioritySubject', type: 'text' },
  ],
}
