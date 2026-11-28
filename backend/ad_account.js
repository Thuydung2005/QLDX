const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");

// =============================================
// HELPER FUNCTIONS
// =============================================

/**
 * Chuyển đổi role từ database sang frontend
 * 'admin' => 'Quản lý', 'staff' => 'Nhân viên', 'customer' => 'Khách hàng'
 */
function formatRoleForFrontend(dbRole) {
    const roleMap = {
        'admin': 'Quản lý',
        'staff': 'Nhân viên',
        'customer': 'Khách hàng'
    };
    return roleMap[dbRole] || dbRole;
}

/**
 * Chuyển đổi role từ frontend sang database
 * 'Quản lý' => 'admin', 'Nhân viên' => 'staff', 'Khách hàng' => 'customer'
 */
function formatRoleForDb(frontendRole) {
    const roleMap = {
        'Quản lý': 'admin',
        'Nhân viên': 'staff',
        'Khách hàng': 'customer'
    };
    return roleMap[frontendRole] || frontendRole;
}

/**
 * Chuyển đổi status từ database sang frontend
 * 'active' => 'Hoạt động', 'locked' => 'Bị khóa'
 */
function formatStatusForFrontend(dbStatus) {
    return dbStatus === 'active' ? 'Hoạt động' : 'Bị khóa';
}

/**
 * Chuyển đổi status từ frontend sang database
 * 'Hoạt động' => 'active', 'Bị khóa' => 'locked'
 */
function formatStatusForDb(frontendStatus) {
    return frontendStatus === 'Hoạt động' ? 'active' : 'locked';
}

// =============================================
// GET - Lấy tất cả tài khoản
// =============================================
router.get("/", async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query`
            SELECT a.username, a.full_name, a.email, a.phone, a.role, a.status, a.created_at, a.password,
            c.birth, c.gender
            FROM Accounts a
            LEFT JOIN Customers c ON a.phone = c.phone
            ORDER BY a.created_at DESC
        `;

        const accounts = result.recordset.map((acc, index) => ({
            id: index + 1, // Frontend cần id số, dùng index
            username: acc.username,
            fullName: acc.full_name,
            email: acc.email,
            phone: acc.phone,
            role: formatRoleForFrontend(acc.role),
            status: formatStatusForFrontend(acc.status),
            createdAt: acc.created_at ? acc.created_at.toISOString().split('T')[0] : '',
            password: acc.password, // Để vào response (frontend sẽ ẩn khi hiện)
            birth: acc.birth ? acc.birth.toISOString().split('T')[0] : null,
            gender: acc.gender || null
        }));

        res.json(accounts);
    } catch (err) {
        console.error("Lỗi GET accounts:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tải danh sách tài khoản"
        });
    }
});

// =============================================
// POST - Tạo tài khoản mới
// =============================================
router.post("/", async (req, res) => {
    const { username, password, fullName, email, phone, role, status } = req.body;

    console.log("=== TẠO TÀI KHOẢN MỚI ===");
    console.log("Body:", req.body);

    // Validate
    if (!username || !password || !fullName || !email || !phone || !role) {
        return res.status(400).json({
            success: false,
            message: "Thiếu dữ liệu bắt buộc"
        });
    }

    try {
        const pool = await poolPromise;

        // Kiểm tra username đã tồn tại
        const checkUsername = await pool.request()
            .input('username', sql.NVarChar(50), username.trim())
            .query`SELECT username FROM Accounts WHERE username = @username`;

        if (checkUsername.recordset.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Tên đăng nhập đã tồn tại"
            });
        }

        // Kiểm tra email đã tồn tại
        const checkEmail = await pool.request()
            .input('email', sql.NVarChar(100), email.trim().toLowerCase())
            .query`SELECT email FROM Accounts WHERE email = @email`;

        if (checkEmail.recordset.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Email đã được sử dụng"
            });
        }

        // Chuyển đổi format
        const dbRole = formatRoleForDb(role);
        const dbStatus = formatStatusForDb(status || 'Hoạt động');

        // Insert
        await pool.request()
            .input('username', sql.NVarChar(50), username.trim())
            .input('password', sql.NVarChar(255), password) // PLAIN TEXT - chỉ demo
            .input('full_name', sql.NVarChar(100), fullName.trim())
            .input('email', sql.NVarChar(100), email.trim().toLowerCase())
            .input('phone', sql.NVarChar(15), phone.trim())
            .input('role', sql.NVarChar(20), dbRole)
            .input('status', sql.NVarChar(20), dbStatus)
            .query`
                INSERT INTO Accounts(username, password, full_name, email, phone, role, status)
        VALUES(@username, @password, @full_name, @email, @phone, @role, @status)
            `;

        // Nếu là khách hàng, tạo thêm dữ liệu trong Customers
        if (dbRole === 'customer') {
            const birth = req.body.birth || null;
            const gender = req.body.gender || null;

            // Check first to avoid Duplicate Key Error
            const checkCust = await pool.request()
                .input('phone', sql.NVarChar(15), phone.trim())
                .query`SELECT phone FROM Customers WHERE phone = @phone`;

            if (checkCust.recordset.length === 0) {
                await pool.request()
                    .input('full_name', sql.NVarChar(100), fullName.trim())
                    .input('phone', sql.NVarChar(15), phone.trim())
                    .input('email', sql.NVarChar(100), email.trim().toLowerCase())
                    .input('birth', sql.Date, birth)
                    .input('gender', sql.NVarChar(10), gender)
                    .query`
                        INSERT INTO Customers(full_name, phone, email, birth, gender)
        VALUES(@full_name, @phone, @email, @birth, @gender)
                    `;
                console.log(`✅ Tự động tạo khách hàng cho: ${username} `);
            } else {
                console.log(`⚠️ Khách hàng SĐT ${phone} đã tồn tại.Bỏ qua tạo mới.`);
            }
        }

        console.log(`✅ Tạo tài khoản thành công: ${username} `);
        res.json({
            success: true,
            username: username,
            message: "Thêm tài khoản thành công"
        });

    } catch (err) {
        console.error("Lỗi tạo tài khoản:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi tạo tài khoản: " + err.message
        });
    }
});

