import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { SiteSettings } from './globals/SiteSettings'
import { AISettings } from './globals/AISettings'
import { payloadPlugins } from './plugins';
import { payloadEmailAdapter } from '@/utils/sendEmail/payloadAdapter'
import { customAdminViews, generateAdminGlobals } from '@/config/adminCustomComponents'
import { brandThemeConfig } from '@/config/brandTheme'
import { Categories } from './collections/ecommerch/Categories'
import { Subjects } from './collections/ecommerch/Subjects'
import { Banners } from './collections/Banners'
import { CookieConsent } from './globals/CookieConsent'
import { Reviews } from './collections/ecommerch/Reviews'
import { Coupons } from './collections/ecommerch/Coupons'
import { Posts } from './collections/blog/Posts'
import { BlogCategories } from './collections/blog/Categories'
import { BlogTags } from './collections/blog/Tags'
import { Newsletter } from './collections/Newsletter'
import { Teachers } from './collections/Teachers'
import { Coordinators } from './collections/Coordinators'
import { Enrollments } from './collections/Enrollments'
import { LessonComments } from './collections/LessonComments'
import { ExamSubmissions } from './collections/ExamSubmissions'
import { LessonReports } from './collections/LessonReports'
import { HeroSlides } from './collections/HeroSlides'
import { Resources } from './collections/Resources'
import { Faqs } from './collections/Faqs'
import { AnalyticsEvents } from './collections/AnalyticsEvents'
import { AnalyticsDaily } from './collections/AnalyticsDaily'
import { WaitroomRequests } from './collections/WaitroomRequests'
import { SmartStudyPlans } from './collections/SmartStudyPlans'
import { AiChatSessions } from './collections/AiChatSessions'
import { CourseRoutines } from './collections/CourseRoutines'
import { ExamQuestions } from './collections/exams/ExamQuestions'
import { Exams } from './collections/exams/Exams'
import { ExamAttempts } from './collections/exams/ExamAttempts'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// Dynamically generate views object for Payload CMS Admin from the config array
const customViewsRecord = customAdminViews.reduce((acc, view) => {
  acc[view.id] = {
    Component: view.componentPath,
    path: view.path,
    exact: view.exact ?? true,
  }
  return acc
}, {} as Record<string, { Component: string; path: `/${string}`; exact: boolean }>)

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: {
      icons: [
        {
          rel: 'icon',
          url: brandThemeConfig.icon.light,
        },
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      graphics: {
        Logo: './admin/components/AdminLogo#AdminLogo',
        Icon: './admin/components/AdminIcon#AdminIcon',
      },
      views: {
        ...customViewsRecord,
      },
      afterNavLinks: [
        './admin/components/CustomAdminNavLinks#CustomAdminNavLinks',
      ],
    },
  },
  collections: [
    Users,
    Media,
    Categories,
    Subjects,
    Teachers,
    Coordinators,
    Banners,
    Reviews,
    Coupons,
    Posts,
    BlogCategories,
    Newsletter,
    BlogTags,
    Enrollments,
    LessonComments,
    ExamSubmissions,
    LessonReports,
    HeroSlides,
    Resources,
    Faqs,
    AnalyticsEvents,
    AnalyticsDaily,
    WaitroomRequests,
    SmartStudyPlans,
    AiChatSessions,
    CourseRoutines,
    ExamQuestions,
    Exams,
    ExamAttempts,
  ],
  globals: [SiteSettings, AISettings, CookieConsent, ...generateAdminGlobals()],
  graphQL: {
    disablePlaygroundInProduction: true,
  },
  editor: lexicalEditor(),
  email: payloadEmailAdapter(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: mongooseAdapter({
    url:
      process.env.DATABASE_URL ||
      process.env.DATABASE_URI ||
      process.env.MONGODB_URI ||
      'mongodb://127.0.0.1:27017/nextload',
  }),
  sharp,
  plugins: payloadPlugins,
})
