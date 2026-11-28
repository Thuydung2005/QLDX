const express = require("express");
const router = express.Router();
const { poolPromise, sql } = require("./dbConfig");
const nodemailer = require("nodemailer");

// Lưu trữ OTP tạm thời trong bộ nhớ (trong thực tế nên dùng Redis hoặc DB)
const otpStore = new Map();

// Cấu hình gửi mail
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: "dttdung22092005@gmail.com",
        pass: "wmns xbmm fnku rlke",
    },
});

// =============================================
// POST - Gửi mã OTP
// =============================================
router.post("/send-otp", async (req, res) => {
    const { email, username, phone } = req.body;

    if (!email) {
        return res.status(400).json({ success: false, message: "Thiếu email để gửi OTP" });
    }

    try {
        const pool = await poolPromise;

        // Kiểm tra tồn tại trước khi gửi
        const checkResult = await pool.request()
            .input('username', sql.NVarChar(50), username?.trim() || '')
            .input('phone', sql.NVarChar(15), phone?.trim() || '')
            .query`
                SELECT username, phone FROM Accounts WHERE username = @username OR phone = @phone
            `;

        if (checkResult.recordset.length > 0) {
            const existing = checkResult.recordset[0];
            let msg = "Thông tin đã tồn tại";
            if (existing.username === username.trim()) msg = "Tên đăng nhập đã được sử dụng";
            else if (existing.phone === phone.trim()) msg = "Số điện thoại đã được đăng ký";

            return res.status(400).json({ success: false, message: msg });
        }

        // Tạo mã OTP 6 số ngẫu nhiên
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        // Lưu vào bộ nhớ tạm trong 5 phút
        otpStore.set(email, {
            code: otp,
            expiresAt: Date.now() + 5 * 60 * 1000
        });

        // Gửi email
        const mailOptions = {
            from: '"Sao Nghệ Limousine" <dttdung22092005@gmail.com>',
            to: email,
            subject: "Mã xác thực OTP Đăng ký tài khoản",
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #FFCC00; border-radius: 10px;">
                    <h2 style="color: #FFCC00;">Xác thực đăng ký - Sao Nghệ Limousine</h2>
                    <p>Chào bạn,</p>
                    <p>Mã OTP để hoàn tất đăng ký tài khoản của bạn là:</p>
                    <div style="font-size: 32px; font-weight: bold; color: #d35400; letter-spacing: 5px; margin: 20px 0;">
                        ${otp}
                    </div>
                    <p>Mã này có hiệu lực trong vòng <b>5 phút</b>. Vui lòng không chia sẻ mã này cho bất kỳ ai.</p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                    <p style="font-size: 12px; color: #888;">Đây là email tự động, vui lòng không trả lời.</p>
                </div>
            `,
        };

        await transporter.sendMail(mailOptions);
        console.log(`✅ OTP sent to ${email}: ${otp}`);

        res.json({ success: true, message: "Mã OTP đã được gửi" });

    } catch (err) {
        console.error("Lỗi gửi OTP:", err);
        res.status(500).json({ success: false, message: "Lỗi khi gửi email OTP: " + err.message });
    }
});

// =============================================
// POST - Đăng ký tài khoản mới (Có xác thực OTP)
// =============================================
router.post("/", async (req, res) => {
    const { fullname, username, phone, email, password, gender, birth, otpCode } = req.body;

    console.log("=== ĐĂNG KÝ TÀI KHOẢN MỚI + OTP ===");

    // 1. Kiểm tra OTP
    const storedOtp = otpStore.get(email);
    if (!storedOtp) {
        return res.status(400).json({ success: false, message: "Vui lòng yêu cầu gửi mã OTP trước" });
    }
    if (storedOtp.code !== otpCode) {
        return res.status(400).json({ success: false, message: "Mã OTP không chính xác" });
    }
    if (Date.now() > storedOtp.expiresAt) {
        otpStore.delete(email);
        return res.status(400).json({ success: false, message: "Mã OTP đã hết hiệu lực" });
    }

    try {
        const pool = await poolPromise;

        // 2. Thực hiện Transaction
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            // Check if customer exists by phone
            const checkCustRequest = new sql.Request(transaction);
            const checkCustResult = await checkCustRequest
                .input('phone', sql.NVarChar(15), phone.trim())
                .query`SELECT customer_id FROM Customers WHERE phone = @phone`;

            if (checkCustResult.recordset.length === 0) {
                // Not found -> Insert new customer
                const custRequest = new sql.Request(transaction);
                await custRequest
                    .input('full_name', sql.NVarChar(100), fullname.trim())
                    .input('phone', sql.NVarChar(15), phone.trim())
                    .input('birth', sql.Date, birth)
                    .input('email', sql.NVarChar(100), email.trim())
                    .input('gender', sql.NVarChar(10), gender)
                    .query`
                        INSERT INTO Customers (full_name, phone, birth, email, gender)
                        VALUES (@full_name, @phone, @birth, @email, @gender)
                    `;
            } else {
                console.log(`⚠️ Khách hàng SĐT ${phone} đã tồn tại. Bỏ qua tạo mới trong bảng Customers.`);
            }

            const accRequest = new sql.Request(transaction);
            await accRequest
                .input('username', sql.NVarChar(50), username.trim())
                .input('password', sql.NVarChar(255), password)
                .input('full_name', sql.NVarChar(100), fullname.trim())
                .input('email', sql.NVarChar(100), email.trim())
                .input('phone', sql.NVarChar(15), phone.trim())
                .input('role', sql.NVarChar(20), 'customer')
                .query`
                    INSERT INTO Accounts (username, password, full_name, email, phone, role, status)
                    VALUES (@username, @password, @full_name, @email, @phone, @role, 'active')
                `;

            await transaction.commit();

            // Xóa OTP sau khi thành công
            otpStore.delete(email);

            console.log(`✅ Đăng ký thành công: ${username}`);
            res.json({ success: true, message: "Đăng ký thành công" });

        } catch (err) {
            await transaction.rollback();
            throw err;
        }

    } catch (err) {
        console.error("Lỗi đăng ký:", err);
        res.status(500).json({ success: false, message: "Lỗi server: " + err.message });
    }
});

module.exports = router;
