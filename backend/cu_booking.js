const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");
const { getHeldSeatCount } = require("./holding"); // Updated import
const { sendBookingEmail } = require("./emailService");

// =============================================
// HELPER: Format Route Name for DB
// =============================================
function formatRouteNameForDb(name) {
    if (!name) return "";
    return name.replace(/ - /g, "-");
}

// =============================================
// GET - Tìm kiếm chuyến xe cho khách hàng
// =============================================
router.get("/search", async (req, res) => {
    const { route, date } = req.query;

    if (!route || !date) {
        return res.status(400).json({
            success: false,
            message: "Vui lòng cung cấp tuyến đường và ngày đi"
        });
    }

    try {
        const dbRouteName = formatRouteNameForDb(route);
        const pool = await poolPromise;
        const result = await pool.request()
            .input('route_name', sql.NVarChar(200), dbRouteName)
            .input('date', sql.NVarChar(10), date)
            .query`
            SELECT 
                r.route_id,
                r.route_name,
                FORMAT(r.departure_time, 'HH:mm') AS departure_time_str,
                r.price,
                r.status,
                r.status_sale,
                v.vehicle_type,
                v.hidden_seats,
                (SELECT COUNT(*) FROM Bookings b 
                 WHERE b.route_id = r.route_id 
                 AND (b.return_status IS NULL OR b.return_status <> N'Hủy vé')) AS booked_count
            FROM Routes r
            LEFT JOIN Vehicles v ON r.vehicle_id = v.vehicle_id
            WHERE r.route_name = @route_name
            AND CAST(r.departure_time AS DATE) = CAST(@date AS DATE)
            AND r.status_sale = N'Đã mở bán vé'
            AND r.status = N'Chưa xuất bến'
            ORDER BY r.departure_time ASC
        `;

        const now = new Date();
        const trips = result.recordset.map(r => {
            const totalSeats = r.vehicle_type.includes('24') ? 24 : 34;
            const hiddenSeats = r.hidden_seats ? JSON.parse(r.hidden_seats) : [];
            const heldCount = getHeldSeatCount(r.route_id); // Get real-time hold count
            const availableSeats = totalSeats - r.booked_count - hiddenSeats.length - heldCount;

            return {
                id: r.route_id,
                route: r.route_name.replace('-', ' → '),
                time: r.departure_time_str,
                duration: "6h",
                type: r.vehicle_type,
                price: parseFloat(r.price),
                availableCount: Math.max(0, availableSeats), // Ensure not negative
                hiddenSeats: hiddenSeats
            };
        }).filter(trip => trip !== null);

        res.json({ success: true, trips });
    } catch (err) {
        console.error("Lỗi tìm kiếm chuyến:", err);
        res.status(500).json({ success: false, message: "Lỗi hệ thống khi tìm chuyến xe" });
    }
});

// =============================================
// GET - Lấy các ghế đã đặt của một chuyến
// =============================================
router.get("/seats/:routeId", async (req, res) => {
    const { routeId } = req.params;

    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('route_id', sql.NVarChar(9), routeId)
            .query`
            SELECT seat_numbers 
            FROM Bookings 
            WHERE route_id = @route_id 
            AND (return_status IS NULL OR return_status <> N'Hủy vé')
        `;

        let bookedSeats = [];
        result.recordset.forEach(row => {
            try {
                const seats = JSON.parse(row.seat_numbers);
                bookedSeats = bookedSeats.concat(seats);
            } catch (e) {
                const seats = row.seat_numbers.split(',');
                bookedSeats = bookedSeats.concat(seats.map(s => s.trim()));
            }
        });

        res.json({ success: true, bookedSeats: [...new Set(bookedSeats)] });
    } catch (err) {
        console.error("Lỗi lấy danh sách ghế:", err);
        res.status(500).json({ success: false, message: "Lỗi hệ thống" });
    }
});

