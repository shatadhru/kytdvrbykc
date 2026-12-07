import type { CollectionConfig } from 'payload'
import { adminOnly } from '../access/adminOnly'

export const AnalyticsDaily: CollectionConfig = {
  slug: 'analytics-daily',
  labels: {
    singular: 'Daily Revenue Stat',
    plural: 'Daily Revenue Stats',
  },
  admin: {
    group: 'Analytics',
    hidden: true,
    defaultColumns: ['dateKey', 'netRevenue', 'orderCount', 'coursesSold'],
  },
  access: {
    read: adminOnly,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    {
      name: 'dateKey',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'year',
      type: 'number',
      required: true,
      index: true,
    },
    {
      name: 'month',
      type: 'number',
      required: true,
      index: true,
    },
    {
      name: 'day',
      type: 'number',
      required: true,
    },
    {
      name: 'grossRevenue',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
    {
      name: 'refundAmount',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
    {
      name: 'netRevenue',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
    {
      name: 'orderCount',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
    {
      name: 'coursesSold',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
  ],
}
