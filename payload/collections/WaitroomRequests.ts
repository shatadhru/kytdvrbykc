import type { CollectionConfig } from 'payload'
import adminOnly from '@/payload/access/adminOnly'

export const WaitroomRequests: CollectionConfig = {
  slug: 'waitroom-requests',
  labels: {
    singular: 'Waitroom Request',
    plural: 'Waitroom Requests',
  },
  access: {
    create: ({ req }) => Boolean(req.user),
    read: ({ req }) => {
      if ((req.user as { role?: string })?.role === 'admin') return true
      if (!req.user) return false
      return { student: { equals: req.user.id } }
    },
    update: adminOnly,
    delete: adminOnly,
  },
  admin: {
    useAsTitle: 'requestType',
    group: 'LMS',
  },
  fields: [
    { name: 'student', type: 'relationship', relationTo: 'users', required: true },
    { name: 'course', type: 'relationship', relationTo: 'products', required: true },
    {
      name: 'requestType',
      type: 'select',
      required: true,
      options: [
        { label: 'Facebook Group Join', value: 'facebook_group' },
        { label: 'Material Delivery Address', value: 'delivery_address' },
      ],
    },
    { name: 'facebookName', type: 'text' },
    { name: 'facebookProfileUrl', type: 'text' },
    { name: 'verificationCode', type: 'text' },
    { name: 'division', type: 'text' },
    { name: 'district', type: 'text' },
    { name: 'upazila', type: 'text' },
    { name: 'unionOrArea', type: 'text' },
    { name: 'postOffice', type: 'text' },
    { name: 'houseRoad', type: 'text' },
    { name: 'landmark', type: 'text' },
    { name: 'fullAddress', type: 'textarea' },
    { name: 'phone', type: 'text' },
    { name: 'altPhone', type: 'text' },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Approved', value: 'approved' },
        { label: 'Rejected', value: 'rejected' },
      ],
    },
    { name: 'adminNote', type: 'text' },
  ],
}
