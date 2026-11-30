import { ReaderAiChat } from '../../components/reader/ReaderAiChat'
import { CreatorPage } from './CreatorComponents'
import './CreatorStudio.css'

export function CreatorAIChatPage() {
  return (
    <CreatorPage
      description="Dùng AI để tìm truyện tham khảo từ catalog đã xuất bản trên ComicHub."
      eyebrow="Creator Studio"
      title="Trợ lý AI"
    >
      <div className="creator-ai-chat"><ReaderAiChat mode="creator" /></div>
    </CreatorPage>
  )
}
