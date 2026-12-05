import { apiClient } from './apiClient'
import type {
  PaymentOrderStatus,
  PaymentReconciliationResult,
  SubscriptionOverview,
  SubscriptionPlan,
} from '../../types/subscription'

export const subscriptionApi = {
  async listPlans(): Promise<SubscriptionPlan[]> {
    const { data } = await apiClient.get<SubscriptionPlan[]>('/api/subscriptions/plans')
    return data
  },

  async getMine(): Promise<SubscriptionOverview> {
    const { data } = await apiClient.get<SubscriptionOverview>('/api/subscriptions/me')
    return data
  },

  async startCheckout(
    planCode: SubscriptionPlan['code'],
    durationMonths: number,
  ): Promise<{ txnRef: string; paymentUrl: string }> {
    const { data } = await apiClient.post<{ txnRef: string; paymentUrl: string }>(
      '/api/payments/vnpay/checkout',
      { planCode, durationMonths },
    )
    return data
  },

  async getOrder(txnRef: string): Promise<PaymentOrderStatus> {
    const { data } = await apiClient.get<PaymentOrderStatus>(
      `/api/payments/orders/${encodeURIComponent(txnRef)}`,
    )
    return data
  },

  async checkVnPayStatus(txnRef: string): Promise<PaymentReconciliationResult> {
    const { data } = await apiClient.post<PaymentReconciliationResult>(
      `/api/payments/orders/${encodeURIComponent(txnRef)}/check`,
    )
    return data
  },

  async getPaymentHistory(): Promise<PaymentOrderStatus[]> {
    const { data } = await apiClient.get<PaymentOrderStatus[]>('/api/payments/orders')
    return data
  },
}
