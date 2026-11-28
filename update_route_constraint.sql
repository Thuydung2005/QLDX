-- =============================================
-- Script: Cập nhật CHECK constraint cho route_name
-- Mục đích: Đổi từ dấu -> sang dấu -
-- =============================================

USE BTL_SaoNghe;
GO

-- Bước 1: Xóa CHECK constraint cũ
ALTER TABLE Routes
DROP CONSTRAINT CK__Routes__route_na__5FB337D6;
GO

-- Bước 2: Thêm CHECK constraint mới với dấu -
ALTER TABLE Routes
ADD CONSTRAINT CK_Routes_route_name CHECK (route_name IN (
    N'Vinh-Hà Nội', 
    N'Vinh-Đà Nẵng', 
    N'Vinh-Huế', 
    N'Huế-Vinh', 
    N'Đà Nẵng-Vinh', 
    N'Hà Nội-Vinh'
));
GO

-- Bước 3: Cập nhật dữ liệu hiện có (nếu có)
UPDATE Routes
SET route_name = REPLACE(route_name, '->', '-')
WHERE route_name LIKE '%->%';
GO

PRINT N'✅ Đã cập nhật CHECK constraint thành công!';
PRINT N'Database hiện dùng dấu - thay vì ->';
GO