// =============================================
// POST - Khách hàng đặt vé
// =============================================
router.post("/book", async (req, res) => {
    const { routeId, seats, customerInfo, totalAmount, paymentMethod, username } = req.body;

    if (!routeId || !seats || !customerInfo || !totalAmount) {
        return res.status(400).json({ success: false, message: "Thiếu thông tin đặt vé" });
    }

    try {
        const pool = await poolPromise;

        // --- VALIDATION: Ensure departure time is in the future ---
        const routeCheck = await pool.request()
            .input('rid', sql.NVarChar(9), routeId)
            .query`SELECT departure_time FROM Routes WHERE route_id = @rid`;

        if (routeCheck.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy chuyến xe" });
        }

        if (new Date(routeCheck.recordset[0].departure_time) < new Date()) {
            return res.status(400).json({ success: false, message: "Không thể đặt vé cho chuyến đã khởi hành" });
        }

        // 1. Lấy customer_id từ tài khoản đang đăng nhập (req.body.username)
        // Logic: Accounts(username) -> phone -> Customers(phone) -> customer_id

        let customerId = null;
        if (username) {
            const userResult = await pool.request()
                .input('username', sql.NVarChar(50), username)
                .query`
                    SELECT c.customer_id 
                    FROM Accounts a
                    JOIN Customers c ON a.phone = c.phone
                    WHERE a.username = @username
                `;
            if (userResult.recordset.length > 0) {
                customerId = userResult.recordset[0].customer_id;
            }
        }

        // Nếu không tìm thấy customerId từ account (lỗi data), ta fallback:
        // Cố gắng tìm customer theo phone trong contactInfo (nhưng không tạo mới ở đây theo yêu cầu)
        if (!customerId) {
            const checkCust = await pool.request()
                .input('phone', sql.NVarChar(15), customerInfo.phone)
                .query`SELECT customer_id FROM Customers WHERE phone = @phone`;
            if (checkCust.recordset.length > 0) {
                customerId = checkCust.recordset[0].customer_id;
            } else {
                // Trường hợp tệ nhất: User đặt vé mà không có hồ sơ Customer? 
                // Yêu cầu là "customer_id... lấy từ tài khoản đặt vé".
                // Nếu tài khoản này chưa link với Customer nào -> Cần tạo Customer?
                // Tạm thời ta tạo Customer mới nếu chưa có, để tránh lỗi FOREIGN KEY.
                const custSeq = await pool.request().query`SELECT NEXT VALUE FOR seq_customer_id AS val`;
                customerId = 'KH' + String(custSeq.recordset[0].val).padStart(5, '0');
                await pool.request()
                    .input('cid', sql.NVarChar(7), customerId)
                    .input('name', sql.NVarChar(100), customerInfo.name) // Use contact name as fallback
                    .input('phone', sql.NVarChar(15), customerInfo.phone) // Use contact phone as fallback
                    .input('email', sql.NVarChar(100), customerInfo.email || null)
                    .query`INSERT INTO Customers (customer_id, full_name, phone, email) VALUES (@cid, @name, @phone, @email)`;
            }
        }

        // 2. Tạo mã đặt vé
        const now = new Date();
        const codePrefix = 'SN' + now.toISOString().slice(2, 10).replace(/-/g, '');
        const countRes = await pool.request()
            .input('prefix', sql.NVarChar(20), codePrefix + '%')
            .query`SELECT COUNT(*) AS count FROM Bookings WHERE booking_code LIKE @prefix`;
        const bookingCode = codePrefix + String(countRes.recordset[0].count + 1).padStart(2, '0');

        // 3. Tạo ID đặt vé
        const bookSeq = await pool.request().query`SELECT NEXT VALUE FOR seq_booking_id AS val`;
        const bookingId = 'DV' + String(bookSeq.recordset[0].val).padStart(8, '0');

        // 4. Lưu Booking
        const paymentStatus = (paymentMethod === 'cash') ? 'Chưa thanh toán' : 'Đã thanh toán';
        let pMethodText = 'Tiền mặt';
        if (paymentMethod === 'momo') pMethodText = 'Momo';
        else if (paymentMethod === 'bank') pMethodText = 'Chuyển khoản';

        await pool.request()
            .input('bid', sql.NVarChar(10), bookingId)
            .input('code', sql.NVarChar(20), bookingCode)
            .input('rid', sql.NVarChar(9), routeId)
            .input('cid', sql.NVarChar(7), customerId)
            .input('tseats', sql.Int, seats.length)
            .input('snums', sql.NVarChar(sql.MAX), JSON.stringify(seats))
            .input('amount', sql.Decimal(18, 2), totalAmount)
            .input('pmethod', sql.NVarChar(50), pMethodText)
            .input('pstatus', sql.NVarChar(20), paymentStatus)
            .input('pickup', sql.NVarChar(200), customerInfo.pickup || null)
            .input('dropoff', sql.NVarChar(200), customerInfo.dropoff || null)
            .input('created_by', sql.NVarChar(50), username || null)
            // Thông tin liên hệ (người đi)
            .input('c_name', sql.NVarChar(100), customerInfo.name)
            .input('c_phone', sql.VARCHAR(15), customerInfo.phone)
            .input('c_email', sql.NVarChar(255), customerInfo.email || null)
            .query`
                INSERT INTO Bookings (
                    booking_id, booking_code, route_id, customer_id, 
                    total_seats, seat_numbers, total_amount, 
                    payment_method, payment_status, pickup_point, dropoff_point, created_by,
                    contact_name, contact_phone, contact_email
                ) VALUES (
                    @bid, @code, @rid, @cid, @tseats, @snums, @amount, @pmethod, @pstatus, @pickup, @dropoff, @created_by,
                    @c_name, @c_phone, @c_email
                )
            `;

        // 5. Gửi email xác nhận
        // Cần lấy tên tuyến và thời gian để gửi mail đẹp hơn
        const routeRes = await pool.request()
            .input('rid', sql.NVarChar(9), routeId)
            .query`SELECT route_name, departure_time FROM Routes WHERE route_id = @rid`;

        let rName = 'Chuyến xe';
        let rTime = '';
        if (routeRes.recordset.length > 0) {
            rName = routeRes.recordset[0].route_name;
            const dt = routeRes.recordset[0].departure_time;
            rTime = dt ? new Date(dt).toLocaleString('vi-VN') : '';
        }

        // Gọi hàm gửi mail (không await để không chặn response)
        sendBookingEmail(customerInfo.email, {
            code: bookingCode,
            routeName: rName,
            time: rTime,
            seats: seats,
            totalAmount: totalAmount,
            pickup: customerInfo.pickup,
            dropoff: customerInfo.dropoff
        });

        res.json({ success: true, bookingCode, message: "Đặt vé thành công!" });

    } catch (err) {
        console.error("Lỗi đặt vé:", err);
        res.status(500).json({ success: false, message: "Lỗi hệ thống khi đặt vé: " + err.message });
    }
});

module.exports = router;
