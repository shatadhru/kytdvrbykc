import type { CollectionConfig } from 'payload'
import { adminOnly } from '../access/adminOnly'

export const AnalyticsEvents: CollectionConfig = {
  slug: 'analytics-events',
  labels: {
    singular: 'Analytics Event',
    plural: 'Analytics Events',
  },
  admin: {
    group: 'Analytics',
    hidden: true,
    defaultColumns: ['eventType', 'course', 'dateKey', 'createdAt'],
  },
  access: {
    read: adminOnly,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    {
      name: 'eventType',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Course View', value: 'course_view' },
        { label: 'Add to Cart', value: 'add_to_cart' },
      ],
    },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'products',
      required: true,
      index: true,
    },
    {
      name: 'visitorHash',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: false,
    },
    {
      name: 'dateKey',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'dedupeKey',
      type: 'text',
      required: false,
      index: true,
    },
  ],
}
