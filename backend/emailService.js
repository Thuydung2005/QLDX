const nodemailer = require("nodemailer");

// Reuse configuration from registe.js (or ideally env vars, but hardcoding for consistency with existing code)
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: "dttdung22092005@gmail.com",
        pass: "wmns xbmm fnku rlke",
    },
});

async function sendBookingEmail(toEmail, bookingDetails) {
    if (!toEmail) return;

    const { code, routeName, time, seats, totalAmount, pickup, dropoff } = bookingDetails;

    const mailOptions = {
        from: '"Sao Nghệ Limousine" <hieuu.work@gmail.com>',
        to: toEmail,
        subject: `Xác nhận đặt vé thành công - Mã: ${code}`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #ddd; padding: 20px; border-radius: 10px;">
                <h2 style="color: #d35400; text-align: center;">ĐẶT VÉ THÀNH CÔNG</h2>
                <p>Xin chào quý khách,</p>
                <p>Cảm ơn quý khách đã tin tưởng dịch vụ của <strong>Sao Nghệ Limousine</strong>. Dưới đây là thông tin vé của quý khách:</p>
                
                <div style="background: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
                    <p><strong>Mã vé:</strong> <span style="font-size: 18px; color: #e74c3c; font-weight: bold;">${code}</span></p>
                    <p><strong>Chuyến xe:</strong> ${routeName}</p>
                    <p><strong>Thời gian:</strong> ${time}</p>
                    <p><strong>Ghế:</strong> ${seats.join(', ')}</p>
                    <p><strong>Điểm đón:</strong> ${pickup || '---'}</p>
                    <p><strong>Điểm trả:</strong> ${dropoff || '---'}</p>
                    <hr style="border: 0; border-top: 1px dashed #ccc;">
                    <p style="font-size: 16px;"><strong>Tổng tiền:</strong> <span style="color: #27ae60; font-weight: bold;">${totalAmount.toLocaleString('vi-VN')}đ</span></p>
                </div>

                <p style="text-align: center;">
                    <em>Quý khách vui lòng có mặt tại điểm đón trước 15 phút.</em><br>
                    <em>Mọi thắc mắc xin liên hệ hotline: 1900 1234</em>
                </p>
            </div>
        `,
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Email sent to ${toEmail}`);
    } catch (error) {
        console.error("❌ Error sending email:", error);
    }
}

module.exports = { sendBookingEmail };
