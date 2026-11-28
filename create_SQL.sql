-- =============================================
-- Tạo cơ sở dữ liệu quản lý xe khách Sao Nghệ
-- SQL Server Database Schema
-- Version: 3.0
-- Date: 18/12/2025
-- =============================================

-- Tạo database
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'BTL_SaoNghe')
BEGIN
    CREATE DATABASE BTL_SaoNghe;
END
GO

USE BTL_SaoNghe;
GO

-- =============================================
-- TẠO SEQUENCES TRƯỚC
-- =============================================

-- Sequence cho customer_id
IF NOT EXISTS (SELECT * FROM sys.sequences WHERE name = 'seq_customer_id')
BEGIN
    CREATE SEQUENCE seq_customer_id START WITH 1 INCREMENT BY 1;
END
GO

-- Sequence cho vehicle_id
IF NOT EXISTS (SELECT * FROM sys.sequences WHERE name = 'seq_vehicle_id')
BEGIN
    CREATE SEQUENCE seq_vehicle_id START WITH 1 INCREMENT BY 1;
END
GO

-- Sequence cho route_id
IF NOT EXISTS (SELECT * FROM sys.sequences WHERE name = 'seq_route_id')
BEGIN
    CREATE SEQUENCE seq_route_id START WITH 1 INCREMENT BY 1;
END
GO

-- Sequence cho booking_id
IF NOT EXISTS (SELECT * FROM sys.sequences WHERE name = 'seq_booking_id')
BEGIN
    CREATE SEQUENCE seq_booking_id START WITH 1 INCREMENT BY 1;
END
GO

-- Sequence cho payment_id
IF NOT EXISTS (SELECT * FROM sys.sequences WHERE name = 'seq_payment_id')
BEGIN
    CREATE SEQUENCE seq_payment_id START WITH 1 INCREMENT BY 1;
END
GO

-- =============================================
-- 1. BẢNG TÀI KHOẢN (ACCOUNTS)
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Accounts')
BEGIN
    CREATE TABLE Accounts (
        username NVARCHAR(50) PRIMARY KEY,
        password NVARCHAR(255) NOT NULL,
        full_name NVARCHAR(100) NOT NULL,
        email NVARCHAR(100) UNIQUE NOT NULL,
        phone NVARCHAR(15) NOT NULL,
        role NVARCHAR(20) NOT NULL CHECK (role IN ('admin', 'staff', 'customer')),
        status NVARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked')),
        created_at DATETIME DEFAULT GETDATE()
    );
END
GO

-- =============================================
-- 2. BẢNG KHÁCH HÀNG (CUSTOMERS)
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Customers')
BEGIN
    CREATE TABLE Customers (
        customer_id NVARCHAR(7) PRIMARY KEY DEFAULT ('KH' + RIGHT('00000' + CAST(NEXT VALUE FOR seq_customer_id AS NVARCHAR), 5)),
        full_name NVARCHAR(100) NOT NULL,
        phone NVARCHAR(15) UNIQUE NOT NULL,
        birth DATE NULL,
        email NVARCHAR(100) NULL,
        gender NVARCHAR(10) NULL CHECK (gender IN ('Nam', N'Nữ', 'Khác')),
        total_bookings INT DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE()
    );
END
GO

-- =============================================
-- 3. BẢNG XE (VEHICLES)
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Vehicles')
BEGIN
    CREATE TABLE Vehicles (
        vehicle_id NVARCHAR(4) PRIMARY KEY DEFAULT ('XE' + RIGHT('00' + CAST(NEXT VALUE FOR seq_vehicle_id AS NVARCHAR), 2)),
        vehicle_name NVARCHAR(100) NOT NULL,
        vehicle_type NVARCHAR(20) NOT NULL CHECK (vehicle_type IN ('ROYAL 24 CABIN', 'VIP 34 CABIN')),
        status NVARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'inactive')),
        hidden_seats NVARCHAR(MAX) NULL,
        created_at DATETIME DEFAULT GETDATE()
    );
END
GO

