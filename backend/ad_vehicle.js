const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");

// =============================================
// GET - Lấy tất cả xe
// =============================================
router.get("/", async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query`
            SELECT * FROM Vehicles ORDER BY vehicle_id
        `;

        const vehicles = result.recordset.map(v => ({
            id: v.vehicle_id,
            licensePlate: v.vehicle_name,
            type: v.vehicle_type,
            status: v.status === 'active' ? 'Hoạt động'
                : v.status === 'maintenance' ? 'Bảo trì'
                    : 'Dừng hoạt động',
            hiddenSeats: parseHiddenSeats(v.hidden_seats, v.vehicle_id)
        }));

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
// POST - Tạo xe mới
// =============================================
router.post("/", async (req, res) => {
    const { licensePlate, type, status, hiddenSeats } = req.body;

    // Validate dữ liệu đầu vào
    if (!licensePlate || !type || !status) {
        return res.status(400).json({
            success: false,
            message: "Thiếu dữ liệu bắt buộc (licensePlate, type, status)"
        });
    }

    // Validate loại xe
    if (type !== 'ROYAL 24 CABIN' && type !== 'VIP 34 CABIN') {
        return res.status(400).json({
            success: false,
            message: "Loại xe không hợp lệ"
        });
    }

    try {
        const pool = await poolPromise;

        // Lấy ID tiếp theo từ sequence
        const seqResult = await pool.request()
            .query`SELECT NEXT VALUE FOR seq_vehicle_id AS nextVal`;
        const nextId = seqResult.recordset[0].nextVal;
        const newVehicleId = 'XE' + String(nextId).padStart(2, '0');

        // Chuyển đổi status sang format DB
        const dbStatus = convertStatusToDb(status);

        // Chuẩn bị hidden_seats
        const hiddenSeatsJson = Array.isArray(hiddenSeats)
            ? JSON.stringify(hiddenSeats)
            : '[]';

        // Insert vào database
        await pool.request()
            .input('vehicle_id', sql.NVarChar(4), newVehicleId)
            .input('vehicle_name', sql.NVarChar(100), licensePlate.trim())
            .input('vehicle_type', sql.NVarChar(20), type)
            .input('status', sql.NVarChar(20), dbStatus)
            .input('hidden_seats', sql.NVarChar(sql.MAX), hiddenSeatsJson)
            .query`
                INSERT INTO Vehicles (vehicle_id, vehicle_name, vehicle_type, status, hidden_seats) 
                VALUES (@vehicle_id, @vehicle_name, @vehicle_type, @status, @hidden_seats)
            `;

        console.log(`✅ Tạo xe mới thành công: ${newVehicleId}`);
        res.json({
            success: true,
            id: newVehicleId,
            message: "Thêm xe thành công"
        });

    } catch (err) {
        console.error("Lỗi tạo xe:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tạo xe"
        });
    }
});

