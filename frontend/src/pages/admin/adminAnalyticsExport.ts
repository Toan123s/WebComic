import { strToU8, zipSync } from 'fflate'
import type { AdminAnalyticsSummary } from '../../types/admin'

type CellValue = string | number
type Worksheet = {
  name: string
  rows: CellValue[][]
}

const workbookMimeType =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function escapeXml(value: string): string {
  const xmlSafeValue = Array.from(value)
    .filter((character) => {
      const codePoint = character.codePointAt(0) ?? 0
      return codePoint === 0x09
        || codePoint === 0x0a
        || codePoint === 0x0d
        || (codePoint >= 0x20 && codePoint <= 0xd7ff)
        || (codePoint >= 0xe000 && codePoint <= 0xfffd)
        || (codePoint >= 0x10000 && codePoint <= 0x10ffff)
    })
    .join('')
  return xmlSafeValue
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function columnName(index: number): string {
  let number = index + 1
  let name = ''
  while (number > 0) {
    const remainder = (number - 1) % 26
    name = String.fromCharCode(65 + remainder) + name
    number = Math.floor((number - 1) / 26)
  }
  return name
}

function worksheetXml(rows: CellValue[][]): string {
  const columnCount = Math.max(0, ...rows.map((row) => row.length))
  const columnWidths = Array.from({ length: columnCount }, (_, columnIndex) => {
    const longestCell = Math.max(
      ...rows.map((row) => String(row[columnIndex] ?? '').length),
    )
    return Math.min(42, Math.max(12, longestCell + 2))
  })
  const columns = columnWidths.map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
  ).join('')
  const rowXml = rows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const ref = `${columnName(columnIndex)}${rowIndex + 1}`
      if (typeof value === 'number' && Number.isFinite(value)) {
        return `<c r="${ref}"><v>${value}</v></c>`
      }
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`
    }).join('')
    return `<row r="${rowIndex + 1}">${cells}</row>`
  }).join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${columns}</cols><sheetData>${rowXml}</sheetData></worksheet>`
}

function workbookFiles(sheets: Worksheet[]): Record<string, Uint8Array> {
  const sheetContentTypes = sheets.map((_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('')
  const sheetLinks = sheets.map((_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join('')
  const sheetEntries = sheets.map((sheet, index) =>
    `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
  ).join('')

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheetContentTypes}</Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetEntries}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetLinks}</Relationships>`,
    ),
  }

  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(
      worksheetXml(sheet.rows),
    )
  })

  return files
}

function buildWorksheets(
  summary: AdminAnalyticsSummary,
  periodLabel: string,
): Worksheet[] {
  const averageOrderValue = summary.paidOrderCount === 0
    ? 0
    : Math.round(summary.grossRevenueVnd / summary.paidOrderCount)
  const registrationsByDate = new Map(
    summary.userRegistrationTrend.map((entry) => [entry.date, entry.registrations]),
  )
  const dates = [...new Set([
    ...summary.revenueTrend.map((entry) => entry.date),
    ...summary.userRegistrationTrend.map((entry) => entry.date),
  ])].sort()
  const revenueByDate = new Map(
    summary.revenueTrend.map((entry) => [
      entry.date,
      { amount: entry.amountVnd, orders: entry.paidOrderCount },
    ]),
  )

  return [
    {
      name: 'Tổng quan',
      rows: [
        ['Báo cáo thống kê ComicHub'],
        ['Khoảng thời gian', periodLabel],
        ['Từ ngày', summary.fromDate],
        ['Đến ngày', summary.toDate],
        [],
        ['Chỉ số', 'Giá trị'],
        ['Doanh thu đã thanh toán (VND)', summary.grossRevenueVnd],
        ['Đơn đã thanh toán', summary.paidOrderCount],
        ['Giá trị trung bình mỗi đơn (VND)', averageOrderValue],
        ['Người dùng mới trong kỳ', summary.newUsers],
        ['Tổng tài khoản', summary.totalUsers],
        ['Đang hoạt động', summary.activeUsers],
        ['Bị khóa', summary.bannedUsers],
        ['Không hoạt động', summary.inactiveUsers],
        ['Người dùng có thuê bao', summary.activeSubscribers],
      ],
    },
    {
      name: 'Xu hướng ngày',
      rows: [
        ['Ngày', 'Doanh thu (VND)', 'Đơn thanh toán', 'Đăng ký mới'],
        ...dates.map((date) => {
          const revenue = revenueByDate.get(date)
          return [
            date,
            revenue?.amount ?? 0,
            revenue?.orders ?? 0,
            registrationsByDate.get(date) ?? 0,
          ]
        }),
      ],
    },
    {
      name: 'Doanh thu gói',
      rows: [
        ['Gói', 'Doanh thu (VND)', 'Tỷ trọng doanh thu (%)', 'Đơn thanh toán'],
        ...summary.revenueByPlan.map((entry) => [
          entry.planCode,
          entry.amountVnd,
          summary.grossRevenueVnd === 0
            ? 0
            : Number(((entry.amountVnd / summary.grossRevenueVnd) * 100).toFixed(2)),
          entry.paidOrderCount,
        ]),
      ],
    },
    {
      name: 'Thuê bao gói',
      rows: [
        ['Gói', 'Thuê bao đang hoạt động'],
        ...summary.subscriptionsByPlan.map((entry) => [
          entry.planCode,
          entry.activeSubscriptions,
        ]),
      ],
    },
  ]
}

export function downloadAnalyticsWorkbook(
  summary: AdminAnalyticsSummary,
  periodLabel: string,
): void {
  const workbook = zipSync(
    workbookFiles(buildWorksheets(summary, periodLabel)),
    { level: 6 },
  )
  const buffer = new ArrayBuffer(workbook.byteLength)
  new Uint8Array(buffer).set(workbook)
  const blob = new Blob([buffer], { type: workbookMimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `comichub-thong-ke-${summary.fromDate}-${summary.toDate}.xlsx`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
