const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");

// =============================================
// GET - Tìm kiếm khách hàng (Phone / Name)
// =============================================
router.get("/search", async (req, res) => {
    const { keyword } = req.query;

    if (!keyword) {
        return res.json([]);
    }

    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('keyword', sql.NVarChar(100), `%${keyword.trim()}%`)
            .query`
                SELECT TOP 10 customer_id, full_name, phone, email, gender 
                FROM Customers 
                WHERE phone LIKE @keyword OR full_name LIKE @keyword
            `;

        const customers = result.recordset.map(c => ({
            id: c.customer_id,
            fullName: c.full_name,
            phone: c.phone,
            email: c.email || '',
            gender: c.gender || 'Khác'
        }));

        res.json(customers);
    } catch (err) {
        console.error("Lỗi search customers:", err);
        res.status(500).json({ success: false, message: "Lỗi tìm kiếm" });
    }
});

// =============================================
// GET - Lấy tất cả khách hàng
// =============================================
router.get("/", async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query`
            SELECT customer_id, full_name, phone, email, gender, birth, total_bookings, created_at
            FROM Customers
            ORDER BY created_at DESC
        `;

        const customers = result.recordset.map(c => ({
            id: c.customer_id,
            fullName: c.full_name,
            phone: c.phone,
            email: c.email || '',
            gender: c.gender || 'Khác',
            birth: c.birth ? c.birth.toISOString().split('T')[0] : null,
            totalBookings: c.total_bookings || 0,
            createdAt: c.created_at ? c.created_at.toISOString().split('T')[0] : ''
        }));

        res.json(customers);
    } catch (err) {
        console.error("Lỗi GET customers:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tải danh sách khách hàng"
        });
    }
});

// =============================================
// POST - Tạo khách hàng mới
// =============================================
router.post("/", async (req, res) => {
    const { fullName, phone, email, gender, birth } = req.body;

    console.log("=== TẠO KHÁCH HÀNG MỚI ===");
    console.log("Body:", req.body);

    // Validate
    if (!fullName || !phone) {
        return res.status(400).json({
            success: false,
            message: "Thiếu dữ liệu bắt buộc (fullName, phone)"
        });
    }

    try {
        const pool = await poolPromise;

        // Kiểm tra phone đã tồn tại
        const checkPhone = await pool.request()
            .input('phone', sql.NVarChar(15), phone.trim())
            .query`SELECT customer_id FROM Customers WHERE phone = @phone`;

        if (checkPhone.recordset.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Số điện thoại đã được sử dụng"
            });
        }

        // Lấy ID tiếp theo
        const seqResult = await pool.request()
            .query`SELECT NEXT VALUE FOR seq_customer_id AS nextVal`;
        const nextId = seqResult.recordset[0].nextVal;
        const newCustomerId = 'KH' + String(nextId).padStart(5, '0');

        // Insert
        await pool.request()
            .input('customer_id', sql.NVarChar(7), newCustomerId)
            .input('full_name', sql.NVarChar(100), fullName.trim())
            .input('phone', sql.NVarChar(15), phone.trim())
            .input('email', sql.NVarChar(100), email ? email.trim() : null)
            .input('gender', sql.NVarChar(10), gender || null)
            .input('birth', sql.Date, birth || null)
            .query`
                INSERT INTO Customers (customer_id, full_name, phone, email, gender, birth)
                VALUES (@customer_id, @full_name, @phone, @email, @gender, @birth)
            `;

        console.log(`✅ Tạo khách hàng thành công: ${newCustomerId}`);
        res.json({
            success: true,
            id: newCustomerId,
            message: "Thêm khách hàng thành công"
        });

    } catch (err) {
        console.error("Lỗi tạo khách hàng:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tạo khách hàng: " + err.message
        });
    }
});

// =============================================
// PUT - Sửa thông tin khách hàng
// =============================================
router.put("/:id", async (req, res) => {
    const { id } = req.params;
    const { fullName, phone, email, gender, birth } = req.body;

    console.log("=== SỬA KHÁCH HÀNG ===");
    console.log("ID:", id);
    console.log("Body:", req.body);

    try {
        const pool = await poolPromise;

        // Kiểm tra khách hàng tồn tại
        const checkResult = await pool.request()
            .input('customer_id', sql.NVarChar(7), id)
            .query`SELECT * FROM Customers WHERE customer_id = @customer_id`;

        if (checkResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy khách hàng"
            });
        }

        const currentCustomer = checkResult.recordset[0];

        // Kiểm tra phone trùng (nếu thay đổi)
        if (phone && phone !== currentCustomer.phone) {
            const checkPhone = await pool.request()
                .input('phone', sql.NVarChar(15), phone.trim())
                .query`SELECT customer_id FROM Customers WHERE phone = @phone`;

            if (checkPhone.recordset.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: "Số điện thoại đã được sử dụng"
                });
            }
        }

        // Update
        const updateResult = await pool.request()
            .input('customer_id', sql.NVarChar(7), id)
            .input('full_name', sql.NVarChar(100), fullName || currentCustomer.full_name)
            .input('phone', sql.NVarChar(15), phone || currentCustomer.phone)
            .input('email', sql.NVarChar(100), email !== undefined ? (email || null) : currentCustomer.email)
            .input('gender', sql.NVarChar(10), gender !== undefined ? (gender || null) : currentCustomer.gender)
            .input('birth', sql.Date, birth !== undefined ? (birth || null) : currentCustomer.birth)
            .query`
                UPDATE Customers
                SET full_name = @full_name,
                    phone = @phone,
                    email = @email,
                    gender = @gender,
                    birth = @birth
                WHERE customer_id = @customer_id
            `;

        if (updateResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy khách hàng để cập nhật"
            });
        }

        console.log(`✅ Sửa khách hàng thành công: ${id}`);
        res.json({
            success: true,
            message: "Cập nhật khách hàng thành công"
        });

    } catch (err) {
        console.error("❌ Lỗi sửa khách hàng:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi sửa khách hàng: " + err.message
        });
    }
});

// =============================================
// DELETE - Xóa khách hàng
// =============================================
router.delete("/:id", async (req, res) => {
    const { id } = req.params;

    try {
        const pool = await poolPromise;

        // Kiểm tra có booking nào liên quan không
        const checkResult = await pool.request()
            .input('customer_id', sql.NVarChar(7), id)
            .query`SELECT COUNT(*) AS count FROM Bookings WHERE customer_id = @customer_id`;

        if (checkResult.recordset[0].count > 0) {
            return res.status(400).json({
                success: false,
                message: "Không thể xóa khách hàng đã có lịch sử đặt vé"
            });
        }

        // Xóa khách hàng
        const deleteResult = await pool.request()
            .input('customer_id', sql.NVarChar(7), id)
            .query`DELETE FROM Customers WHERE customer_id = @customer_id`;

        if (deleteResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy khách hàng để xóa"
            });
        }

        console.log(`✅ Xóa khách hàng thành công: ${id}`);
        res.json({
            success: true,
            message: "Xóa khách hàng thành công"
        });

    } catch (err) {
        console.error("Lỗi xóa khách hàng:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi xóa khách hàng: " + err.message
        });
    }
});

module.exports = router;
