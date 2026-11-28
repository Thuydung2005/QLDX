document.addEventListener('DOMContentLoaded', () => {
    const bookingList = document.getElementById('bookingList');
    const userDataStr = sessionStorage.getItem('userData') || localStorage.getItem('userData');

    if (!userDataStr) {
        showWarning('Vui lòng đăng nhập để xem lịch sử đặt vé!');
        window.location.href = 'login.html';
        return;
    }

    const userData = JSON.parse(userDataStr);
    const username = userData.username;

    // Fetch history from API
    fetch(`/api/history/${username}`)
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                renderHistory(data.data);
            } else {
                bookingList.innerHTML = `<div class="empty-state"><p>Lỗi: ${data.message}</p></div>`;
            }
        })
        .catch(err => {
            console.error(err);
            bookingList.innerHTML = `<div class="empty-state"><p>Không thể kết nối tới server</p></div>`;
        });

    function renderHistory(items) {
        if (!items || items.length === 0) {
            bookingList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-ticket-alt"></i>
                    <p>Bạn chưa có lịch sử đặt vé nào.</p>
                    <a href="home.html" class="btn-primary" style="margin-top: 20px; display: inline-block;">Đặt vé ngay</a>
                </div>
            `;
            return;
        }

        bookingList.innerHTML = items.map(item => {
            let statusClass = 'status-success';
            let statusText = 'Thành công';

            if (item.returnStatus === 'Hủy vé') {
                statusClass = 'status-cancelled';
                statusText = 'Đã hủy';
            } else if (item.paymentStatus === 'Chưa thanh toán') {
                statusClass = 'status-pending';
                statusText = 'Chờ thanh toán';
            }

            return `
                <div class="booking-card">
                    <div class="booking-info">
                        <h4>${item.routeName}</h4>
                        <p><i class="fas fa-barcode"></i> Mã vé: <strong>${item.code}</strong></p>
                        <p><i class="fas fa-calendar-alt"></i> Khởi hành: ${item.departureTime}</p>
                        <p><i class="fas fa-chair"></i> Ghế: ${item.seatNumbers}</p>
                        <p><i class="fas fa-map-marker-alt"></i> Điểm đón: ${item.pickupPoint || 'Tại văn phòng'}</p>
                    </div>
                    <div class="booking-status">
                        <div class="status-badge ${statusClass}">${statusText}</div>
                        <div class="amount">${item.totalAmount.toLocaleString('vi-VN')}đ</div>
                    </div>
                </div>
            `;
        }).join('');
    }
});
