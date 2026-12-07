import { ReaderAiChat } from '../../components/reader/ReaderAiChat'
import { CreatorPage } from './CreatorComponents'
import './CreatorStudio.css'

export function CreatorAIChatPage() {
  return (
    <CreatorPage
      description="Tìm cảm hứng trong catalog, hoặc nhờ AI review mô tả và nội dung chương của truyện bạn."
      eyebrow="Creator Studio"
      title="Trợ lý AI"
    >
      <div className="creator-ai-chat">
        <ReaderAiChat mode="creator" />
        <aside className="creator-ai-guide">
          <p className="creator-ai-guide__eyebrow">GỢI Ý SỬ DỤNG</p>
          <h2>Review theo đúng phạm vi</h2>
          <p>Chọn truyện của bạn để AI có ngữ cảnh trực tiếp:</p>
          <ul>
            <li>Chọn mô tả để nhận xét premise và độ rõ ràng</li>
            <li>Chọn chương để phân tích mạch truyện, nhịp kể và nhân vật</li>
            <li>Chương dài được lấy tối đa 8 trang rải đều</li>
          </ul>
          <div className="creator-ai-guide__source">
            <span aria-hidden="true">✦</span>
            <p>
              Khi review, nội dung đã chọn được gửi tới nhà cung cấp AI đã cấu hình. AI chỉ đưa nhận xét, không sửa tác phẩm.
            </p>
          </div>
        </aside>
      </div>
    </CreatorPage>
  )
}
