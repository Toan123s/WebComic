import { Link, useLocation } from 'react-router-dom'

export function LegalPolicyPage() {
  const { pathname } = useLocation()
  const isPrivacyPolicy = pathname === '/privacy'

  return (
    <main className="legal-page">
      <article className="legal-card">
        <Link className="legal-back-link" to="/register">← Quay lại đăng ký</Link>
        <h1>{isPrivacyPolicy ? 'Chính sách quyền riêng tư' : 'Điều khoản sử dụng'}</h1>
        <p className="legal-updated">ComicHub · Áp dụng cho người dùng nền tảng ComicHub</p>

        {isPrivacyPolicy ? (
          <>
            <p>
              Chính sách này giải thích những thông tin ComicHub xử lý khi bạn sử dụng dịch vụ,
              cách thông tin được dùng và các lựa chọn của bạn. Chỉ cung cấp thông tin cần thiết
              cho tài khoản và tính năng bạn sử dụng.
            </p>
            <h2>1. Thông tin được xử lý</h2>
            <ul>
              <li>Thông tin tài khoản như tên đăng nhập, email, mật khẩu đã mã hóa và thông tin hồ sơ bạn cung cấp.</li>
              <li>Dữ liệu hoạt động gắn với tài khoản, như lịch sử đọc, truyện theo dõi, bình luận, đánh giá và thông báo.</li>
              <li>Nội dung bạn gửi cho tính năng AI hoặc bộ phận hỗ trợ, khi bạn chủ động sử dụng các tính năng đó.</li>
              <li>Thông tin kỹ thuật cần thiết để vận hành, bảo vệ và khắc phục sự cố dịch vụ.</li>
              <li>Thông tin giao dịch và trạng thái thanh toán để xử lý gói dịch vụ. Thông tin thanh toán được xử lý theo quy trình của nhà cung cấp thanh toán tương ứng.</li>
            </ul>
            <h2>2. Mục đích sử dụng</h2>
            <p>
              ComicHub dùng thông tin để tạo và bảo vệ tài khoản, cung cấp tính năng đọc và tương tác,
              lưu tiến độ đọc, xử lý yêu cầu hỗ trợ và giao dịch, cải thiện dịch vụ, ngăn chặn lạm dụng
              và thực hiện nghĩa vụ pháp lý khi áp dụng.
            </p>
            <h2>3. Chia sẻ và lưu trữ</h2>
            <p>
              Thông tin chỉ được chia sẻ khi cần để vận hành tính năng bạn yêu cầu (ví dụ nhà cung cấp
              hạ tầng, thanh toán hoặc AI), khi có sự đồng ý của bạn, hoặc khi pháp luật yêu cầu.
              Dữ liệu được lưu trong thời gian cần thiết cho các mục đích trên và theo yêu cầu pháp luật.
            </p>
            <h2>4. Lựa chọn và quyền của bạn</h2>
            <p>
              Bạn có thể cập nhật thông tin hồ sơ trong các phần cài đặt hiện có, không gửi nội dung
              nhạy cảm vào tính năng AI, và ngừng sử dụng dịch vụ bất cứ lúc nào. Để yêu cầu truy cập,
              chỉnh sửa hoặc xóa dữ liệu tài khoản, hãy liên hệ kênh hỗ trợ chính thức của ComicHub.
            </p>
            <h2>5. Bảo vệ và thay đổi chính sách</h2>
            <p>
              ComicHub áp dụng các biện pháp phù hợp để bảo vệ thông tin, nhưng không thể bảo đảm an
              toàn tuyệt đối cho dữ liệu truyền hoặc lưu trên Internet. Chính sách có thể được cập nhật
              khi dịch vụ thay đổi; phiên bản mới sẽ được đăng tại trang này.
            </p>
          </>
        ) : (
          <>
            <p>
              Khi tạo tài khoản hoặc sử dụng ComicHub, bạn đồng ý tuân thủ các điều khoản dưới đây.
              Nếu không đồng ý, vui lòng không tạo tài khoản hoặc ngừng sử dụng dịch vụ.
            </p>
            <h2>1. Tài khoản</h2>
            <ul>
              <li>Cung cấp thông tin đăng ký chính xác, giữ bí mật thông tin đăng nhập và chịu trách nhiệm về hoạt động trên tài khoản của bạn.</li>
              <li>Xác minh email khi được yêu cầu để bảo vệ tài khoản và sử dụng các tính năng cần xác minh.</li>
              <li>Thông báo cho ComicHub nếu nghi ngờ tài khoản bị truy cập trái phép.</li>
            </ul>
            <h2>2. Quy tắc sử dụng</h2>
            <p>
              Không sử dụng dịch vụ để vi phạm pháp luật, xâm phạm quyền của người khác, phát tán mã độc,
              gây gián đoạn hệ thống, quấy rối người dùng hoặc đăng tải nội dung mà bạn không có quyền
              sử dụng. ComicHub có thể hạn chế nội dung hoặc tài khoản vi phạm và xử lý báo cáo phù hợp.
            </p>
            <h2>3. Nội dung và quyền sở hữu</h2>
            <p>
              Nội dung truyện và tài liệu trên nền tảng thuộc về tác giả, chủ sở hữu hoặc bên cấp phép
              tương ứng. Bạn chỉ được sử dụng nội dung theo chức năng và quyền mà nền tảng cung cấp;
              không sao chép, phân phối hoặc khai thác nội dung trái phép. Bạn chịu trách nhiệm về nội
              dung mình gửi lên và phải có quyền cần thiết đối với nội dung đó.
            </p>
            <h2>4. Tính năng và thanh toán</h2>
            <p>
              Một số tính năng hoặc gói dịch vụ có thể yêu cầu thanh toán. Giá, thời hạn, quyền lợi và
              điều kiện áp dụng được hiển thị tại thời điểm đăng ký gói. Giao dịch có thể được xử lý
              bởi nhà cung cấp thanh toán bên ngoài; điều kiện của nhà cung cấp đó cũng có thể áp dụng.
            </p>
            <h2>5. Thay đổi và chấm dứt dịch vụ</h2>
            <p>
              ComicHub có thể cập nhật, tạm ngừng hoặc ngừng một phần dịch vụ để bảo trì, bảo vệ người
              dùng hoặc đáp ứng yêu cầu pháp luật. Chúng tôi có thể hạn chế tài khoản khi có căn cứ
              về hành vi vi phạm nghiêm trọng.
            </p>
            <h2>6. Giới hạn và cập nhật điều khoản</h2>
            <p>
              Dịch vụ được cung cấp theo tình trạng hiện có và có thể phát sinh gián đoạn hoặc lỗi.
              Điều khoản có thể được cập nhật khi dịch vụ thay đổi; việc tiếp tục sử dụng sau khi bản
              cập nhật có hiệu lực đồng nghĩa với việc bạn chấp nhận điều khoản mới.
            </p>
          </>
        )}

        <p className="legal-switch">
          {isPrivacyPolicy
            ? <>Xem thêm <Link to="/terms">Điều khoản sử dụng</Link>.</>
            : <>Xem thêm <Link to="/privacy">Chính sách quyền riêng tư</Link>.</>}
        </p>
      </article>
    </main>
  )
}
