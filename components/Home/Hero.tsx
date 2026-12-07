
import GhostFibers from './GhostFibers'
import { Pattern } from './c-carousel-5'
import { HeroActions } from './HeroActions'
import { Button } from '@/components/ui/button'

const WHATSAPP_SUPPORT_URL =
  'https://wa.me/8801883961956?text=' +
  encodeURIComponent('আসসালামু আলাইকুম! আমি ইউনিক টিচিং মেথডের কোর্স সম্পর্কে জানতে চাই।')

function Hero() {
  return (
    <section className="relative h-[680px] overflow-hidden sm:h-[800px]">
      {/* Background */}
      <div className="absolute inset-0">
        <GhostFibers
          lineColor="#FF0201"
          glowColor="#6366F1"
          speed={0.2}
          scale={2}
          rotation={-90}
          rotationSpeed={0.25}
          layers={2}
          waveAmplitude={0.015}
          waveFrequency={3.7}
          waveSpeed={0.2}
          layerSpeed={0.08}
          twist={0.1}
          twistFrequency={5}
          twistSpeed={1.2}
          lineFrequency={5}
          lineSpacing={2}
          lineSharpness={16}
          glowFalloff={10}
          glowIntensity={0.65}
          brightness={2}
          blueBoost={1.25}
          vignette={0.8}
          grain={0.05}
          dpr={1}
          lightMode={false}
          fps={60}
          paused={false}
        />
      </div>

      {/* Content */}
      <div className="absolute inset-0 z-10 flex items-center justify-center px-5 sm:px-6">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-4 flex justify-center">
            <div className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs sm:text-sm font-semibold tracking-wide text-white backdrop-blur-md shadow-sm transition-colors hover:bg-white/15">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[shimmer_3.4s_infinite] motion-reduce:animate-none"
              />
              <span className="relative flex size-2 items-center justify-center">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              <span className="relative z-10">Assure Your A+ Here</span>
            </div>
          </div>

          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            <span className="text-white">
              ঘরে বসেই শুরু হোক
            </span>

            <br />

            <span className="text-gray-100">
              আপনার সাফল্যের প্রস্তুতি
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-gray-300 sm:mt-6 sm:text-lg">
            মুখস্থ নয়, বুঝে শেখার মাধ্যমে প্রতিটি বিষয়কে সহজ করে তুলতে
            <span className="px-1 font-semibold text-white">
              ইউনিক টিচিং মেথড
            </span>
            আপনার পাশে।
          </p>

          <div className="mt-6">
            <Pattern />
          </div>

          <HeroActions />

          <div className="mt-4 flex justify-center">
            <Button
              asChild
              variant="link"
              size="sm"
              className="h-auto py-1.5 px-3 text-xs sm:text-sm font-semibold text-white hover:text-white/85 hover:no-underline transition-colors"
            >
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/40 underline-offset-4 hover:decoration-white"
              >
                সরাসরি WhatsApp সাপোর্ট
              </a>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

export default Hero