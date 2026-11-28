process.env.TZ = 'Asia/Ho_Chi_Minh';
const express = require("express");
const { poolPromise, sql } = require("./dbConfig");
const cors = require("cors");
const path = require("path");
// Import routes
const vehicleRoutes = require("./ad_vehicle");
const routeRoutes = require("./ad_route");
const accountRoutes = require("./ad_account");
const customerRoutes = require("./ad_customer");
const bookingRoutes = require("./ad_booking");
const registerRoutes = require("./registe");
const historyRoutes = require("./history");
const cuBookingRoutes = require("./cu_booking");
const { router: holdingRoutes } = require("./holding"); // Updated import
const reportRoutes = require("./report");
const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(cors({
    origin: "*", // Dev: cho phép tất cả. Production: thay bằng domain cụ thể
}));

// === PHỤC VỤ FILE TĨNH ===
app.use(express.static(path.join(__dirname, "../view")));
app.use("/style", express.static(path.join(__dirname, "../style")));
app.use("/script", express.static(path.join(__dirname, "../script")));
app.use("/picture", express.static(path.join(__dirname, "../picture")));
// === MOUNT ROUTES ===
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/routes", routeRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/register", registerRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/cu_booking", cuBookingRoutes);
app.use("/api/holding", holdingRoutes);
app.use("/api/report", reportRoutes);

// === ROUTE MẶC ĐỊNH ===
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "../view/login.html"));
});

// === API ĐĂNG NHẬP - PLAIN TEXT ===
app.post("/api/login", async (req, res) => {
    const { username, password } = req.body;

    // Validate đầu vào
    if (!username || !password) {
        return res.status(400).json({
            success: false,
            message: "Vui lòng nhập đầy đủ thông tin đăng nhập"
        });
    }

    try {
        const pool = await poolPromise;

        // Truy vấn tài khoản theo username
        const result = await pool.request()
            .input('username', sql.NVarChar(50), username.trim())
            .query`
  SELECT 
    username, 
    password,           
    full_name, 
    email, 
    phone, 
    role, 
    status 
  FROM Accounts 
  WHERE username = @username OR email = @username
`;

        if (result.recordset.length === 0) {
            // Delay giả lập để tránh timing attack
            await new Promise(resolve => setTimeout(resolve, 100));
            return res.status(401).json({
                success: false,
                message: "Tài khoản không tồn tại"
            });
        }

        const user = result.recordset[0];

        // Kiểm tra trạng thái tài khoản
        if (user.status !== 'active') {
            return res.status(403).json({
                success: false,
                message: "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ hỗ trợ."
            });
        }

        // So sánh mật khẩu PLAIN TEXT (CHỈ DÙNG CHO DEMO)
        const match = password === user.password;

        if (!match) {
            return res.status(401).json({
                success: false,
                message: "Mật khẩu không đúng"
            });
        }

        // Xóa mật khẩu khỏi response
        const { password: _, ...userWithoutPassword } = user;

        // Trả về thông tin user + role để frontend xử lý chuyển hướng
        res.json({
            success: true,
            message: "Đăng nhập thành công!",
            user: userWithoutPassword,
            role: user.role // QUAN TRỌNG: trả về role
        });

    } catch (err) {
        console.error("Lỗi đăng nhập:", err);
        res.status(500).json({
            success: false,
            message: "Lỗi hệ thống. Vui lòng thử lại sau."
        });
    }
});

// === API ĐĂNG XUẤT (TÙY CHỌN) ===
app.post("/api/logout", (req, res) => {
    // Trong thực tế, xóa session/token ở đây
    res.json({
        success: true,
        message: "Đăng xuất thành công"
    });
});

// === API KIỂM TRA TRẠNG THÁI USER (TÙY CHỌN) ===
app.get("/api/user/status", async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Chưa đăng nhập"
        });
    }

    try {
        const pool = await poolPromise;
        // Giả sử token là username cho demo
        const result = await pool.request()
            .input('username', sql.NVarChar(50), token)
            .query`SELECT username, role, status FROM Accounts WHERE username = @username`;

        if (result.recordset.length === 0) {
            return res.status(401).json({ success: false, message: "Token không hợp lệ" });
        }

        const user = result.recordset[0];
        res.json({ success: true, user: { username: user.username, role: user.role } });

    } catch (err) {
        console.error("Lỗi kiểm tra user:", err);
        res.status(500).json({ success: false, message: "Lỗi server" });
    }
});

// Khởi động server
app.listen(PORT, () => {
    console.log(`🚀 Server đang chạy tại http://localhost:${PORT}`);
});