# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Người xem demo hoặc portfolio là đối tượng chính. Họ dùng trình duyệt để trải nghiệm quy trình từ chọn một cấu hình sản phẩm và đặt hàng đến quan sát cách quản trị viên xử lý SKU, tồn kho và đơn hàng.

## Product Purpose

OrderMatrix minh họa cách một cửa hàng bán sản phẩm có nhiều cấu hình và quản lý đơn hàng trong cùng một hệ thống. Một lượt demo đạt mục tiêu khi người xem có thể chọn cấu hình cụ thể, hoàn tất quy trình đặt hàng và thấy SKU đó được quản lý như thế nào ở khu vực quản trị.

## Positioning

Một sản phẩm có thể có nhiều tổ hợp thuộc tính như màu sắc, dung lượng và RAM. Mỗi tổ hợp bán được có mã SKU, giá và tồn kho riêng. Cấu hình khách chọn ở cửa hàng xác định SKU mà giỏ hàng, đơn hàng và kho sử dụng. Khi tạo đơn, hệ thống kiểm tra và cập nhật tồn kho trong cùng giao dịch.

## Operating Context

- Người xem có thể duyệt, tìm và lọc danh mục, chọn cấu hình rồi thêm vào túi hàng. Tài khoản cho phép thanh toán, theo dõi đơn, lưu sản phẩm yêu thích và quản lý địa chỉ nhận hàng.
- Khu vực quản trị dành cho tài khoản có vai trò quản trị viên. Luồng demo có thể đi qua tạo sản phẩm và biến thể, cập nhật tồn kho, xem nhật ký kho và xử lý trạng thái đơn hàng.
- Giao diện Next.js tại `frontend/` dùng API và dữ liệu của dự án. Bản demo HTML tại `index.html` có dữ liệu dự phòng để minh họa khi API không khả dụng.

## Capabilities and Constraints

- Danh mục thiết bị và phụ kiện Apple là dữ liệu mẫu. Nền tảng có thể dùng cho nhóm sản phẩm khác thông qua danh mục và thuộc tính được cấu hình trong khu vực quản trị.
- Túi hàng của khách được lưu cục bộ và đồng bộ khi đăng nhập. Quy trình đặt hàng bao gồm chọn địa chỉ, phương thức giao hàng, phương thức thanh toán và áp dụng mã giảm giá khi đủ điều kiện.
- Khu vực quản trị quản lý sản phẩm, danh mục, thuộc tính, biến thể, kho, đơn hàng, mã giảm giá và người dùng. Đánh giá sản phẩm gắn với đơn mua đã hoàn tất.

## Brand Commitments

- Tên dự án là OrderMatrix.
- Tiếng Việt là ngôn ngữ chính của giao diện demo hiện tại.

## Evidence on Hand

- [README.md](README.md) mô tả mục tiêu kỹ thuật, kiến trúc và cách chạy dự án.
- [Dữ liệu mẫu](backend/src/database/seeds/seed.service.ts) cung cấp danh mục, sản phẩm và tổ hợp SKU để chạy demo.
- [Luồng kiểm thử thương mại](backend/test/commerce-flow.e2e-spec.ts) và [kiểm thử giỏ hàng, đơn hàng](backend/test/cart-orders.integration.e2e-spec.ts) ghi lại các hành vi chính của hệ thống.

## Product Principles

- Cho người xem tự đi qua một lượt mua hàng và tra cứu đơn để hiểu sản phẩm.
- Làm rõ cấu hình nào đang được chọn, giá của cấu hình đó và khả năng đặt mua.
- Giúp người xem đối chiếu chiếc SKU đã đặt với bản ghi tồn kho và đơn hàng trong khu vực quản trị.
- Dùng danh mục mẫu để minh họa cùng một cơ chế SKU có thể phục vụ nhiều nhóm sản phẩm.

## Accessibility & Inclusion

Demo hỗ trợ bố cục thích ứng với màn hình nhỏ, thao tác bằng bàn phím và tùy chọn giảm chuyển động.
