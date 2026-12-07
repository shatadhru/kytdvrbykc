import React from 'react'
import { cn } from '@/lib/utils'

export const WHATSAPP_HELPLINE_URL =
  'https://wa.me/8801883961956?text=' +
  encodeURIComponent('আসসালামু আলাইকুম, আমি ইউনিক টিচিং মেথড হেল্পলাইনে যোগাযোগ করতে চাই।')

export function WhatsAppSvg({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5.016l-1.406 5.156 5.281-1.375c1.484.813 3.109 1.234 4.75 1.234 5.516 0 9.969-4.453 9.969-9.969s-4.453-10.031-9.969-10.031zm5.813 14.125c-.25.703-1.438 1.344-2 1.438-.516.078-1.188.109-1.906-.125-.438-.141-1-.328-1.719-.641-3-1.297-4.969-4.328-5.125-4.531-.141-.203-1.219-1.625-1.219-3.094 0-1.469.766-2.188 1.047-2.484.266-.297.594-.375.797-.375.203 0 .391.016.563.016.172 0 .406-.063.641.484.234.563.813 1.984.875 2.125.078.141.125.313.031.5-.094.188-.141.313-.297.484-.141.172-.313.391-.438.516-.141.141-.297.297-.125.594.172.297.766 1.266 1.641 2.047 1.125 1 2.078 1.313 2.375 1.469.297.141.469.125.641-.078.172-.203.75-.875.953-1.172.203-.297.406-.25.672-.141.266.094 1.719.813 2.016.953.297.156.484.234.563.359.063.125.063.734-.188 1.438z" />
    </svg>
  )
}

export function WhatsAppHelplineButton({
  className,
  iconClassName = 'size-4',
}: {
  className?: string
  iconClassName?: string
}) {
  return (
    <a
      href={WHATSAPP_HELPLINE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp Helpline"
      title="WhatsApp হেল্পলাইন"
      className={cn(
        'inline-flex items-center justify-center rounded-lg bg-[#25D366]/15 text-[#16a34a] dark:text-[#25D366] hover:bg-[#25D366]/25 border border-[#25D366]/30 transition-colors',
        className,
      )}
    >
      <WhatsAppSvg className={iconClassName} />
    </a>
  )
}
