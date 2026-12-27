# Audit UI/UX kỹ thuật OrderMatrix

## Kết luận về tính toàn vẹn

**Chưa đạt cho các luồng demo cần dữ liệu đáng tin cậy.** Giao diện cửa hàng và quản trị có hệ thống hình ảnh nhất quán. Khi API từ chối hoặc lỗi, một số màn hình vẫn báo thành công, thay dữ liệu của tài khoản bằng bản ghi mẫu hoặc dẫn sang một luồng khác. Các lỗi này ảnh hưởng trực tiếp tới mục tiêu demo từ SKU đã chọn đến đơn hàng tương ứng.

| Hạng mục | Điểm | Phát hiện chính |
| --- | --- | --- |
| Khả năng truy cập | 2/4 | 22 ô nhập hoặc danh sách chọn thiếu tên trong các trạng thái được quét. Bản demo có vấn đề về focus bàn phím. |
| Hiệu năng | 3/4 | JS tải đầu 103–113 kB theo báo cáo build. Ảnh bìa và ảnh danh mục thiếu biến thể theo kích thước hiển thị. |
| Hệ thống giao diện | 2/4 | Có token nền, chữ và màu chính. Còn 14 tệp TSX dùng màu hex trực tiếp trong utility class. |
| Responsive | 2/4 | Checkout rộng 351 px và tổng quan quản trị rộng 347 px khi viewport chỉ 320 px. |
| Tính toàn vẹn triển khai | 1/4 | Tạo voucher, xuất CSV, tiếp tục sau đăng nhập và mở chi tiết đơn trong quản trị có lỗi tái hiện được. |
| **Tổng** | **10/20** | **Chấp nhận được, cần sửa đáng kể** |

**20 nhóm phát hiện** gồm 0 P0, 12 P1, 8 P2 và 0 P3. Luồng đặt hàng không dùng mã giảm giá đã đi tới chi tiết đơn trong kịch bản kiểm thử. Ưu tiên sửa việc mất giỏ khách, xác thực voucher, dữ liệu đơn mẫu xuất hiện trong tài khoản và liên kết chi tiết đơn của quản trị viên.

## Phạm vi và bằng chứng

- Đọc mã của 20 route Next.js, các thành phần dùng chung, hợp đồng API liên quan và bản demo HTML ở thư mục gốc.
- Dùng bản production cô lập, Chrome headless và axe-core 4.11.1. Quét ở 320 CSS px. Kiểm tra lại trang chủ, chi tiết sản phẩm, checkout và các màn hình quản trị tiêu biểu ở 390, 768 và 1440 CSS px. Thao tác vuốt dải danh mục dùng sự kiện chạm tổng hợp của Chrome và cuộn được 165–175 px.
- Những thao tác ghi trong trình duyệt chạy với API giả lập và hồ sơ trình duyệt tạm. Các nhận định về lỗi hợp đồng API được đối chiếu với controller, DTO hoặc service NestJS. Một số màn hình CRUD được kiểm tra lúc hiển thị và đọc các nhánh xử lý, chưa chạy từng thao tác trên MySQL thật.
- Build production cô lập, ESLint, TypeScript và 85 kiểm thử đơn vị backend đều đạt. Bộ E2E-lite có 5 ca dừng ở khởi tạo mô-đun kiểm thử. Bộ tích hợp MySQL, trình đọc màn hình, thiết bị cảm ứng vật lý và Core Web Vitals thực địa nằm ngoài bằng chứng của lượt này.
- Bộ quét gốc Impeccable chưa khả dụng trong môi trường này. Kết quả WCAG bên dưới dựa vào axe-core, số đo DOM và kiểm tra thao tác. Chúng phản ánh các trạng thái đã kiểm tra, chưa phải chứng nhận WCAG toàn site.

