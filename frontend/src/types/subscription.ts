export interface SubscriptionPlan {
  code: 'READER_AI' | 'CREATOR'
  name: string
  description: string
  monthlyPriceVnd: number
  purchaseEnabled: boolean
}

export interface SubscriptionOverview {
  readerAiAccessActive: boolean
  readerAiExpiresAt: string | null
  readerAiStatus: 'ACTIVE' | 'EXPIRED' | 'NONE'
  creatorAccessActive: boolean
  creatorExpiresAt: string | null
  creatorStatus: 'ACTIVE' | 'EXPIRED' | 'NONE'
}

export interface PaymentOrderStatus {
  txnRef: string
  planCode: 'READER_AI' | 'CREATOR'
  amountVnd: number
  status: 'PENDING' | 'PAID' | 'FAILED'
  createdAt: string
  paidAt: string | null
}
