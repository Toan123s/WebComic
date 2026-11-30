import { apiClient } from './apiClient'
import type { Report, ReportReason, ReportTargetType } from '../../types/social'

export interface CreateReportRequest {
  targetType: ReportTargetType
  targetId: number
  reason: ReportReason
  description?: string | null
}

export const reportApi = {
  async create(request: CreateReportRequest): Promise<Report> {
    const { data } = await apiClient.post<Report>('/api/reports', request)
    return data
  },
}
