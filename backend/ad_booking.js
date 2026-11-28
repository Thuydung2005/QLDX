const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");
const { sendBookingEmail } = require("./emailService");

// =============================================
// GET - Lấy tất cả booking
// =============================================
router.get("/", async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query`
            SELECT 
                b.booking_id,
                b.booking_code,
                b.route_id,
                b.customer_id,
                b.booking_date,
                b.total_seats,
                b.seat_numbers,
                b.total_amount,
                b.payment_method,
                b.payment_status,
                b.return_status,
                b.pickup_point AS pickupPoint,
                b.dropoff_point AS dropoffPoint,
                b.history,
                b.change_count,
                b.refund_amount,
                b.original_route_id,
                b.original_seat_numbers,
                b.original_amount,
                r.route_name,
                FORMAT(r.departure_time, 'HH:mm dd/MM/yyyy') AS departure_time_text,
                r.price AS route_price,
                c.full_name AS customer_name,
                c.phone AS customer_phone
            FROM Bookings b
            LEFT JOIN Routes r ON b.route_id = r.route_id
            LEFT JOIN Customers c ON b.customer_id = c.customer_id
            ORDER BY b.booking_date DESC
        `;

        const bookings = result.recordset.map(b => {
            return {
                id: b.booking_id,
                code: b.booking_code,
                routeId: b.route_id,
                customerId: b.customer_id,
                customerName: b.customer_name || '',
                customerPhone: b.customer_phone || '',
                routeName: b.route_name || '',
                departureTime: b.departure_time_text || '',
                bookingDate: b.booking_date ? b.booking_date.toISOString() : '',
                totalSeats: b.total_seats,
                seatNumbers: b.seat_numbers, // JSON string
                totalAmount: parseFloat(b.total_amount),
                paymentMethod: b.payment_method || '',
                paymentStatus: b.payment_status,
                returnStatus: b.return_status || null,
                pickupPoint: b.pickupPoint || '',
                dropoffPoint: b.dropoffPoint || '',
                history: b.history || null,
                change_count: b.change_count || 0,
                refundAmount: b.refund_amount ? parseFloat(b.refund_amount) : 0,
                originalRouteId: b.original_route_id || null,
                originalSeatNumbers: b.original_seat_numbers || null,
                originalAmount: b.original_amount ? parseFloat(b.original_amount) : null
            };
        });

        res.json(bookings);
    } catch (err) {
        console.error("Lỗi GET bookings:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tải danh sách đặt vé"
        });
    }
});

