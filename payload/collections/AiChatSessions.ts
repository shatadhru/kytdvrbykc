import type { CollectionConfig } from 'payload'
import adminOnly from '@/payload/access/adminOnly'

export const AiChatSessions: CollectionConfig = {
  slug: 'ai-chat-sessions',
  labels: {
    singular: 'AI Chat Session',
    plural: 'AI Chat Sessions',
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
    delete: ({ req }) => {
      if ((req.user as { role?: string })?.role === 'admin') return true
      if (!req.user) return false
      return { student: { equals: req.user.id } }
    },
  },
  admin: {
    useAsTitle: 'title',
    group: 'LMS',
  },
  fields: [
    {
      name: 'student',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'title',
      type: 'text',
      required: true,
      defaultValue: 'নতুন আলোচনা',
    },
    {
      name: 'utcDay',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'userMessageCount',
      type: 'number',
      defaultValue: 0,
    },
    {
      name: 'isLocked',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      name: 'messages',
      type: 'json',
      defaultValue: [],
    },
  ],
}
