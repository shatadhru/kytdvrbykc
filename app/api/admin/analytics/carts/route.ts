import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import { fetchAllProductsMap, getErrorMessage } from '@/lib/analytics/aggregation'
import { extractCleanId } from '@/utils/extractId'

interface CartItemDoc {
  product?: string | { id?: string | number; title?: string } | null
  quantity?: number | null
}

interface CartDoc {
  id: string | number
  items?: CartItemDoc[] | null
  subtotal?: number | string | null
  status?: string | null
  customer?: string | number | { id?: string | number; name?: string | null; email?: string | null } | null
  updatedAt?: string | null
  createdAt?: string | null
}

interface NormalizedCart {
  id: string
  customerLabel: string
  customerEmail: string | null
  isGuest: boolean
  items: Array<{ id: string; title: string; quantity: number; price: number }>
  itemCount: number
  cartTotal: number
  lastActivityAt: string
  inactiveMinutes: number
  cartStatus: 'active' | 'abandoned'
  isRecent: boolean
}

function anonymizeGuestId(cartId: string): string {
  const hash = crypto.createHash('sha256').update(`guest-cart:${cartId}`).digest('hex').slice(0, 6).toUpperCase()
  return `Guest #${hash}`
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const statusFilter = searchParams.get('status') || 'all' // all | active | abandoned | recent
    const search = (searchParams.get('search') || '').trim().toLowerCase()
    const abandonedMinutes = Math.min(10080, Math.max(5, Number(searchParams.get('abandonedMinutes')) || 60))
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 15))

    const productMap = await fetchAllProductsMap(auth.payload)

    // Fetch recent carts without querying non-existent `status` field in Payload ecommerce carts
    const cartsRes = await auth.payload.find({
      collection: 'carts',
      sort: '-updatedAt',
      limit: 300,
      depth: 1,
      overrideAccess: true,
    })

    const nowMs = Date.now()
    const abandonedThresholdMs = abandonedMinutes * 60 * 1000
    const recentThresholdMs = 24 * 60 * 60 * 1000

    let activeCount = 0
    let abandonedCount = 0
    let totalPotentialValue = 0

    const normalized: NormalizedCart[] = []

    for (const cart of cartsRes.docs as unknown as (CartDoc & { purchasedAt?: string | null })[]) {
      if (cart.purchasedAt || cart.status === 'purchased') continue
      const rawItems = Array.isArray(cart.items) ? cart.items : []
      if (rawItems.length === 0) continue

      const items = rawItems.map((it) => {
        const pid = extractCleanId(it.product)
        const meta = productMap.get(pid)
        const qty = Math.max(1, Number(it.quantity) || 1)
        const price = meta?.price || 0
        const objTitle =
          typeof it.product === 'object' && it.product !== null ? it.product.title : undefined
        return {
          id: pid,
          title: objTitle || meta?.title || 'Course',
          quantity: qty,
          price,
        }
      })

      const itemCount = items.reduce((sum, i) => sum + i.quantity, 0)
      const computedSubtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0)
      const cartTotal = Number(cart.subtotal) > 0 ? Number(cart.subtotal) : computedSubtotal

      const activityIso = cart.updatedAt || cart.createdAt || new Date().toISOString()
      const updatedMs = new Date(activityIso).getTime()
      const inactiveMs = Math.max(0, nowMs - updatedMs)
      const derivedStatus: 'active' | 'abandoned' =
        cart.status === 'abandoned' || inactiveMs >= abandonedThresholdMs ? 'abandoned' : 'active'

      if (derivedStatus === 'abandoned') abandonedCount += 1
      else activeCount += 1
      totalPotentialValue += cartTotal

      const cust = typeof cart.customer === 'object' && cart.customer !== null ? cart.customer : null
      const customerLabel = cust?.name || cust?.email || anonymizeGuestId(String(cart.id))
      const customerEmail = cust?.email ? String(cust.email) : null
      const isGuest = !cust

      normalized.push({
        id: String(cart.id),
        customerLabel,
        customerEmail,
        isGuest,
        items,
        itemCount,
        cartTotal,
        lastActivityAt: activityIso,
        inactiveMinutes: Math.round(inactiveMs / 60000),
        cartStatus: derivedStatus,
        isRecent: inactiveMs <= recentThresholdMs,
      })
    }

    let filtered = normalized
    if (statusFilter === 'active') {
      filtered = filtered.filter((c) => c.cartStatus === 'active')
    } else if (statusFilter === 'abandoned') {
      filtered = filtered.filter((c) => c.cartStatus === 'abandoned')
    } else if (statusFilter === 'recent') {
      filtered = filtered.filter((c) => c.isRecent)
    }

    if (search) {
      filtered = filtered.filter(
        (c) =>
          c.customerLabel.toLowerCase().includes(search) ||
          (c.customerEmail && c.customerEmail.toLowerCase().includes(search)) ||
          c.items.some((i) => i.title.toLowerCase().includes(search)),
      )
    }

    const totalDocs = filtered.length
    const totalPages = Math.max(1, Math.ceil(totalDocs / limit))
    const paginated = filtered.slice((page - 1) * limit, page * limit)

    return NextResponse.json({
      success: true,
      summary: {
        totalOpenCarts: activeCount + abandonedCount,
        activeCarts: activeCount,
        abandonedCarts: abandonedCount,
        totalPotentialValue,
        abandonedMinutes,
      },
      carts: paginated,
      pagination: {
        page,
        limit,
        totalDocs,
        totalPages,
      },
    })
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/carts error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load cart activity.') },
      { status: 500 },
    )
  }
}
