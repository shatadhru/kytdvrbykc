import type { CollectionConfig } from 'payload'
import adminOnly from '@/payload/access/adminOnly'

export const CourseRoutines: CollectionConfig = {
  slug: 'course-routines',
  labels: {
    singular: 'Course Routine',
    plural: 'Course Routines',
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'routineType', 'monthLabel', 'isActive', 'updatedAt'],
    group: 'LMS Management',
    description: 'Monthly & permanent course class routines with Bangla schedules and optional images.',
  },
  access: {
    create: adminOnly,
    read: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'title',
          type: 'text',
          required: true,
          label: 'রুটিনের শিরোনাম (Routine Title)',
          admin: {
            width: '50%',
            placeholder: 'যেমন: এসএসসি ২৭ বিজ্ঞান মান্থলি রুটিন',
          },
        },
        {
          name: 'routineType',
          type: 'select',
          required: true,
          defaultValue: 'monthly',
          label: 'রুটিনের ধরন (Routine Type)',
          options: [
            { label: 'মান্থলি রুটিন (Monthly)', value: 'monthly' },
            { label: 'স্থায়ী রুটিন (Permanent)', value: 'permanent' },
          ],
          admin: { width: '25%' },
        },
        {
          name: 'monthLabel',
          type: 'text',
          label: 'মাসের নাম (Month Label)',
          admin: {
            width: '25%',
            placeholder: 'যেমন: ডিসেম্বর ২০২৬',
          },
        },
      ],
    },
    {
      name: 'courses',
      type: 'relationship',
      relationTo: 'products',
      hasMany: true,
      required: true,
      label: 'নির্বাচিত কোর্সসমূহ (Bulk Course Selection)',
      index: true,
    },
    {
      name: 'isActive',
      type: 'checkbox',
      defaultValue: true,
      label: 'রুটিন সক্রিয় আছে (Active)',
    },
    {
      name: 'notes',
      type: 'textarea',
      label: 'বিশেষ নির্দেশনা (Instructions)',
      admin: { rows: 2 },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'routineImage',
          type: 'upload',
          relationTo: 'media',
          label: 'রুটিন ছবি (Optional Routine Image)',
          admin: { width: '50%' },
        },
        {
          name: 'routineImageUrl',
          type: 'text',
          label: 'রুটিন ছবির URL (Cloudinary/Direct)',
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'entries',
      type: 'array',
      label: 'ক্লাস সূচি (Schedule Entries)',
      labels: {
        singular: 'Schedule Entry',
        plural: 'Schedule Entries',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'date',
              type: 'text',
              label: 'তারিখ (YYYY-MM-DD)',
              admin: { width: '20%' },
            },
            {
              name: 'dayBangla',
              type: 'select',
              required: true,
              defaultValue: 'শনিবার',
              label: 'বার (Day in Bangla)',
              options: [
                { label: 'শনিবার', value: 'শনিবার' },
                { label: 'রবিবার', value: 'রবিবার' },
                { label: 'সোমবার', value: 'সোমবার' },
                { label: 'মঙ্গলবার', value: 'মঙ্গলবার' },
                { label: 'বুধবার', value: 'বুধবার' },
                { label: 'বৃহস্পতিবার', value: 'বৃহস্পতিবার' },
                { label: 'শুক্রবার', value: 'শুক্রবার' },
              ],
              admin: { width: '20%' },
            },
            {
              name: 'timeSlot',
              type: 'text',
              required: true,
              label: 'সময় (Time)',
              admin: { width: '25%', placeholder: 'যেমন: বিকাল ৪:০০ - ৫:৩০' },
            },
            {
              name: 'subjectName',
              type: 'text',
              required: true,
              label: 'বিষয় (Subject)',
              admin: { width: '35%', placeholder: 'যেমন: পদার্থবিজ্ঞান' },
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'topic',
              type: 'text',
              label: 'অধ্যায় / টপিক (Topic)',
              admin: { width: '50%', placeholder: 'যেমন: অধ্যায় ৩: বল ও গতি' },
            },
            {
              name: 'teacherName',
              type: 'text',
              label: 'শিক্ষক (Teacher)',
              admin: { width: '25%' },
            },
            {
              name: 'classType',
              type: 'select',
              defaultValue: 'live',
              label: 'ক্লাসের ধরন',
              options: [
                { label: 'লাইভ ক্লাস', value: 'live' },
                { label: 'রেকর্ডেড ক্লাস', value: 'recorded' },
                { label: 'পরীক্ষা / MCQ', value: 'exam' },
                { label: 'রিভিশন / সলভ ক্লাস', value: 'revision' },
              ],
              admin: { width: '25%' },
            },
          ],
        },
      ],
    },
  ],
}