// =============================================
// POST - Tạo booking mới
// =============================================
router.post("/", async (req, res) => {
    const { routeId, customerId, customerName, customerPhone, seatNumbers, totalAmount, paymentMethod, paymentStatus, pickupPoint, dropoffPoint } = req.body;

    console.log("=== TẠO BOOKING MỚI ===");
    console.log("Body:", req.body);

    // Validate
    if (!routeId || !seatNumbers || !totalAmount) {
        return res.status(400).json({
            success: false,
            message: "Thiếu dữ liệu bắt buộc (routeId, seatNumbers, totalAmount)"
        });
    }

    try {
        const pool = await poolPromise;

        // Parse seat numbers
        const seats = Array.isArray(seatNumbers) ? seatNumbers : JSON.parse(seatNumbers);
        const totalSeats = seats.length;

        // Generate booking code
        const now = new Date();
        const dateStr = now.toISOString().slice(2, 10).replace(/-/g, '');
        const countResult = await pool.request()
            .input('datePrefix', sql.NVarChar(20), 'SN' + dateStr + '%')
            .query`SELECT COUNT(*) AS count FROM Bookings WHERE booking_code LIKE @datePrefix`;
        const seq = String(countResult.recordset[0].count + 1).padStart(2, '0');
        const bookingCode = `SN${dateStr}${seq}`;

        // Get next ID
        const seqResult = await pool.request()
            .query`SELECT NEXT VALUE FOR seq_booking_id AS nextVal`;
        const nextId = seqResult.recordset[0].nextVal;
        const newBookingId = 'DV' + String(nextId).padStart(8, '0');

        // Handle customer - find or create
        const { saveNewCustomer, customerEmail } = req.body;
        let finalCustomerId = customerId;

        // Logic:
        // 1. Nếu saveNewCustomer = true -> Tạo Customer mới -> Gán finalCustomerId = ID mới
        // 2. Ngược lại -> Dùng customerId đã chọn (nếu có). 
        //    (Nếu không chọn mà cũng ko tạo mới? -> Chặn ở frontend hoặc để null nếu cho phép khách vãng lai)

        if (saveNewCustomer) {
            console.log("Creating NEW customer as requested...");
            const custSeqResult = await pool.request()
                .query`SELECT NEXT VALUE FOR seq_customer_id AS nextVal`;
            const custNextId = custSeqResult.recordset[0].nextVal;
            finalCustomerId = 'KH' + String(custNextId).padStart(5, '0');

            await pool.request()
                .input('customer_id', sql.NVarChar(7), finalCustomerId)
                .input('full_name', sql.NVarChar(100), customerName.trim())
                .input('phone', sql.NVarChar(15), customerPhone.trim())
                .input('email', sql.NVarChar(100), customerEmail || null)
                .input('gender', sql.NVarChar(10), req.body.customerGender || null)
                .query`
                    INSERT INTO Customers (customer_id, full_name, phone, email, gender)
                    VALUES (@customer_id, @full_name, @phone, @email, @gender)
                `;
            console.log("New Customer Created:", finalCustomerId);
        } else {
            // Dùng customerId gửi lên (từ dropdown chọn).
            // Nếu customerId rỗng (ví dụ nhập tay nhưng ko chọn, ko bấm save), ta có thể
            // tự động tìm theo SĐT để gán (nếu muốn thông minh), hoặc để null.
            // Ở đây ta ưu tiên tìm lại theo SĐT nếu customerId chưa có:
            if (!finalCustomerId && customerPhone) {
                const customerResult = await pool.request()
                    .input('phone', sql.NVarChar(15), customerPhone.trim())
                    .query`SELECT customer_id FROM Customers WHERE phone = @phone`;
                if (customerResult.recordset.length > 0) {
                    finalCustomerId = customerResult.recordset[0].customer_id;
                }
            }
        }

        // --- VALIDATION ADDED ---
        if (!finalCustomerId) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng chọn khách hàng có sẵn hoặc bấm 'Thêm khách hàng' để tạo mới."
            });
        }

        // Validate that the route departure time is not in the past
        const routeInfo = await pool.request()
            .input('route_id', sql.NVarChar(9), routeId)
            .query`SELECT departure_time FROM Routes WHERE route_id = @route_id`;
        if (routeInfo.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy chuyến xe" });
        }
        const departureTime = new Date(routeInfo.recordset[0].departure_time);
        if (departureTime < new Date()) {
            return res.status(400).json({ success: false, message: "Không thể đặt vé cho chuyến đã khởi hành" });
        }
        // Insert booking
        await pool.request()
            .input('booking_id', sql.NVarChar(10), newBookingId)
            .input('booking_code', sql.NVarChar(20), bookingCode)
            .input('route_id', sql.NVarChar(9), routeId)
            .input('customer_id', sql.NVarChar(7), finalCustomerId)
            .input('total_seats', sql.Int, totalSeats)
            .input('seat_numbers', sql.NVarChar(sql.MAX), JSON.stringify(seats))
            .input('total_amount', sql.Decimal(18, 2), totalAmount)
            .input('payment_method', sql.NVarChar(50), paymentMethod || null)
            .input('payment_status', sql.NVarChar(20), paymentStatus || 'Chưa thanh toán')
            .input('pickupPoint', sql.NVarChar(200), pickupPoint || null)
            .input('dropoffPoint', sql.NVarChar(200), dropoffPoint || null)
            .input('c_name', sql.NVarChar(100), customerName)
            .input('c_phone', sql.VARCHAR(15), customerPhone)
            .input('c_email', sql.NVarChar(255), customerEmail || null)
            .query`
                INSERT INTO Bookings (
                    booking_id, booking_code, route_id, customer_id, total_seats,
                    seat_numbers, total_amount, payment_method, payment_status, pickup_point, dropoff_point,
                    contact_name, contact_phone, contact_email
                )
                VALUES (
                    @booking_id, @booking_code, @route_id, @customer_id, @total_seats,
                    @seat_numbers, @total_amount, @payment_method, @payment_status, @pickupPoint, @dropoffPoint,
                    @c_name, @c_phone, @c_email
                )
            `;

        // Update route available seats
        await pool.request()
            .input('route_id', sql.NVarChar(9), routeId)
            .input('seats_to_subtract', sql.Int, totalSeats)
            .query`
                UPDATE Routes
                SET available_seats = available_seats - @seats_to_subtract
                WHERE route_id = @route_id
            `;

        // Update customer total_bookings
        if (finalCustomerId) {
            await pool.request()
                .input('customer_id', sql.NVarChar(7), finalCustomerId)
                .query`
                    UPDATE Customers
                    SET total_bookings = total_bookings + 1
                    WHERE customer_id = @customer_id
                `;
        }

        console.log(`✅ Tạo booking thành công: ${newBookingId} - ${bookingCode}`);
        res.json({
            success: true,
            id: newBookingId,
            code: bookingCode,
            message: "Đặt vé thành công"
        });

    } catch (err) {
        console.error("Lỗi tạo booking:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tạo booking: " + err.message
        });
    }
});

