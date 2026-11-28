-- =============================================
-- Thêm dữ liệu mẫu vào database BTL_SaoNghe
-- Version: 3.0
-- Date: 18/12/2025
-- Cập nhật theo cấu trúc mới với sequences
-- =============================================

USE BTL_SaoNghe;
GO

-- =============================================
-- 1. THÊM TÀI KHOẢN (ACCOUNTS)
-- Password không mã hóa, role theo yêu cầu mới
-- =============================================
INSERT INTO Accounts (username, password, full_name, email, phone, role, status)
VALUES 
    ('admin', '123456', N'Nguyễn Văn Admin', 'admin@saonghe.vn', '0988456789', 'admin', 'active'),
    ('staff01', '123456', N'Trần Thị Nhân Viên', 'staff01@saonghe.vn', '0987654321', 'staff', 'active'),
    ('staff02', '123456', N'Lê Văn Nhân Viên 2', 'staff02@saonghe.vn', '0912345678', 'staff', 'active'),
    ('customer01', '123456', N'Phạm Văn Khách', 'customer01@gmail.com', '0923456789', 'customer', 'active');
GO

-- =============================================
-- 2. THÊM XE (VEHICLES)
-- Sử dụng INSERT không có DEFAULT để tự sinh vehicle_id từ sequence
-- =============================================
INSERT INTO Vehicles (vehicle_id, vehicle_name, vehicle_type, status)
VALUES 
    ('XE' + RIGHT('00' + CAST(NEXT VALUE FOR seq_vehicle_id AS VARCHAR), 2), N'Sao Nghệ 01', 'ROYAL 24 CABIN', 'active'),
    ('XE' + RIGHT('00' + CAST(NEXT VALUE FOR seq_vehicle_id AS VARCHAR), 2), N'Sao Nghệ 02', 'ROYAL 24 CABIN', 'active'),
    ('XE' + RIGHT('00' + CAST(NEXT VALUE FOR seq_vehicle_id AS VARCHAR), 2), N'Sao Nghệ 03', 'VIP 34 CABIN', 'active'),
    ('XE' + RIGHT('00' + CAST(NEXT VALUE FOR seq_vehicle_id AS VARCHAR), 2), N'Sao Nghệ 04', 'VIP 34 CABIN', 'active'),
    ('XE' + RIGHT('00' + CAST(NEXT VALUE FOR seq_vehicle_id AS VARCHAR), 2), N'Sao Nghệ 05', 'ROYAL 24 CABIN', 'maintenance');
GO

-- =============================================
-- 3. THÊM KHÁCH HÀNG (CUSTOMERS)
-- Sử dụng INSERT không có DEFAULT để tự sinh customer_id từ sequence
-- =============================================
INSERT INTO Customers (customer_id, full_name, phone, email, address, gender, total_bookings)
VALUES 
    ('KH' + RIGHT('00000' + CAST(NEXT VALUE FOR seq_customer_id AS VARCHAR), 5), N'Nguyễn Văn An', '0901234567', 'nguyenvanan@gmail.com', N'Hà Nội', 'Nam', 5),
    ('KH' + RIGHT('00000' + CAST(NEXT VALUE FOR seq_customer_id AS VARCHAR), 5), N'Trần Thị Bình', '0912345678', 'tranthibinh@gmail.com', N'Nghệ An', N'Nữ', 3),
    ('KH' + RIGHT('00000' + CAST(NEXT VALUE FOR seq_customer_id AS VARCHAR), 5), N'Lê Hoàng Cường', '0923456789', 'lehoangcuong@gmail.com', N'Hà Nội', 'Nam', 8),
    ('KH' + RIGHT('00000' + CAST(NEXT VALUE FOR seq_customer_id AS VARCHAR), 5), N'Phạm Mai Diễm', '0934567890', 'phammaidiem@gmail.com', N'Vinh', N'Nữ', 2),
    ('KH' + RIGHT('00000' + CAST(NEXT VALUE FOR seq_customer_id AS VARCHAR), 5), N'Hoàng Văn Em', '0945678901', 'hoangvanem@gmail.com', N'Đà Nẵng', 'Nam', 1);
GO