| Luồng | Đã kiểm tra | Kết quả đáng chú ý |
| --- | --- | --- |
| Trang chủ và danh mục | Render, danh mục, vuốt ngang, lọc và thử lại sau lỗi API. Đọc tìm kiếm, sắp xếp và phân trang. | Bộ lọc và nút thử lại chạy được. |
| Chi tiết SKU và đánh giá | Render, chọn màu, đổi SKU, thêm vào giỏ khách. Đọc điều kiện đánh giá và các nhánh đăng nhập. | Mua ngay bị ngắt sau đăng nhập. |
| Yêu thích | Render danh sách và thử bỏ một mục. Đọc nhánh khách chưa đăng nhập và hoàn tác khi API lỗi. | Bỏ yêu thích cập nhật danh sách. |
| Túi hàng và voucher | Giỏ khách, giỏ đăng nhập, đồng bộ bị từ chối, áp mã ở giỏ. Đọc chọn dòng, đổi số lượng và xóa. | Mất dòng chưa đồng bộ và sai phản hồi voucher. |
| Checkout và giao hàng | Sổ địa chỉ, hỏa tốc, tạo đơn, tải giỏ lỗi, mã giảm giá, trạng thái sau thanh toán giả lập. | Tạo đơn và mở chi tiết được. Checkout hẹp bị tràn. |
| Tài khoản và sổ địa chỉ | Render hồ sơ, xác nhận đăng ký, quên và đặt lại mật khẩu đưa về đăng nhập. Kiểm tra chuyển hướng sau đăng nhập và đọc các nhánh sửa hồ sơ, mật khẩu, địa chỉ. | Đăng nhập thành công đưa khách về trang chủ. Hồ sơ có ô thiếu tên truy cập. |
| Lịch sử và chi tiết đơn | Render đơn chờ, đang giao và đã hoàn tất, lọc, API lỗi, gửi yêu cầu đổi trả và hủy đơn với dữ liệu giả lập. Đọc in, vận đơn và lịch sử trạng thái. | Tải lỗi trả về đơn mẫu. Bộ lọc Đang giao trả kết quả sai. |
| Tổng quan quản trị | Render thống kê và bộ lọc, thử xuất CSV, đo reflow. | CSV bị từ chối do giới hạn API. |
| Sản phẩm, danh mục, thuộc tính và kho | Render 4 màn hình với dữ liệu mẫu. Đọc tạo và chỉnh SKU, tải ảnh, tạo và xóa nhóm thuộc tính, điều chỉnh tồn và tra nhật ký. | Một số bộ chọn và ô điều chỉnh thiếu tên. |
| Đơn hàng quản trị | Render nhiều trạng thái, mở chi tiết và đọc các nhánh giao, hoàn tiền, từ chối đổi trả. | Liên kết chi tiết đưa về route của khách. |
| Voucher và người dùng quản trị | Render form voucher, thử tạo bị từ chối và tải lại, thử đổi vai trò bị từ chối. Đọc xóa và bật/tắt voucher, lọc và xem chi tiết người dùng. | Voucher báo tạo thành công rồi biến mất. Bộ chọn vai trò vẫn hiện giá trị bị từ chối. |
| Demo HTML | Duyệt danh mục ở 320 px, kiểm tra thẻ sản phẩm, modal và drawer bằng bàn phím và đọc luồng demo mua hàng, lịch sử, quản trị. | Thẻ sản phẩm thiếu điểm focus. Một số nút quản trị chỉ hiện thông báo. |

## P1 · Cần sửa trước khi giới thiệu bản demo

### 01 · Đăng nhập làm mất ngữ cảnh mua hàng