// =============================================
// DELETE - Xóa booking
// =============================================
router.delete("/:id", async (req, res) => {
    const { id } = req.params;

    try {
        const pool = await poolPromise;

        // Get booking info
        const bookingResult = await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .query`SELECT * FROM Bookings WHERE booking_id = @booking_id`;

        if (bookingResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy booking"
            });
        }

        const booking = bookingResult.recordset[0];

        // Delete booking
        await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .query`DELETE FROM Bookings WHERE booking_id = @booking_id`;

        // Return seats to route
        await pool.request()
            .input('route_id', sql.NVarChar(9), booking.route_id)
            .input('seats_to_add', sql.Int, booking.total_seats)
            .query`
                UPDATE Routes
                SET available_seats = available_seats + @seats_to_add
                WHERE route_id = @route_id
            `;

        // Update customer total_bookings
        if (booking.customer_id) {
            await pool.request()
                .input('customer_id', sql.NVarChar(7), booking.customer_id)
                .query`
                    UPDATE Customers
                    SET total_bookings = CASE WHEN total_bookings > 0 THEN total_bookings - 1 ELSE 0 END
                    WHERE customer_id = @customer_id
                `;
        }

        console.log(`✅ Xóa booking thành công: ${id}`);
        res.json({
            success: true,
            message: "Xóa booking thành công"
        });

    } catch (err) {
        console.error("Lỗi xóa booking:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi xóa booking: " + err.message
        });
    }
});

