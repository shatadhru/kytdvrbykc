import React from 'react'
import Header from '@/components/basic/header'
import { Footer } from '@/components/basic/footer'
import Hero from '@/components/Home/Hero'
import { FeaturedCourses } from '@/components/Home/FeaturedCourses'
import Teacher from '@/components/Home/Teacher'
import Learning from '@/components/Home/Learning'
import FreeResourses from '@/components/Home/FreeResourses'
import Faq from '@/components/Home/Faq'
import PuchuAIChat from '@/components/Home/PuchuAIChat'
import { ImagePopupModal } from '@/components/Home/ImagePopupModal'

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />
      <main className="flex-1">
        <Hero />
        <FeaturedCourses />
        <Teacher />
        <Learning />
        <FreeResourses />
        <Faq />
        {/* Floating Movable Puchu AI Chat - strictly on homepage */}
        <PuchuAIChat />
        <ImagePopupModal />
      </main>
      <Footer />
    </div>
  )
}