**Tính toàn vẹn.** Bấm **Mua ngay** khi là khách rồi đăng nhập thành công đưa về trang chủ. Dữ liệu phiên thử nghiệm xác nhận SKU Mua ngay chưa được lưu. Khi bắt đầu từ giỏ, các dòng đã chọn cũng chưa được ghi trước khi chuyển sang đăng nhập. Người xem phải tự tìm lại SKU hoặc chọn lại dòng. Lưu ý định có thời hạn trước khi đăng nhập, dùng đích nội bộ và khôi phục lựa chọn sau khi giỏ đã đồng bộ. `$impeccable harden`. [Mua ngay](../frontend/components/product/product-detail-client.tsx#L455) · [Nút đặt hàng ở giỏ](../frontend/app/cart/page.tsx#L704) · [Đăng nhập](../frontend/app/login/page.tsx#L30)

### 02 · Giỏ khách mất cả dòng chưa đồng bộ

**Tính toàn vẹn.** Khi API từ chối một dòng do tồn kho, giao diện nuốt lỗi rồi xóa toàn bộ giỏ cục bộ. Trình duyệt xác nhận giỏ khách còn 0 dòng dù lần ghi bị từ chối. Chỉ xóa dòng được xác nhận thành công, giữ các dòng còn lại và thông báo để người mua điều chỉnh hoặc thử lại. `$impeccable harden`. [Đồng bộ giỏ](../frontend/lib/guest-cart.ts#L141) · [Khởi tạo phiên đăng nhập](../frontend/providers/auth-provider.tsx#L63)

### 03 · Áp voucher thiếu xác thực và có phản hồi sai

**Tính toàn vẹn.** `applyCoupon` nhận token nhưng bỏ qua khi tạo request tới endpoint yêu cầu đăng nhập. Ở cả giỏ và checkout, mã hợp lệ trong fixture trả 401. Với APPLE10, giỏ vẫn tính mức giảm cục bộ và hiện thành công sau 401. Khi là khách, nút áp mã có thể bấm nhưng không gửi request hoặc hiện kết quả. Truyền token đúng hợp đồng, chỉ ghi ưu đãi đã được xác nhận và giải thích yêu cầu đăng nhập ngay tại nút cho khách. Kiểm tra lại mã khi thay đổi giá trị của các dòng đã chọn. `$impeccable harden`. [Client coupon](../frontend/lib/api/services.ts#L430) · [Controller](../backend/src/coupons/coupons.controller.ts#L25) · [Áp mã tại giỏ](../frontend/app/cart/page.tsx#L220) · [Áp mã tại checkout](../frontend/app/checkout/page.tsx#L238)

### 04 · Lịch sử đơn hiển thị đơn mẫu khi API lỗi

**Tính toàn vẹn.** Với phản hồi 503, trang lịch sử hiện hai mã đơn có tổng tiền và ngày hiện tại, như đơn thuộc tài khoản đang đăng nhập. Hiển thị lỗi cùng nút thử lại trong luồng tài khoản. Chỉ dùng bản ghi mẫu trong chế độ demo được ghi rõ. `$impeccable harden`. [Fallback lịch sử đơn](../frontend/app/orders/page.tsx#L20)

### 05 · Luồng thanh toán MOCK dừng ở trạng thái chờ

**Tính toàn vẹn.** Có thể chọn thanh toán trực tuyến giả lập rồi tạo đơn. Trang chi tiết hiện `pending` và thiếu thao tác hoàn tất thanh toán dù backend có endpoint `POST /orders/:id/pay`. Nối hành động này vào chi tiết đơn MOCK còn chờ, xử lý kết quả và cập nhật trạng thái. `$impeccable harden`. [Phương thức checkout](../frontend/app/checkout/page.tsx#L26) · [Khối thanh toán](../frontend/app/orders/%5Bid%5D/page.tsx#L349) · [Endpoint thanh toán](../backend/src/orders/orders.controller.ts#L82)

### 06 · Quản trị viên mở chi tiết qua route của khách

**Tính toàn vẹn.** Mã đơn tại `/admin/orders` mở `/orders/:id`. Trình duyệt tái hiện thông báo từ chối cho đơn thuộc khách. Backend có endpoint chi tiết dành riêng cho quản trị, trong khi endpoint của khách kiểm tra chủ đơn. Dùng route hoặc bảng chi tiết quản trị riêng để đối chiếu SKU, giao hàng và lịch sử trạng thái. `$impeccable harden`. [Liên kết ở admin](../frontend/app/admin/orders/page.tsx#L150) · [Kiểm tra chủ đơn](../backend/src/orders/orders.service.ts#L600) · [Endpoint quản trị](../backend/src/orders/admin-orders.controller.ts#L73)

### 07 · Tạo voucher luôn thiếu ngày hiệu lực

**Tính toàn vẹn.** Form không gửi `startDate` và `endDate`, hai trường bắt buộc của DTO. Sau phản hồi lỗi, giao diện vẫn thêm voucher vào state và báo tạo thành công kèm chữ Offline. Voucher kiểm thử biến mất khi tải lại. Bổ sung ngày và validation inline, giữ form khi lỗi. Các thao tác tạo, xóa, bật hoặc tắt chỉ cập nhật sau xác nhận API. `$impeccable harden`. [Form và fallback](../frontend/app/admin/coupons/page.tsx#L104) · [DTO ngày hiệu lực](../backend/src/coupons/dto/create-coupon.dto.ts#L75)

### 08 · Xuất CSV yêu cầu số dòng vượt giới hạn

**Tính toàn vẹn.** Nút xuất gửi `limit: 200` trong khi DTO nhận tối đa 50 và backend có ValidationPipe toàn cục. Bài kiểm tra áp đúng giới hạn này đã tái hiện lỗi. Tải tuần tự các trang hợp lệ hoặc dùng endpoint xuất riêng, đồng thời áp cùng kỳ lọc nếu báo cáo CSV được đặt cạnh bộ lọc ngày. `$impeccable harden`. [Xuất CSV](../frontend/app/admin/page.tsx#L72) · [Giới hạn DTO](../backend/src/orders/dto/get-admin-orders.dto.ts#L14) · [ValidationPipe](../backend/src/main.ts#L42)

### 09 · Form thiếu tên truy cập và phản hồi trạng thái

**Khả năng truy cập.** Axe báo 22 ô hoặc danh sách chọn thiếu tên trong các trạng thái đo được của hồ sơ, quản trị sản phẩm, tồn kho, đơn hàng, voucher và người dùng. Ví dụ, nhãn Họ và tên đứng cạnh ô hồ sơ nhưng chưa liên kết, còn danh sách đổi trạng thái đơn chưa có tên. Một số thông báo như thêm vào giỏ hoặc đổi trạng thái chỉ thêm văn bản, thiếu vùng thông báo. Nối `label` với `id`, đặt tên kèm đối tượng cho bộ chọn theo dòng, và dùng `role="status"` hoặc `role="alert"` cho kết quả ngay tại thao tác. `$impeccable harden`. [Hồ sơ](../frontend/app/profile/page.tsx#L258) · [Quản trị đơn](../frontend/app/admin/orders/page.tsx#L176) · [Thông báo ở sản phẩm](../frontend/components/product/product-detail-client.tsx#L535) · [WCAG 4.1.2](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) · [WCAG 4.1.3](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

### 10 · Trạng thái thanh toán có độ tương phản thấp

**Khả năng truy cập.** Axe đo chữ 14 px màu `#d97706` trên nền trắng ở **3,18:1**, dưới ngưỡng 4,5:1 cho cỡ chữ này. Kết quả xuất hiện trên các trạng thái chi tiết đơn được quét. Dùng token trạng thái chờ tối hơn và nhãn tiếng Việt chung. `$impeccable colorize`. [Trạng thái thanh toán](../frontend/app/orders/%5Bid%5D/page.tsx#L355) · [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

### 11 · Checkout và tổng quan quản trị tràn ngang ở 320 px

**Responsive.** Chrome báo chiều rộng tài liệu **351 px** cho checkout có địa chỉ đã lưu và **347 px** cho tổng quan có SKU tồn thấp, với viewport **320 px**. Viền thẻ và một số điều khiển ở mép phải vượt viewport. Đặt cột hẹp dùng `minmax(0, 1fr)`, cho hàng tóm tắt, ô nhập voucher và hàng cảnh báo SKU co hoặc xuống dòng. Kiểm tra lại với dữ liệu dài. `$impeccable adapt`. [Grid checkout](../frontend/app/checkout/page.tsx#L390) · [Ô voucher](../frontend/app/checkout/page.tsx#L724) · [Khu cảnh báo quản trị](../frontend/app/admin/page.tsx#L323) · [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)

### 12 · Bản demo HTML khó thao tác bằng bàn phím

**Khả năng truy cập.** Thẻ sản phẩm tạo bằng `div.onclick`, có `tabIndex=-1` và thiếu link hoặc nút bên trong. Khi mở modal đăng nhập, focus ở lại ngoài modal. Phím Tab tiếp theo đi tới nút Khám phá sản phẩm ở phía sau. Đo DOM còn thấy 5 điểm Tab thuộc drawer đã đóng. Chuyển thẻ thành link hoặc nút, dùng `dialog.showModal()` hoặc triển khai đủ hành vi focus và ẩn drawer khi đóng. `$impeccable harden`. [Thẻ sản phẩm](../index.html#L1300) · [CSS drawer](../index.html#L543) · [Thao tác modal](../index.html#L1777) · [WCAG 2.4.3](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) · [Kỹ thuật H102](https://www.w3.org/WAI/WCAG22/Techniques/html/H102)

## P2 · Sửa sau các lỗi chính

### 13 · Lọc theo dõi đơn chưa khớp trạng thái và thiếu phân trang

**Tính toàn vẹn.** Chọn Đang giao gửi `processing`; đơn fixture có trạng thái `shipping` biến mất dù đang trong quá trình giao. Trang chỉ hiển thị tối đa 20 đơn đầu theo request hiện tại. Dùng bảng nhãn trạng thái chung và dùng metadata để đi tới các trang còn lại. `$impeccable clarify`. [Bộ lọc đơn](../frontend/app/orders/page.tsx#L101) · [Request lịch sử](../frontend/app/orders/page.tsx#L20) · [Nhãn trạng thái](../frontend/lib/constants.ts#L3)

### 14 · Checkout che lỗi tải giỏ bằng trạng thái trống

**Tính toàn vẹn.** Với GET giỏ trả 503, checkout báo “Không có sản phẩm nào được chọn” và đưa khách về danh mục. Hiển thị đúng lỗi tải và nút thử lại, giữ ý định mua và tách lỗi API khỏi giỏ trống hoặc phiên Mua ngay đã hết hạn. `$impeccable harden`. [Tải checkout](../frontend/app/checkout/page.tsx#L119) · [Nhánh trống](../frontend/app/checkout/page.tsx#L355)

### 15 · Điều khiển quản trị có thể hiển thị trạng thái chưa được lưu

**Tính toàn vẹn.** Khi API từ chối đổi vai trò, bộ chọn không kiểm soát bằng `defaultValue` vẫn hiển thị vai trò vừa thử. Bộ chọn đơn hàng cũng liệt kê mọi trạng thái và gửi ngay, kể cả chuyển bước ngoài hợp đồng. Ràng buộc giá trị vào dữ liệu đã xác nhận, thông báo lỗi cạnh dòng và chỉ đưa ra bước hợp lệ theo trạng thái hiện tại. `$impeccable harden`. [Vai trò người dùng](../frontend/app/admin/users/page.tsx#L148) · [Bộ chọn trạng thái đơn](../frontend/app/admin/orders/page.tsx#L175) · [Chuyển trạng thái ở backend](../backend/src/orders/orders.service.ts#L1064)

### 16 · Một số nút quản trị ở demo chỉ hiện thông báo

**Tính toàn vẹn.** Đồng bộ SKU, xóa sản phẩm và chọn trạng thái đơn ở bản HTML chỉ gọi `notify`. Người xem có thể thấy thông báo cập nhật trong khi danh sách và dữ liệu vẫn giữ nguyên. Nối tới dữ liệu cục bộ nếu đây là chế độ mô phỏng, hoặc đưa người xem tới màn hình Next.js tương ứng. `$impeccable harden`. [Nút quản trị ở demo](../index.html#L1925) · [Bộ chọn trạng thái demo](../index.html#L1948)

### 17 · Ảnh seed có thể gây nhầm mặt hàng

**Tính toàn vẹn.** Ảnh trong các bản ghi củ sạc USB-C và cáp MagSafe dùng chung nguồn. Ảnh danh mục chụp với dữ liệu seed từng hiển thị tai nghe dưới thẻ củ sạc. Gắn ảnh tương ứng cho từng sản phẩm và biến thể, hoặc dùng ảnh trung tính có nhãn minh họa khi thiếu ảnh đúng. `$impeccable polish`. [Seed củ sạc](../backend/src/database/seeds/seed.service.ts#L1092) · [Seed cáp MagSafe](../backend/src/database/seeds/seed.service.ts#L1147)

### 18 · Ảnh gửi nguyên kích thước cho viewport nhỏ

**Hiệu năng.** Bìa khoảng 212 kB được trả nguyên tệp ở nhiều kích thước vì dùng `unoptimized`. Thẻ danh mục có lazy loading nhưng dùng `src` gốc; ảnh gallery phụ tải mặc định. Tạo biến thể ảnh vừa với khung hiển thị, ưu tiên ảnh chính, tải lười thumbnail ngoài màn hình và giới hạn nguồn ảnh theo dữ liệu dự án. `$impeccable optimize`. [Ảnh bìa](../frontend/components/storefront/home-storefront-client.tsx#L175) · [Ảnh thẻ sản phẩm](../frontend/components/product/product-card.tsx#L28) · [Ảnh gallery](../frontend/components/product/product-detail-client.tsx#L551)

### 19 · Token trạng thái và ngôn ngữ bị phân tán

**Hệ thống giao diện.** Có 14 tệp TSX với utility class màu hex, gồm các biến thể xanh nhạt và màu thành công hoặc lỗi. Trang quản trị người dùng dùng tiếng Anh trong phần lớn tiêu đề và hành động, còn trạng thái ở một số dropdown hiển thị mã thô. Đưa màu ngữ nghĩa và nhãn vào nguồn dùng chung, giữ màu swatch sản phẩm lấy từ dữ liệu. `$impeccable colorize` và `$impeccable clarify`. [Token hiện có](../frontend/app/globals.css#L30) · [Màu trực tiếp ở checkout](../frontend/app/checkout/page.tsx#L700) · [Màn hình người dùng](../frontend/app/admin/users/page.tsx#L101)

### 20 · Bộ E2E-lite dừng trước bước kiểm thử hành vi

**Tính toàn vẹn triển khai.** Cả 5 ca E2E-lite dừng khi NestJS khởi tạo bộ kiểm thử vì thiếu provider `OrderExpirationService`. Dọn dẹp sau ca cũng gọi `app.close()` khi ứng dụng chưa được tạo. Bổ sung mock phù hợp và chỉ đóng ứng dụng khi đã khởi tạo, rồi chạy lại các luồng mua hàng và quản trị. `$impeccable harden`. [Cấu hình test](../backend/test/commerce-flow.e2e-spec.ts#L378) · [Dọn dẹp](../backend/test/commerce-flow.e2e-spec.ts#L412) · [Dependency của controller](../backend/src/orders/admin-orders.controller.ts#L30)

## Mẫu lặp và điểm đang hoạt động

- Nhiều luồng dùng dữ liệu dự phòng trong cùng màn hình có phiên đăng nhập. Việc tách chế độ demo khỏi trạng thái thật sẽ giúp cả lỗi tải, lỗi xác thực và lỗi ghi dữ liệu trở nên rõ nghĩa.
- Các biểu mẫu dùng chung component giao diện, nhưng việc liên kết nhãn và truyền feedback chưa có quy ước nhất quán. Một số đích bấm nhỏ hơn 44 px là cơ hội cải thiện thao tác chạm. Chưa gắn kết luận vi phạm WCAG 2.5.8 nếu chưa đo khoảng cách hoặc xét ngoại lệ. [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- Trang chủ có skip link, kết quả tải có vùng thông báo, chọn SKU có `aria-pressed` và dải danh mục hoạt động với thao tác vuốt tổng hợp. Form xác thực và các trường địa chỉ chính của checkout liên kết nhãn đúng.
- Build có phông chữ lưu cùng project, ảnh sản phẩm tải lười ở danh mục và checkout giữ khóa idempotency theo payload trong cùng phiên màn hình. Đây là nền tảng để cải thiện hiệu năng và phục hồi khi gửi lại.

## Thứ tự đề xuất

1. **P1 · `$impeccable harden` luồng đặt hàng và quản trị.** Giữ ý định mua, cứu dòng giỏ chưa đồng bộ, xác thực voucher, hiển thị lỗi tải thật, hoàn tất MOCK, mở đúng chi tiết đơn và khôi phục tạo voucher, xuất CSV.
2. **P1 · `$impeccable adapt` cho checkout và tổng quan quản trị.** Đưa hai luồng về 320 px với địa chỉ, voucher và SKU dài.
3. **P1 · `$impeccable harden` khả năng truy cập và `$impeccable colorize` trạng thái thanh toán.** Nối nhãn, thông báo, focus và đạt tương phản tối thiểu.
4. **P2 · `$impeccable clarify` và `$impeccable optimize`.** Đồng bộ nhãn trạng thái, hoàn thiện danh sách đơn, phân biệt dữ liệu giả lập và giảm kích thước ảnh tải.
5. **`$impeccable polish`** sau khi sửa xong, rồi chạy lại `$impeccable audit` trên cùng bộ kịch bản.
