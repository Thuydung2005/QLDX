-- =============================================
-- Migration: Add Advanced Booking Features
-- Thêm các cột cho Edit, Change Ticket, và History
-- =============================================

USE BTL_SaoNghe;
GO

-- Thêm các cột mới vào bảng Bookings
ALTER TABLE Bookings 
ADD history NVARCHAR(MAX) NULL,
    change_count INT DEFAULT 0,
    original_route_id NVARCHAR(9) NULL,
    original_seat_numbers NVARCHAR(MAX) NULL,
    original_amount DECIMAL(18,2) NULL,
    pickup_point NVARCHAR(200) NULL,
    dropoff_point NVARCHAR(200) NULL;
GO

-- Update existing records to set default change_count = 0
UPDATE Bookings 
SET change_count = 0 
WHERE change_count IS NULL;
GO

PRINT N'✅ Migration completed successfully!';
PRINT N'Added columns:';
PRINT N'  - history: NVARCHAR(MAX) - Lịch sử thay đổi (JSON)';
PRINT N'  - change_count: INT - Số lần đổi vé';
PRINT N'  - original_route_id: NVARCHAR(9) - Route gốc khi đổi';
PRINT N'  - original_seat_numbers: NVARCHAR(MAX) - Ghế gốc khi đổi';
PRINT N'  - original_amount: DECIMAL(18,2) - Giá gốc khi đổi';
PRINT N'  - pickup_point: NVARCHAR(200) - Điểm đón';
PRINT N'  - dropoff_point: NVARCHAR(200) - Điểm trả';
GO