-- =============================================
-- 4. THÊM TUYẾN ĐƯỜNG (ROUTES)
-- Sử dụng INSERT không có DEFAULT để tự sinh route_id từ sequence
-- =============================================
INSERT INTO Routes (route_id, route_name, vehicle_id, departure_time, price, total_seats, available_seats, status, status_sale)
VALUES 
    -- Vinh -> Hà Nội
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Hà Nội', 'XE01', '08:00:00', 350000, 24, 18, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Hà Nội', 'XE03', '14:30:00', 380000, 34, 28, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Hà Nội', 'XE02', '20:00:00', 400000, 24, 19, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Hà Nội', 'XE04', '22:30:00', 420000, 34, 29, N'Chưa xuất bến', N'Đã mở bán vé'),
    
    -- Hà Nội -> Vinh
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Hà Nội->Vinh', 'XE01', '07:00:00', 350000, 24, 20, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Hà Nội->Vinh', 'XE03', '13:00:00', 380000, 34, 30, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Hà Nội->Vinh', 'XE02', '19:00:00', 400000, 24, 24, N'Chưa xuất bến', N'Đã mở bán vé'),
    
    -- Vinh -> Đà Nẵng
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Đà Nẵng', 'XE04', '09:00:00', 450000, 34, 32, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Đà Nẵng', 'XE01', '21:00:00', 480000, 24, 22, N'Chưa xuất bến', N'Đã mở bán vé'),
    
    -- Đà Nẵng -> Vinh
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Đà Nẵng->Vinh', 'XE03', '08:30:00', 450000, 34, 34, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Đà Nẵng->Vinh', 'XE02', '20:30:00', 480000, 24, 24, N'Chưa xuất bến', N'Chưa mở bán vé'),
    
    -- Vinh -> Huế
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Huế', 'XE04', '10:00:00', 400000, 34, 30, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Vinh->Huế', 'XE01', '22:00:00', 420000, 24, 20, N'Chưa xuất bến', N'Chưa mở bán vé'),
    
    -- Huế -> Vinh
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Huế->Vinh', 'XE03', '09:30:00', 400000, 34, 28, N'Chưa xuất bến', N'Đã mở bán vé'),
    ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS VARCHAR), 7), N'Huế->Vinh', 'XE02', '21:30:00', 420000, 24, 24, N'Chưa xuất bến', N'Chưa mở bán vé');
GO

-- =============================================
-- 5. THÊM ĐẶT VÉ MẪU (BOOKINGS)
-- Sử dụng INSERT không có DEFAULT để tự sinh booking_id từ sequence
-- =============================================
INSERT INTO Bookings (booking_id, booking_code, route_id, customer_id, total_seats, seat_numbers, total_amount, payment_method, payment_status, payment_date)
VALUES 
    ('DV' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_booking_id AS VARCHAR), 8), 'SN240001', 'CH0000001', 'KH00001', 2, '["A2", "A5"]', 700000, 'Momo', N'Đã thanh toán', GETDATE()),
    ('DV' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_booking_id AS VARCHAR), 8), 'SN240002', 'CH0000001', 'KH00002', 1, '["A9"]', 350000, N'Tiền mặt', N'Chưa thanh toán', NULL),
    ('DV' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_booking_id AS VARCHAR), 8), 'SN240003', 'CH0000002', 'KH00003', 3, '["C1-1", "A1-3", "B1-2"]', 1140000, N'Chuyển khoản', N'Đã thanh toán', GETDATE()),
    ('DV' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_booking_id AS VARCHAR), 8), 'SN240004', 'CH0000003', 'KH00004', 2, '["B1", "B4"]', 800000, 'Momo', N'Đã thanh toán', GETDATE()),
    ('DV' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_booking_id AS VARCHAR), 8), 'SN240005', 'CH0000008', 'KH00005', 1, '["A2-1"]', 450000, N'Thanh toán khi lên xe', N'Chưa thanh toán', NULL);
GO

-- =============================================
-- 6. THÊM THANH TOÁN (PAYMENTS)
-- Sử dụng INSERT không có DEFAULT để tự sinh payment_id từ sequence
-- =============================================
INSERT INTO Payments (payment_id, booking_id, payment_method, amount, transaction_id, payment_status, payment_date)
VALUES 
    ('TT' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_payment_id AS VARCHAR), 8), 'DV00000001', 'Momo', 700000, 'MM2024120100001', 'completed', GETDATE()),
    ('TT' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_payment_id AS VARCHAR), 8), 'DV00000003', N'Chuyển khoản', 1140000, 'VCB2024120100002', 'completed', GETDATE()),
    ('TT' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_payment_id AS VARCHAR), 8), 'DV00000004', 'Momo', 800000, 'MM2024120100003', 'completed', GETDATE());
GO

PRINT N'Dữ liệu mẫu đã được thêm thành công!';
GO