// =============================================
// PUT - Sửa thông tin tài khoản
// =============================================
router.put("/:username", async (req, res) => {
    const { username } = req.params;
    const { fullName, email, phone, role, status, password } = req.body;

    console.log("=== SỬA TÀI KHOẢN ===");
    console.log("Username:", username);
    console.log("Body:", req.body);

    try {
        const pool = await poolPromise;

        // Kiểm tra tài khoản tồn tại
        const checkResult = await pool.request()
            .input('username', sql.NVarChar(50), username)
            .query`SELECT * FROM Accounts WHERE username = @username`;

        if (checkResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản"
            });
        }

        const currentAccount = checkResult.recordset[0];

        // Kiểm tra email trùng (nếu thay đổi)
        if (email && email.toLowerCase() !== currentAccount.email.toLowerCase()) {
            const checkEmail = await pool.request()
                .input('email', sql.NVarChar(100), email.trim().toLowerCase())
                .query`SELECT email FROM Accounts WHERE email = @email`;

            if (checkEmail.recordset.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: "Email đã được sử dụng"
                });
            }
        }

        // Chuẩn bị dữ liệu update
        const dbRole = role ? formatRoleForDb(role) : currentAccount.role;
        const dbStatus = status ? formatStatusForDb(status) : currentAccount.status;
        const updatePassword = password || currentAccount.password;

        // Update
        const updateResult = await pool.request()
            .input('username', sql.NVarChar(50), username)
            .input('password', sql.NVarChar(255), updatePassword)
            .input('full_name', sql.NVarChar(100), fullName || currentAccount.full_name)
            .input('email', sql.NVarChar(100), email ? email.trim().toLowerCase() : currentAccount.email)
            .input('phone', sql.NVarChar(15), phone || currentAccount.phone)
            .input('role', sql.NVarChar(20), dbRole)
            .input('status', sql.NVarChar(20), dbStatus)
            .query`
                UPDATE Accounts
                SET password = @password,
            full_name = @full_name,
            email = @email,
            phone = @phone,
            role = @role,
            status = @status
                WHERE username = @username
            `;

        if (updateResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản để cập nhật"
            });
        }

        console.log(`✅ Sửa tài khoản thành công: ${username} `);
        res.json({
            success: true,
            message: "Cập nhật tài khoản thành công"
        });

    } catch (err) {
        console.error("❌ Lỗi sửa tài khoản:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi sửa tài khoản: " + err.message
        });
    }
});

// =============================================
// DELETE - Xóa tài khoản
// =============================================
router.delete("/:username", async (req, res) => {
    const { username } = req.params;

    try {
        const pool = await poolPromise;

        // Kiểm tra xem có phải admin cuối cùng không
        const adminCount = await pool.request()
            .query`SELECT COUNT(*) AS count FROM Accounts WHERE role = 'admin'`;

        const accountCheck = await pool.request()
            .input('username', sql.NVarChar(50), username)
            .query`SELECT role FROM Accounts WHERE username = @username`;

        if (accountCheck.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản"
            });
        }

        if (accountCheck.recordset[0].role === 'admin' && adminCount.recordset[0].count <= 1) {
            return res.status(400).json({
                success: false,
                message: "Không thể xóa tài khoản Quản lý cuối cùng!"
            });
        }

        // Xóa tài khoản
        const deleteResult = await pool.request()
            .input('username', sql.NVarChar(50), username)
            .query`DELETE FROM Accounts WHERE username = @username`;

        if (deleteResult.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản để xóa"
            });
        }

        console.log(`✅ Xóa tài khoản thành công: ${username} `);
        res.json({
            success: true,
            message: "Xóa tài khoản thành công"
        });

    } catch (err) {
        console.error("Lỗi xóa tài khoản:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi xóa tài khoản: " + err.message
        });
    }
});

// =============================================
// PATCH - Toggle lock/unlock account
// =============================================
router.patch("/:username/toggle-lock", async (req, res) => {
    const { username } = req.params;

    try {
        const pool = await poolPromise;

        // Lấy status hiện tại
        const result = await pool.request()
            .input('username', sql.NVarChar(50), username)
            .query`SELECT status FROM Accounts WHERE username = @username`;

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy tài khoản"
            });
        }

        const currentStatus = result.recordset[0].status;
        const newStatus = currentStatus === 'active' ? 'locked' : 'active';

        // Update status
        await pool.request()
            .input('username', sql.NVarChar(50), username)
            .input('status', sql.NVarChar(20), newStatus)
            .query`UPDATE Accounts SET status = @status WHERE username = @username`;

        console.log(`✅ Toggle lock tài khoản: ${username} -> ${newStatus} `);
        res.json({
            success: true,
            status: formatStatusForFrontend(newStatus),
            message: `${newStatus === 'locked' ? 'Khóa' : 'Mở khóa'} tài khoản thành công`
        });

    } catch (err) {
        console.error("Lỗi toggle lock:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi server khi thay đổi trạng thái"
        });
    }
});

module.exports = router;
