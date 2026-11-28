const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");

// =============================================
// HELPER FUNCTIONS
// =============================================

/**
 * Chuyển đổi route_name từ database sang frontend format
 * "Vinh-Hà Nội" => "Vinh - Hà Nội"
 */
function formatRouteNameForFrontend(dbRouteName) {
    if (!dbRouteName) return "";
    return dbRouteName.replace(/-(?=[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆHÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴ])/g, " - ");
}

function formatRouteNameForDb(frontendRouteName) {
    if (!frontendRouteName) return "";
    return frontendRouteName.replace(/ - /g, "-");
}

function formatStatusForFrontend(dbStatus) {
    const statusMap = {
        'Chưa xuất bến': 'Chưa xuất bến',
        'Đang di chuyển': 'Đang di chuyển',
        'Đã hoàn thành': 'Đã kết thúc chuyến'
    };
    return statusMap[dbStatus] || dbStatus;
}

function formatStatusForDb(frontendStatus) {
    const statusMap = {
        'Chưa xuất bến': 'Chưa xuất bến',
        'Đang di chuyển': 'Đang di chuyển',
        'Đã kết thúc chuyến': 'Đã hoàn thành'
    };
    return statusMap[frontendStatus] || frontendStatus;
}

function parseHiddenSeats(hiddenSeatsStr) {
    if (!hiddenSeatsStr) return [];
    try {
        const parsed = JSON.parse(hiddenSeatsStr);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function calculateActualSeats(vehicleType, hiddenSeats = []) {
    const totalSeats = vehicleType.includes('24') ? 24 : 34;
    return totalSeats - hiddenSeats.length;
}

// =============================================
// GET - Lấy tất cả chuyến xe
// =============================================
router.get("/", async (req, res) => {
    try {
        const pool = await poolPromise;

        const result = await pool.request().query`
            SELECT 
                r.route_id,
                r.route_name,
                r.vehicle_id,
                r.departure_time,
                r.price,
                r.total_seats,
                r.total_seats - ISNULL((
                    SELECT SUM(b.total_seats)
                    FROM Bookings b
                    WHERE b.route_id = r.route_id
                    AND (b.return_status IS NULL OR b.return_status <> N'Hủy vé')
                ), 0) AS calculated_available_seats,
                r.status,
                r.status_sale,
                v.vehicle_name,
                v.vehicle_type,
                v.hidden_seats,
                FORMAT(r.departure_time, 'yyyy-MM-dd') AS departure_date_str,
                FORMAT(r.departure_time, 'HH:mm') AS departure_time_str
            FROM Routes r
            LEFT JOIN Vehicles v ON r.vehicle_id = v.vehicle_id
            ORDER BY r.route_id DESC
        `;

        const routes = result.recordset.map(r => {
            return {
                id: r.route_id,
                route: formatRouteNameForFrontend(r.route_name),
                vehiclePlate: r.vehicle_name || "N/A",
                vehicleType: r.vehicle_type || "N/A",
                date: r.departure_date_str || "",
                time: r.departure_time_str || "",
                price: parseFloat(r.price),
                totalSeats: r.total_seats,
                availableSeats: r.calculated_available_seats,
                tripStatus: formatStatusForFrontend(r.status),
                statusSale: r.status_sale || 'Đã mở bán vé'
            };
        });

        res.json(routes);
    } catch (err) {
        console.error("Lỗi GET routes:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tải danh sách chuyến"
        });
    }
});

// =============================================
// GET - Lấy danh sách xe hoạt động
// =============================================
router.get("/vehicles", async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query`
            SELECT vehicle_id, vehicle_name, vehicle_type, hidden_seats
            FROM Vehicles
            WHERE status = 'active'
            ORDER BY vehicle_name
        `;

        const vehicles = result.recordset.map(v => {
            const hiddenSeats = parseHiddenSeats(v.hidden_seeds);
            const actualSeats = calculateActualSeats(v.vehicle_type, hiddenSeats);

            return {
                id: v.vehicle_id,
                licensePlate: v.vehicle_name,
                type: v.vehicle_type,
                seats: actualSeats,
                hiddenSeats: hiddenSeats
            };
        });

        res.json(vehicles);
    } catch (err) {
        console.error("Lỗi GET vehicles:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tải danh sách xe"
        });
    }
});