// =============================================
// PUT - Edit booking (update info, change seats)
// =============================================
router.put("/:id", async (req, res) => {
    const { id } = req.params;
    const { customerName, customerPhone, seatNumbers, paymentMethod, paymentStatus, pickupPoint, dropoffPoint } = req.body;

    console.log("=== EDIT BOOKING ===");
    console.log("ID:", id);
    console.log("Body:", req.body);

    try {
        const pool = await poolPromise;

        // Get current booking
        const currentResult = await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .query`SELECT * FROM Bookings WHERE booking_id = @booking_id`;

        if (currentResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy booking"
            });
        }

        const current = currentResult.recordset[0];

        // Check if cancelled
        if (current.return_status === 'Hủy vé') {
            return res.status(400).json({
                success: false,
                message: "Không thể sửa vé đã hủy"
            });
        }

        const oldSeats = JSON.parse(current.seat_numbers || '[]');
        const newSeats = seatNumbers || oldSeats;
        const seatsChanged = JSON.stringify(oldSeats.sort()) !== JSON.stringify(newSeats.sort());

        let totalAmount = current.total_amount;

        // Handle seat changes
        if (seatsChanged) {
            // Return old seats
            await pool.request()
                .input('route_id', sql.NVarChar(9), current.route_id)
                .input('seats_to_add', sql.Int, oldSeats.length)
                .query`
                    UPDATE Routes
                    SET available_seats = available_seats + @seats_to_add
                    WHERE route_id = @route_id
                `;

            // Check new seats available
            const routeResult = await pool.request()
                .input('route_id', sql.NVarChar(9), current.route_id)
                .query`SELECT available_seats, price FROM Routes WHERE route_id = @route_id`;

            if (routeResult.recordset[0].available_seats < newSeats.length) {
                return res.status(400).json({
                    success: false,
                    message: "Không đủ ghế trống"
                });
            }

            // Book new seats
            await pool.request()
                .input('route_id', sql.NVarChar(9), current.route_id)
                .input('seats_to_subtract', sql.Int, newSeats.length)
                .query`
                    UPDATE Routes
                    SET available_seats = available_seats - @seats_to_subtract
                    WHERE route_id = @route_id
                `;

            totalAmount = newSeats.length * routeResult.recordset[0].price;
        }

        // Parse existing history
        const history = current.history ? JSON.parse(current.history) : [];
        const details = seatsChanged
            ? `Đổi ghế từ [${oldSeats.join(', ')}] sang [${newSeats.join(', ')}]`
            : 'Cập nhật thông tin vé';

        history.push({
            action: 'Sửa thông tin',
            time: new Date().toLocaleString('vi-VN'),
            details: details
        });

        // Update booking
        await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .input('seat_numbers', sql.NVarChar(sql.MAX), JSON.stringify(newSeats))
            .input('total_seats', sql.Int, newSeats.length)
            .input('total_amount', sql.Decimal(18, 2), totalAmount)
            .input('payment_method', sql.NVarChar(50), paymentMethod || current.payment_method)
            .input('payment_status', sql.NVarChar(20), paymentStatus || current.payment_status)
            .input('pickup_point', sql.NVarChar(200), pickupPoint !== undefined ? pickupPoint : current.pickup_point)
            .input('dropoff_point', sql.NVarChar(200), dropoffPoint !== undefined ? dropoffPoint : current.dropoff_point)
            .input('history', sql.NVarChar(sql.MAX), JSON.stringify(history))
            .query`
                UPDATE Bookings
                SET seat_numbers = @seat_numbers,
                    total_seats = @total_seats,
                    total_amount = @total_amount,
                    payment_method = @payment_method,
                    payment_status = @payment_status,
                    pickup_point = @pickup_point,
                    dropoff_point = @dropoff_point,
                    history = @history
                WHERE booking_id = @booking_id
            `;

        console.log(`✅ Edit booking thành công: ${id}`);
        res.json({
            success: true,
            message: "Cập nhật booking thành công"
        });

    } catch (err) {
        console.error("Lỗi edit booking:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server: " + err.message
        });
    }
});