-- =============================================
-- 4. BẢNG TUYẾN ĐƯỜNG (ROUTES)
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Routes')
BEGIN
    CREATE TABLE Routes (
        route_id NVARCHAR(9) PRIMARY KEY DEFAULT ('CH' + RIGHT('0000000' + CAST(NEXT VALUE FOR seq_route_id AS NVARCHAR), 7)),
        route_name NVARCHAR(200) NOT NULL CHECK (route_name IN (
            N'Vinh-Hà Nội', 
            N'Vinh-Đà Nẵng', 
            N'Vinh-Huế', 
            N'Huế-Vinh', 
            N'Đà Nẵng-Vinh', 
            N'Hà Nội-Vinh'
        )),
        vehicle_id NVARCHAR(4) NOT NULL,
        departure_time DATETIME NOT NULL,
        price DECIMAL(18,2) NOT NULL,
        total_seats INT NOT NULL,
        available_seats INT NOT NULL,
        status NVARCHAR(20) NOT NULL DEFAULT N'Chưa xuất bến' CHECK (status IN (N'Chưa xuất bến', N'Đang di chuyển', N'Đã hoàn thành')),
        status_sale NVARCHAR(20) NOT NULL DEFAULT N'Đã mở bán vé' CHECK (status_sale IN (N'Đã mở bán vé', N'Chưa mở bán vé')),
        created_at DATETIME DEFAULT GETDATE(),
        FOREIGN KEY (vehicle_id) REFERENCES Vehicles(vehicle_id)
    );
END
GO

-- =============================================
-- 5. BẢNG ĐẶT VÉ (BOOKINGS)
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Bookings')
BEGIN
    CREATE TABLE Bookings (
        booking_id NVARCHAR(10) PRIMARY KEY DEFAULT ('DV' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_booking_id AS NVARCHAR), 8)),
        booking_code NVARCHAR(20) UNIQUE NOT NULL,
        route_id NVARCHAR(9) NOT NULL,
        customer_id NVARCHAR(7) NOT NULL,
        booking_date DATETIME DEFAULT GETDATE(),
        total_seats INT NOT NULL,
        seat_numbers NVARCHAR(MAX) NOT NULL,
        total_amount DECIMAL(18,2) NOT NULL,
        payment_method NVARCHAR(50) NULL CHECK (payment_method IN ('Momo', N'Chuyển khoản', N'Thanh toán khi lên xe', N'Tiền mặt', 'COD')),
        payment_status NVARCHAR(20) NOT NULL DEFAULT N'Chưa thanh toán' CHECK (payment_status IN (N'Chưa thanh toán', N'Đã thanh toán')),
        return_status NVARCHAR(20) NULL CHECK (return_status IN (N'Đổi vé', N'Hủy vé')),
        payment_date DATETIME NULL,
        pickup_point NVARCHAR(200) NULL,
        dropoff_point NVARCHAR(200) NULL,
        refund_amount DECIMAL(18,2) NULL,
        history NVARCHAR(MAX) NULL,
        change_count INT DEFAULT 0,
        original_route_id NVARCHAR(9) NULL,
        original_seat_numbers NVARCHAR(MAX) NULL,
        original_amount DECIMAL(18,2) NULL,
        created_by NVARCHAR(50) NULL,
        created_at DATETIME DEFAULT GETDATE(),
        FOREIGN KEY (route_id) REFERENCES Routes(route_id),
        FOREIGN KEY (customer_id) REFERENCES Customers(customer_id),
        FOREIGN KEY (created_by) REFERENCES Accounts(username)
    );
END
GO

-- =============================================
-- 6. BẢNG THANH TOÁN (PAYMENTS)
-- =============================================
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Payments')
BEGIN
    CREATE TABLE Payments (
        payment_id NVARCHAR(10) PRIMARY KEY DEFAULT ('TT' + RIGHT('00000000' + CAST(NEXT VALUE FOR seq_payment_id AS NVARCHAR), 8)),
        booking_id NVARCHAR(10) NOT NULL,
        payment_method NVARCHAR(50) NOT NULL CHECK (payment_method IN ('Momo', N'Chuyển khoản', N'Thanh toán khi lên xe')),
        amount DECIMAL(18,2) NOT NULL,
        transaction_id NVARCHAR(100) NULL,
        payment_status NVARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
        payment_date DATETIME DEFAULT GETDATE(),
        payment_details NVARCHAR(MAX) NULL,
        created_at DATETIME DEFAULT GETDATE(),
        FOREIGN KEY (booking_id) REFERENCES Bookings(booking_id)
    );
END
GO


PRINT N'Cơ sở dữ liệu đã được tạo thành công!';
GO
