const statusLabels: Record<string, string> = {
  ONGOING: 'Đang phát hành',
  COMPLETED: 'Hoàn thành',
  HIATUS: 'Tạm ngưng',
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  PUBLISHED: 'Đã xuất bản',
}

export function formatCreatorStatus(value: string) {
  return statusLabels[value] ?? value.replaceAll('_', ' ')
}
