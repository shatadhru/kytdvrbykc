"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import Autoplay from "embla-carousel-autoplay"
import { Card } from "@/components/ui/card"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from "@/components/ui/carousel"
import Image from "next/image"

export interface SlideItem {
  id?: string
  title?: string
  imageUrl: string
  link?: string
}

const DEFAULT_SLIDES: SlideItem[] = [
  {
    id: "default-1",
    title: "UTM Math Cover",
    imageUrl: "https://res.cloudinary.com/dccbp4dpb/image/upload/v1789276947/UTM-math-cover-1536x864_tplfis.webp",
    link: "/courses",
  },
  {
    id: "default-2",
    title: "SSC 27 Chemistry",
    imageUrl: "https://res.cloudinary.com/dccbp4dpb/image/upload/v1774289665/SSC-27-%E0%A6%AC%E0%A7%87%E0%A6%B8%E0%A6%BF%E0%A6%95-%E0%A6%9F%E0%A7%81-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%AE-%E0%A6%95%E0%A7%8B%E0%A6%B0%E0%A7%8D%E0%A6%B8-chemistry_kykgak.webp",
    link: "/courses/course-319",
  },
  {
    id: "default-3",
    title: "SSC 28 Physics",
    imageUrl: "https://res.cloudinary.com/dccbp4dpb/image/upload/v1774289665/SSC-28-%E0%A6%AC%E0%A7%87%E0%A6%B8%E0%A6%BF%E0%A6%95-%E0%A6%9F%E0%A7%81-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%AE-%E0%A6%95%E0%A7%8B%E0%A6%B0%E0%A7%8D%E0%A6%B8-Physics_dm48n5.webp",
    link: "/courses/course-527",
  },
  {
    id: "default-4",
    title: "UTM Academic Special",
    imageUrl: "https://res.cloudinary.com/dccbp4dpb/image/upload/v1789276888/b3690e0c-ab10-4385-9652-dbf2808d401d.png",
    link: "/courses",
  },
  {
    id: "default-5",
    title: "SSC 28 Higher Math",
    imageUrl: "https://res.cloudinary.com/dccbp4dpb/image/upload/v1789276983/SSC-28-%E0%A6%AC%E0%A7%87%E0%A6%B8%E0%A6%BF%E0%A6%95-%E0%A6%9F%E0%A7%81-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%AE-%E0%A6%95%E0%A7%8B%E0%A6%B0%E0%A7%8D%E0%A6%B8-hmath-1536x864_kawxh5.webp",
    link: "/courses/ssc-28-higher-math-basic-to-premium",
  },
]

export function Pattern() {
  const [slides, setSlides] = useState<SlideItem[]>(DEFAULT_SLIDES)

  useEffect(() => {
    let isMounted = true
    fetch("/api/hero-slides")
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data?.slides && Array.isArray(data.slides) && data.slides.length > 0) {
          setSlides(data.slides)
        }
      })
      .catch(() => {})

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <section className="w-full py-2 sm:py-4">
      <Carousel
        plugins={[
          Autoplay({
            delay: 2600,
            stopOnInteraction: false,
          }),
        ]}
        opts={{
          align: "start",
          loop: true,
        }}
        className="w-full"
      >
        <CarouselContent className="-ml-3 sm:-ml-4">
          {slides.map((slide, index) => {
            const rawHref = (slide.link || "/courses").trim()
            const isExternal = /^https?:\/\//i.test(rawHref)
            const safeHref =
              rawHref.startsWith("/") && !rawHref.startsWith("//")
                ? rawHref
                : isExternal
                ? rawHref
                : "/courses"

            const cardContent = (
              <Card className="group relative overflow-hidden rounded-2xl sm:rounded-3xl border border-white/15 bg-card/80 p-0 shadow-md backdrop-blur-xs transition-all duration-300 hover:border-red-500/60 hover:shadow-xl hover:-translate-y-1 cursor-pointer">
                <Image
                  src={slide.imageUrl}
                  alt={slide.title || `Course Slide ${index + 1}`}
                  width={960}
                  height={540}
                  loading={index === 0 ? "eager" : "lazy"}
                  className="aspect-[16/9] h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
              </Card>
            )

            return (
              <CarouselItem
                key={slide.id || slide.imageUrl || index}
                className="basis-full pl-3 sm:basis-1/2 lg:basis-1/2 sm:pl-4"
              >
                {isExternal ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block focus:outline-none"
                  >
                    {cardContent}
                  </a>
                ) : (
                  <Link href={safeHref} className="block focus:outline-none">
                    {cardContent}
                  </Link>
                )}
              </CarouselItem>
            )
          })}
        </CarouselContent>
      </Carousel>
    </section>
  )
}

export default Pattern