// =============================================
// PUT - Sửa thông tin xe
// =============================================
router.put("/:id", async (req, res) => {
    const { id } = req.params;
    const { licensePlate, type, status, hiddenSeats } = req.body;

    console.log("=== SỬA XE ===");
    console.log("ID:", id);
    console.log("Body nhận được:", req.body);

    // Validate dữ liệu đầu vào
    if (!licensePlate || !status) {
        return res.status(400).json({
            success: false,
            message: "Thiếu dữ liệu bắt buộc (licensePlate, status)"
        });
    }

    try {
        const pool = await poolPromise;

        // Xác định loại xe sẽ sử dụng
        let vehicleTypeToUse = null;

        // 1. Nếu client gửi type hợp lệ → dùng nó
        if (type && typeof type === 'string') {
            const trimmedType = type.trim();
            if (trimmedType === 'ROYAL 24 CABIN' || trimmedType === 'VIP 34 CABIN') {
                vehicleTypeToUse = trimmedType;
                console.log("✓ Sử dụng type từ client:", vehicleTypeToUse);
            }
        }

        // 2. Nếu không có type hợp lệ từ client → lấy từ DB
        if (!vehicleTypeToUse) {
            console.log("⚠ Type không hợp lệ/thiếu từ client → lấy từ DB");

            const result = await pool.request()
                .input('vehicle_id', sql.NVarChar(4), id)
                .query`SELECT vehicle_type FROM Vehicles WHERE vehicle_id = @vehicle_id`;

            if (result.recordset.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy xe với ID: " + id
                });
            }

            vehicleTypeToUse = result.recordset[0].vehicle_type;
            console.log("✓ Sử dụng type từ DB:", vehicleTypeToUse);
        }

        // 3. Kiểm tra cuối cùng để đảm bảo có giá trị hợp lệ
        if (!vehicleTypeToUse) {
            return res.status(400).json({
                success: false,
                message: "Không xác định được loại xe hợp lệ"
            });
        }

        // Chuyển đổi status
        const dbStatus = convertStatusToDb(status);

        // BR02 + BR03: Kiểm tra nếu đổi trạng thái sang 'maintenance' hoặc 'inactive'
        if (dbStatus !== 'active') {
            const routeCheck = await pool.request()
                .input('vehicle_id', sql.NVarChar(4), id)
                .query`
                    SELECT TOP 1 1 
                    FROM Routes 
                    WHERE vehicle_id = @vehicle_id 
                    AND (
                        status = N'Đang di chuyển' -- BR02: Xe đang chạy
                        OR 
                        (departure_time > GETDATE() AND status != N'Đã hoàn thành') -- BR03: Có chuyến tương lai
                    )
                `;

            if (routeCheck.recordset.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: "Không thể ngừng hoạt động: Xe đang chạy hoặc có chuyến đi trong tương lai!"
                });
            }
        }

        // Chuẩn bị hidden_seats
        const hiddenSeatsJson = Array.isArray(hiddenSeats)
            ? JSON.stringify(hiddenSeats)
            : '[]';

        console.log("📝 Dữ liệu sẽ UPDATE:");
        console.log("  - vehicle_name:", licensePlate.trim());
        console.log("  - vehicle_type:", vehicleTypeToUse);
        console.log("  - status:", dbStatus);
        console.log("  - hidden_seats:", hiddenSeatsJson);

        // Debug sql object

        // Thực hiện UPDATE
        const updateResult = await pool.request()
            .input('vehicle_id', sql.NVarChar(4), id)
            .input('vehicle_name', sql.NVarChar(100), licensePlate.trim())
            .input('vehicle_type', sql.NVarChar(20), vehicleTypeToUse)
            .input('status', sql.NVarChar(20), dbStatus)
            .input('hidden_seats', sql.NVarChar(sql.MAX), hiddenSeatsJson)
            .query`
                UPDATE Vehicles 
                SET vehicle_name = @vehicle_name,
                    vehicle_type = @vehicle_type,
                    status = @status,
                    hidden_seats = @hidden_seats
                WHERE vehicle_id = @vehicle_id
            `;

        if (updateResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy xe để cập nhật"
            });
        }

        console.log(`✅ Sửa xe thành công: ${id}`);
        res.json({
            success: true,
            message: "Cập nhật xe thành công"
        });

    } catch (err) {
        console.error("❌ LỖI CHI TIẾT KHI SỬA XE:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi sửa xe"
        });
    }
});

// =============================================
// DELETE - Xóa xe (có kiểm tra ràng buộc)
// =============================================
router.delete("/:id", async (req, res) => {
    const { id } = req.params;

    try {
        const pool = await poolPromise;

        // Kiểm tra xe có đang được sử dụng trong Routes không
        const checkResult = await pool.request()
            .input('vehicle_id', sql.NVarChar(4), id)
            .query`SELECT COUNT(*) AS count FROM Routes WHERE vehicle_id = @vehicle_id`;

        if (checkResult.recordset[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: "Không thể xóa xe vì đang có chuyến đi sử dụng xe này"
            });
        }

        // Xóa xe
        const deleteResult = await pool.request()
            .input('vehicle_id', sql.NVarChar(4), id)
            .query`DELETE FROM Vehicles WHERE vehicle_id = @vehicle_id`;

        if (deleteResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy xe để xóa"
            });
        }

        console.log(`✅ Xóa xe thành công: ${id}`);
        res.json({
            success: true,
            message: "Xóa xe thành công"
        });

    } catch (err) {
        console.error("Lỗi xóa xe:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi xóa xe"
        });
    }
});

// =============================================
// HELPER FUNCTIONS
// =============================================

/**
 * Parse hidden_seats từ JSON string sang array
 * @param {string} hiddenSeatsStr - JSON string từ DB
 * @param {string} vehicleId - ID xe (để log lỗi)
 * @returns {Array} - Array các ghế ẩn
 */
function parseHiddenSeats(hiddenSeatsStr, vehicleId) {
    if (!hiddenSeatsStr) return [];

    try {
        const parsed = JSON.parse(hiddenSeatsStr);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        console.error(`⚠ Lỗi parse hidden_seats cho xe ${vehicleId}:`, hiddenSeatsStr);
        return [];
    }
}

/**
 * Chuyển đổi status từ client sang format DB
 * @param {string} clientStatus - Status từ client (tiếng Việt)
 * @returns {string} - Status format DB (tiếng Anh)
 */
function convertStatusToDb(clientStatus) {
    const statusMap = {
        'Hoạt động': 'active',
        'Bảo trì': 'maintenance',
        'Dừng hoạt động': 'inactive'
    };

    return statusMap[clientStatus] || 'inactive';
}

/**
 * Chuyển đổi status từ DB sang format client
 * @param {string} dbStatus - Status từ DB (tiếng Anh)
 * @returns {string} - Status format client (tiếng Việt)
 */
function convertStatusToClient(dbStatus) {
    const statusMap = {
        'active': 'Hoạt động',
        'maintenance': 'Bảo trì',
        'inactive': 'Dừng hoạt động'
    };

    return statusMap[dbStatus] || 'Dừng hoạt động';
}

module.exports = router;