// =============================================
// POST - Tạo chuyến mới
// =============================================
router.post("/", async (req, res) => {
    const { route, vehiclePlate, date, time, price, tripStatus } = req.body;

    console.log("=== TẠO CHUYẾN MỚI ===");
    console.log("Body:", JSON.stringify(req.body, null, 2));

    if (!route || !vehiclePlate || !time || !price) {
        return res.status(400).json({
            success: false,
            message: "Thiếu dữ liệu bắt buộc (route, vehiclePlate, time, price)"
        });
    }

    try {
        const pool = await poolPromise;

        const vehicleResult = await pool.request()
            .input('vehicle_name', sql.NVarChar(100), vehiclePlate)
            .query`SELECT vehicle_id, vehicle_type, hidden_seats, status FROM Vehicles WHERE vehicle_name = @vehicle_name`;

        if (vehicleResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy xe với biển số: " + vehiclePlate
            });
        }

        const vehicle = vehicleResult.recordset[0];

        if (vehicle.status !== 'active') {
            return res.status(400).json({
                success: false,
                message: "Xe này đang dừng hoạt động hoặc bảo trì, không thể xếp chuyến!"
            });
        }

        const hiddenSeats = parseHiddenSeats(vehicle.hidden_seats);
        const totalSeats = calculateActualSeats(vehicle.vehicle_type, hiddenSeats);

        const seqResult = await pool.request().query`SELECT NEXT VALUE FOR seq_route_id AS nextVal`;
        const nextId = seqResult.recordset[0].nextVal;
        const newRouteId = 'CH' + String(nextId).padStart(7, '0');

        const dbRouteName = formatRouteNameForDb(route);
        const dbStatus = formatStatusForDb(tripStatus || 'Chưa xuất bến');
        const dbStatusSale = req.body.statusSale || 'Đã mở bán vé';


        // DATETIME - STRING ONLY, NO DATE OBJECT
        const timeFormatted = time.length === 5 ? time + ':00' : time;
        const datetimeString = `${date} ${timeFormatted}`;

        console.log(`[POST] Datetime string: "${datetimeString}"`);

        // VALIDATION: Check if vehicle is already booked for this time
        const duplicateCheck = await pool.request()
            .input('vehicle_id', sql.NVarChar(4), vehicle.vehicle_id)
            .input('datetime_str', sql.VarChar(50), datetimeString)
            .query`SELECT COUNT(*) as count FROM Routes WHERE vehicle_id = @vehicle_id AND departure_time = CAST(@datetime_str AS DATETIME)`;

        if (duplicateCheck.recordset[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: "Xe này đã có chuyến chạy vào thời gian này! Vui lòng chọn giờ khác hoặc xe khác."
            });
        }

        await pool.request()
            .input('route_id', sql.NVarChar(9), newRouteId)
            .input('route_name', sql.NVarChar(200), dbRouteName)
            .input('vehicle_id', sql.NVarChar(4), vehicle.vehicle_id)
            .input('datetime_str', sql.VarChar(50), datetimeString)
            .input('price', sql.Decimal(18, 2), price)
            .input('total_seats', sql.Int, totalSeats)
            .input('available_seats', sql.Int, totalSeats)
            .input('status', sql.NVarChar(20), dbStatus)
            .input('status_sale', sql.NVarChar(20), dbStatusSale)
            .query`
                INSERT INTO Routes (
                    route_id, route_name, vehicle_id, departure_time,
                    price, total_seats, available_seats, status, status_sale
                )
                VALUES (
                    @route_id, @route_name, @vehicle_id, CAST(@datetime_str AS DATETIME),
                    @price, @total_seats, @available_seats, @status, @status_sale
                )
            `;


        console.log(`✅ Tạo chuyến mới thành công: ${newRouteId}`);

        // Verify what was saved
        const verifyResult = await pool.request()
            .input('route_id', sql.NVarChar(9), newRouteId)
            .query`SELECT route_id, departure_time, FORMAT(departure_time, 'yyyy-MM-dd HH:mm:ss') AS formatted_time FROM Routes WHERE route_id = @route_id`;

        if (verifyResult.recordset.length > 0) {
            console.log(`[VERIFY] Saved in DB:`);
            console.log(`  - Raw datetime: ${verifyResult.recordset[0].departure_time}`);
            console.log(`  - Formatted: ${verifyResult.recordset[0].formatted_time}`);
        }


        res.json({
            success: true,
            id: newRouteId,
            message: "Thêm chuyến thành công"
        });

    } catch (err) {
        console.error("Lỗi tạo chuyến:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tạo chuyến: " + err.message
        });
    }
});