// =============================================
// PATCH - Change ticket (đổi chuyến)
// =============================================
router.patch("/:id/change", async (req, res) => {
    const { id } = req.params;
    const { newRouteId, newSeatNumbers } = req.body;

    console.log("=== CHANGE TICKET ===");
    console.log("ID:", id);
    console.log("New Route:", newRouteId);

    try {
        const pool = await poolPromise;

        // Get current booking
        const currentResult = await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .query`SELECT * FROM Bookings WHERE booking_id = @booking_id`;

        if (currentResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy booking" });
        }

        const current = currentResult.recordset[0];

        // Validations
        if (current.change_count >= 1) {
            return res.status(400).json({ success: false, message: "Vé đã đổi 1 lần, không thể đổi thêm" });
        }
        if (current.return_status === 'Hủy vé') {
            return res.status(400).json({ success: false, message: "Không thể đổi vé đã hủy" });
        }

        // Get new route info with dynamic available seats
        const newRouteResult = await pool.request()
            .input('route_id', sql.NVarChar(9), newRouteId)
            .query`
                SELECT 
                    r.*,
                    r.total_seats - ISNULL((
                        SELECT SUM(b.total_seats)
                        FROM Bookings b
                        WHERE b.route_id = r.route_id
                        AND (b.return_status IS NULL OR b.return_status <> N'Hủy vé')
                    ), 0) AS calculated_available_seats
                FROM Routes r
                WHERE r.route_id = @route_id
            `;

        if (newRouteResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy chuyến mới" });
        }

        const newRoute = newRouteResult.recordset[0];

        if (newRoute.calculated_available_seats < newSeatNumbers.length) {
            return res.status(400).json({ success: false, message: "Chuyến mới không đủ ghế" });
        }

        // Get old route info for history
        const oldRouteResult = await pool.request()
            .input('route_id', sql.NVarChar(9), current.route_id)
            .query`
                SELECT 
                    route_name, 
                    FORMAT(departure_time, 'HH:mm dd/MM/yyyy') AS time_text,
                    price 
                FROM Routes 
                WHERE route_id = @route_id
            `;
        const oldRoute = oldRouteResult.recordset[0];
        const oldRouteName = oldRoute?.route_name || current.route_id;
        const oldRouteTime = oldRoute?.time_text || '';
        const oldRoutePrice = oldRoute?.price ? oldRoute.price.toLocaleString('vi-VN') + 'đ' : '';

        const oldSeats = JSON.parse(current.seat_numbers);

        // Return old seats to old route
        await pool.request()
            .input('route_id', sql.NVarChar(9), current.route_id)
            .input('seats_to_add', sql.Int, oldSeats.length)
            .query`UPDATE Routes SET available_seats = available_seats + @seats_to_add WHERE route_id = @route_id`;

        // Book new seats on new route
        await pool.request()
            .input('route_id', sql.NVarChar(9), newRouteId)
            .input('seats_to_subtract', sql.Int, newSeatNumbers.length)
            .query`UPDATE Routes SET available_seats = available_seats - @seats_to_subtract WHERE route_id = @route_id`;

        // Calculate amounts
        const newAmount = newSeatNumbers.length * newRoute.price;
        const priceDifference = current.total_amount - newAmount; // Positive = refund, Negative = pay extra

        // Only calculate refund if already paid
        let refundToSave = 0;
        let refundText = "";

        if (current.payment_status === 'Đã thanh toán') {

            if (priceDifference > 0) {
                // Hoàn tiền
                refundToSave = priceDifference;
                refundText = `Hoàn tiền: ${priceDifference.toLocaleString('vi-VN')}đ`;

            } else if (priceDifference < 0) {
                // Trả thêm + 10% phí đổi vé
                const extraAmount = Math.abs(priceDifference);
                const changeFee = extraAmount * 0.1; // 10% phí đổi vé
                const totalExtra = extraAmount + changeFee;

                refundToSave = -totalExtra;
                refundText = `Trả thêm: ${totalExtra.toLocaleString('vi-VN')}đ (bao gồm phí đổi vé 10%)`;

            } else {
                refundToSave = 0;
                refundText = 'Không chênh lệch';
            }

        } else {
            refundToSave = 0;
            refundText = "Cập nhật giá mới (Chưa thanh toán)";
        }

        // Update history
        const history = current.history ? JSON.parse(current.history) : [];
        const newRouteTime = newRoute.departure_time ? new Date(newRoute.departure_time).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
        const newRoutePrice = newRoute.price ? newRoute.price.toLocaleString('vi-VN') + 'đ' : '';

        history.push({
            action: 'Đổi vé',
            time: new Date().toLocaleString('vi-VN'),
            details: `Đổi từ: ${oldRouteName} [${oldRouteTime}] (${oldSeats.join(', ')}) - Giá: ${oldRoutePrice} \n` +
                `Sang: ${newRoute.route_name} [${newRouteTime}] (${newSeatNumbers.join(', ')}) - Giá: ${newRoutePrice}`,
            refund: refundText
        });

        // Update booking
        await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .input('route_id', sql.NVarChar(9), newRouteId)
            .input('seat_numbers', sql.NVarChar(sql.MAX), JSON.stringify(newSeatNumbers))
            .input('total_seats', sql.Int, newSeatNumbers.length)
            .input('total_amount', sql.Decimal(18, 2), newAmount)
            .input('change_count', sql.Int, 1)
            .input('return_status', sql.NVarChar(20), 'Đổi vé')
            .input('original_route_id', sql.NVarChar(9), current.original_route_id || current.route_id)
            .input('original_seat_numbers', sql.NVarChar(sql.MAX), current.original_seat_numbers || JSON.stringify(oldSeats))
            .input('original_amount', sql.Decimal(18, 2), current.original_amount || current.total_amount)
            .input('refund_amount', sql.Decimal(18, 2), refundToSave)
            .input('history', sql.NVarChar(sql.MAX), JSON.stringify(history))
            .query`
                UPDATE Bookings
                SET route_id = @route_id,
                    seat_numbers = @seat_numbers,
                    total_seats = @total_seats,
                    total_amount = @total_amount,
                    change_count = @change_count,
                    return_status = @return_status,
                    original_route_id = @original_route_id,
                    original_seat_numbers = @original_seat_numbers,
                    original_amount = @original_amount,
                    refund_amount = @refund_amount,
                    history = @history
                WHERE booking_id = @booking_id
            `;

        console.log(`✅ Đổi vé thành công: ${id}`);
        res.json({
            success: true,
            message: "Đổi vé thành công",
            refund: refundToSave,
            newAmount: newAmount
        });

    } catch (err) {
        console.error("Lỗi đổi vé:", err);
        res.status(500).json({ success: false, message: "Lỗi server: " + err.message });
    }
});

