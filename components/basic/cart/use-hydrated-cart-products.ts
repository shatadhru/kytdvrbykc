'use client'

import { useEffect, useMemo, useState } from 'react'

/**
 * Hydrates cart item products when Payload's cart state holds unpopulated
 * product IDs (e.g. immediately after addItem/removeItem or localStorage sync).
 */
export function useHydratedCartProducts(
  items: Array<{ product?: any }>
): Map<string, any> {
  const [productMap, setProductMap] = useState<Map<string, any>>(() => new Map())

  const missingIds = useMemo(() => {
    const ids = new Set<string>()
    for (const item of items) {
      const prod = item?.product
      if (!prod) continue
      if (typeof prod === 'string') {
        if (!productMap.has(prod)) ids.add(prod)
      } else if (typeof prod === 'object' && prod.id && !prod.title) {
        const idStr = String(prod.id)
        if (!productMap.has(idStr)) ids.add(idStr)
      }
    }
    return Array.from(ids).sort()
  }, [items, productMap])

  const missingKey = missingIds.join(',')

  useEffect(() => {
    if (!missingKey) return
    let cancelled = false

    const params = new URLSearchParams()
    missingIds.forEach((id, idx) => {
      params.set(`where[id][in][${idx}]`, id)
    })
    params.set('depth', '1')
    params.set('limit', String(Math.max(20, missingIds.length)))

    fetch(`/api/products?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.docs)) return
        setProductMap((prev) => {
          const next = new Map(prev)
          for (const doc of data.docs) {
            if (doc?.id) next.set(String(doc.id), doc)
          }
          return next
        })
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [missingKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return productMap
}

export function resolveCartProduct(product: any, productMap: Map<string, any>): any {
  if (!product) return product
  if (typeof product === 'string') {
    return productMap.get(product) || product
  }
  if (typeof product === 'object' && !product.title && product.id) {
    return productMap.get(String(product.id)) || product
  }
  return product
}
