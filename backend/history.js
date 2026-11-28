const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");

// =============================================
// GET - Lấy lịch sử đặt vé của khách hàng theo username
// =============================================
router.get("/:username", async (req, res) => {
    const { username } = req.params;

    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('username', sql.NVarChar(50), username)
            .query`
            SELECT 
                b.booking_id,
                b.booking_code,
                b.booking_date,
                b.total_seats,
                b.seat_numbers,
                b.total_amount,
                b.payment_method,
                b.payment_status,
                b.return_status,
                b.pickup_point,
                b.dropoff_point,
                r.route_name,
                FORMAT(r.departure_time, 'HH:mm dd/MM/yyyy') AS departure_time_text,
                r.price AS route_price
            FROM Bookings b
            LEFT JOIN Routes r ON b.route_id = r.route_id
            WHERE b.created_by = @username
            ORDER BY b.booking_date DESC
        `;

        const history = result.recordset.map(b => ({
            id: b.booking_id,
            code: b.booking_code,
            routeName: b.route_name || '',
            departureTime: b.departure_time_text || '',
            bookingDate: b.booking_date ? b.booking_date.toISOString() : '',
            totalSeats: b.total_seats,
            seatNumbers: b.seat_numbers,
            totalAmount: parseFloat(b.total_amount),
            paymentMethod: b.payment_method || '',
            paymentStatus: b.payment_status,
            returnStatus: b.return_status || 'Thành công',
            pickupPoint: b.pickup_point || '',
            dropoffPoint: b.dropoff_point || ''
        }));

        res.json({
            success: true,
            data: history
        });
    } catch (err) {
        console.error("Lỗi lấy lịch sử đặt vé:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi hệ thống khi tải lịch sử đặt vé"
        });
    }
});

module.exports = router;