// =============================================
// PATCH - Cancel ticket (hủy vé)
// =============================================
router.patch("/:id/cancel", async (req, res) => {
    const { id } = req.params;

    try {
        const pool = await poolPromise;

        // Get booking and route info
        const result = await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .query`
                SELECT b.*, r.departure_time, r.status AS route_status
                FROM Bookings b
                LEFT JOIN Routes r ON b.route_id = r.route_id
                WHERE b.booking_id = @booking_id
            `;

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Không tìm thấy booking" });
        }

        const booking = result.recordset[0];

        if (booking.return_status === 'Hủy vé') {
            return res.status(400).json({ success: false, message: "Vé đã hủy rồi" });
        }

        // Check route status before allowing cancellation
        if (booking.route_status !== 'Chưa xuất bến') {
            return res.status(400).json({ success: false, message: "Chỉ được hủy vé cho chuyến có trạng thái 'Chưa xuất bến'" });
        }
        // Calculate refund based on cancellation time
        // 100% if cancelled >6 hours before departure
        const now = new Date();
        const departureTime = booking.departure_time;
        const hoursUntilDeparture = (departureTime - now) / (1000 * 60 * 60);

        const refundPercentage = hoursUntilDeparture >= 6 ? 1.0 : 0.0;
        const refund = booking.total_amount * refundPercentage;

        // Return seats
        const seats = JSON.parse(booking.seat_numbers);
        await pool.request()
            .input('route_id', sql.NVarChar(9), booking.route_id)
            .input('seats_to_add', sql.Int, seats.length)
            .query`UPDATE Routes SET available_seats = available_seats + @seats_to_add WHERE route_id = @route_id`;

        // Update customer total_bookings
        if (booking.customer_id) {
            await pool.request()
                .input('customer_id', sql.NVarChar(7), booking.customer_id)
                .query`
                    UPDATE Customers
                    SET total_bookings = CASE WHEN total_bookings > 0 THEN total_bookings - 1 ELSE 0 END
                    WHERE customer_id = @customer_id
                `;
        }

        // Update history
        const history = booking.history ? JSON.parse(booking.history) : [];
        history.push({
            action: 'Hủy vé',
            time: new Date().toLocaleString('vi-VN'),
            details: `Hủy vé bởi admin. Còn ${hoursUntilDeparture.toFixed(1)}h đến giờ khởi hành`,
            refund: `Hoàn tiền ${refundPercentage * 100}%: ${refund.toLocaleString('vi-VN')}đ`
        });

        // Update booking
        await pool.request()
            .input('booking_id', sql.NVarChar(10), id)
            .input('return_status', sql.NVarChar(20), 'Hủy vé')
            .input('refund_amount', sql.Decimal(18, 2), refund)
            .input('history', sql.NVarChar(sql.MAX), JSON.stringify(history))
            .query`
                UPDATE Bookings
                SET return_status = @return_status,
                    refund_amount = @refund_amount,
                    history = @history
                WHERE booking_id = @booking_id
            `;

        console.log(`✅ Hủy vé thành công: ${id}, refund ${refundPercentage * 100}%`);
        res.json({
            success: true,
            message: "Hủy vé thành công",
            refund: refund,
            refundPercentage: refundPercentage * 100
        });

    } catch (err) {
        console.error("Lỗi hủy vé:", err);
        res.status(500).json({ success: false, message: "Lỗi server: " + err.message });
    }
});

module.exports = router;