// =============================================
// PUT - Sửa thông tin chuyến
// =============================================
router.put("/:id", async (req, res) => {
    const { id } = req.params;
    const { route, vehiclePlate, date, time, price, tripStatus } = req.body;

    console.log("=== SỬA CHUYẾN ===");
    console.log("ID:", id);
    console.log("Body:", JSON.stringify(req.body, null, 2));

    try {
        const pool = await poolPromise;

        const checkResult = await pool.request()
            .input('route_id', sql.NVarChar(9), id)
            .query`
                SELECT 
                    *, 
                    FORMAT(departure_time, 'yyyy-MM-dd') as date_str, 
                    FORMAT(departure_time, 'HH:mm') as time_str 
                FROM Routes 
                WHERE route_id = @route_id
            `;

        if (checkResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy chuyến với ID: " + id
            });
        }

        const currentRoute = checkResult.recordset[0];

        let vehicleId = currentRoute.vehicle_id;
        let totalSeats = currentRoute.total_seats;

        if (vehiclePlate) {
            const vehicleResult = await pool.request()
                .input('vehicle_name', sql.NVarChar(100), vehiclePlate)
                .query`
                    SELECT vehicle_id, vehicle_type, hidden_seats, status
                    FROM Vehicles
                    WHERE vehicle_name = @vehicle_name
                `;

            if (vehicleResult.recordset.length > 0) {
                const vehicle = vehicleResult.recordset[0];

                if (vehicle.status !== 'active') {
                    return res.status(400).json({
                        success: false,
                        message: "Xe này đang dừng hoạt động hoặc bảo trì, không thể xếp chuyến!"
                    });
                }

                vehicleId = vehicle.vehicle_id;
                const hiddenSeats = parseHiddenSeats(vehicle.hidden_seats);
                totalSeats = calculateActualSeats(vehicle.vehicle_type, hiddenSeats);
            }
        }

        const dbRouteName = route ? formatRouteNameForDb(route) : currentRoute.route_name;
        const dbStatus = tripStatus ? formatStatusForDb(tripStatus) : currentRoute.status;
        const dbStatusSale = req.body.statusSale || currentRoute.status_sale || 'Đã mở bán vé';
        const routePrice = price !== undefined ? price : currentRoute.price;

        let datePart = date || currentRoute.date_str;
        let timePart = time || currentRoute.time_str;

        if (timePart.length === 5) timePart += ':00';

        const datetimeString = `${datePart} ${timePart}`;

        console.log(`[PUT] ID: ${id}, Datetime string: "${datetimeString}"`);

        // VALIDATION: Check for overlap (excluding current route)
        const duplicateCheck = await pool.request()
            .input('vehicle_id', sql.NVarChar(4), vehicleId)
            .input('datetime_str', sql.VarChar(50), datetimeString)
            .input('current_id', sql.NVarChar(9), id)
            .query`SELECT COUNT(*) as count FROM Routes WHERE vehicle_id = @vehicle_id AND departure_time = CAST(@datetime_str AS DATETIME) AND route_id != @current_id`;

        if (duplicateCheck.recordset[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: "Xe này đã có chuyến chạy vào thời gian này! Vui lòng chọn giờ khác hoặc xe khác."
            });
        }

        const updateResult = await pool.request()
            .input('route_id', sql.NVarChar(9), id)
            .input('route_name', sql.NVarChar(200), dbRouteName)
            .input('vehicle_id', sql.NVarChar(4), vehicleId)
            .input('datetime_str', sql.VarChar(50), datetimeString)
            .input('price', sql.Decimal(18, 2), routePrice)
            .input('total_seats', sql.Int, totalSeats)
            .input('status', sql.NVarChar(20), dbStatus)
            .input('status_sale', sql.NVarChar(20), dbStatusSale)
            .query`
                UPDATE Routes
                SET route_name = @route_name,
                    vehicle_id = @vehicle_id,
                    departure_time = CAST(@datetime_str AS DATETIME),
                    price = @price,
                    total_seats = @total_seats,
                    status = @status,
                    status_sale = @status_sale
                WHERE route_id = @route_id
            `;

        if (updateResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy chuyến để cập nhật"
            });
        }

        console.log(`✅ Sửa chuyến thành công: ${id}`);

        res.json({
            success: true,
            message: "Cập nhật chuyến thành công"
        });

    } catch (err) {
        console.error("❌ Lỗi sửa chuyến:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi sửa chuyến: " + err.message
        });
    }
});

// =============================================
// DELETE - Xóa chuyến
// =============================================
router.delete("/:id", async (req, res) => {
    const { id } = req.params;

    try {
        const pool = await poolPromise;

        const checkResult = await pool.request()
            .input('route_id', sql.NVarChar(9), id)
            .query`SELECT COUNT(*) AS count FROM Bookings WHERE route_id = @route_id`;

        if (checkResult.recordset[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: "Không thể xóa chuyến vì đã có đặt vé"
            });
        }

        const deleteResult = await pool.request()
            .input('route_id', sql.NVarChar(9), id)
            .query`DELETE FROM Routes WHERE route_id = @route_id`;

        if (deleteResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy chuyến để xóa"
            });
        }

        console.log(`✅ Xóa chuyến thành công: ${id}`);
        res.json({
            success: true,
            message: "Xóa chuyến thành công"
        });

    } catch (err) {
        console.error("Lỗi xóa chuyến:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi xóa chuyến: " + err.message
        });
    }
});

module.exports = router;
