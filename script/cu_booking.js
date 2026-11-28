// cu_booking.js - Phiên bản hoàn thiện cuối cùng (18/12/2025)
// Bước 4: Nút "Thanh toán" → Pop-up mở nền hiển thị QR + mã vé → Xác nhận → Bước 5

const ROYAL_24_VERTICAL = {
  "Tầng 1": [
    ["A1", "A2"], ["A3", "A4"], ["A5", "A6"], ["A7", "A8"], ["A9", "A10"], ["A11", "A12"]
  ],
  "Tầng 2": [
    ["B1", "B2"], ["B3", "B4"], ["B5", "B6"], ["B7", "B8"], ["B9", "B10"], ["B11", "B12"]
  ]
};

const VIP_34_LAYOUT = {
  "Tầng 1": [
    ["C1-1", null, "A1-1"],
    ["C1-2", "B1-1", "A1-2"],
    ["C1-3", "B1-2", "A1-3"],
    ["C1-4", "B1-3", "A1-4"],
    ["C1-5", "B1-4", "A1-5"],
    ["C1-6", "B1-5", "A1-6"]
  ],
  "Tầng 2": [
    ["C2-1", null, "A2-1"],
    ["C2-2", "B2-1", "A2-2"],
    ["C2-3", "B2-2", "A2-3"],
    ["C2-4", "B2-3", "A2-4"],
    ["C2-5", "B2-4", "A2-5"],
    ["C2-6", "B2-5", "A2-6"]
  ]
};

let trips = [];
let selectedTrip = null;
let selectedSeats = [];
let customerInfo = {};
let holdId = Math.random().toString(36).substring(2, 11);
let holdInterval = null;

document.addEventListener('DOMContentLoaded', function () {
  if (!sessionStorage.searchRoute || !sessionStorage.searchDate) {
    sessionStorage.searchRoute = 'Vinh-Hà Nội';
    sessionStorage.searchDate = new Date().toISOString().split('T')[0];
  }

  fetchTrips();
  setupEventListeners();
});

async function fetchTrips() {
  const { searchRoute, searchDate } = sessionStorage;
  const list = document.getElementById('tripList');
  if (!list) return;

  list.innerHTML = '<div class="loading">Đang tìm chuyến xe...</div>';

  try {
    const res = await fetch(`/api/cu_booking/search?route=${searchRoute}&date=${searchDate}`);
    const data = await res.json();

    if (data.success) {
      trips = data.trips;
      renderTrips();
    } else {
      list.innerHTML = `<div class="empty-state"><p>${data.message}</p></div>`;
    }
  } catch (err) {
    console.error(err);
    list.innerHTML = '<div class="empty-state"><p>Không thể kết nối tới server</p></div>';
  }
}

function renderTrips() {
  const list = document.getElementById('tripList');
  const { searchRoute, searchDate } = sessionStorage;

  const titleEl = document.querySelector('#step1 h2');
  if (titleEl) {
    titleEl.textContent = `Kết quả tìm kiếm: ${searchRoute.replace('-', ' → ')} — ${searchDate}`;
  }

  if (trips.length === 0) {
    list.innerHTML = '<div class="empty-state"><p>Rất tiếc, không tìm thấy chuyến xe nào phù hợp.</p></div>';
    return;
  }

  list.innerHTML = trips.map(t => {
    return `
      <div class="trip-card" onclick="chooseTrip('${t.id}')">
        <div class="logo">
          <img src="../picture/logo.png" alt="Sao Nghệ Logo" style="object-fit: contain; padding: 5px; background: #fff; border-radius: 8px;">
        </div>
        <div class="info">
          <h4>${t.time} • ${t.type}</h4>
          <p>${t.route} • ${t.duration}</p>
          <p style="color:${t.availableCount > 0 ? '#28a745' : '#dc3545'};font-size:14px;font-weight:600;">
            ${t.availableCount > 0 ? `Còn ${t.availableCount} ghế trống` : 'Hết vé'}
          </p>
        </div>
        <div class="price">
          <p>${t.price.toLocaleString('vi-VN')}đ</p>
          <button type="button" ${t.availableCount === 0 ? 'disabled' : ''}>Chọn chuyến</button>
        </div>
      </div>
    `;
  }).join('');
}

async function chooseTrip(id) {
  selectedTrip = trips.find(t => t.id === id);
  if (!selectedTrip) return;

  selectedSeats = [];

  // Fetch real-time booked seats
  try {
    const res = await fetch(`/api/cu_booking/seats/${id}`);
    const data = await res.json();

    // Also fetch held seats from other users
    const holdRes = await fetch(`/api/holding/seats/${id}?holdId=${holdId}`);
    const holdData = await holdRes.json();

    if (data.success) {
      selectedTrip.bookedSeats = data.bookedSeats || [];
      if (holdData.success) {
        selectedTrip.heldSeats = holdData.heldSeats || [];
      }
    } else {
      selectedTrip.bookedSeats = [];
      selectedTrip.heldSeats = [];
    }
  } catch (err) {
    console.error(err);
    selectedTrip.bookedSeats = [];
    selectedTrip.heldSeats = [];
  }

  const tripText = `${selectedTrip.route} — ${selectedTrip.time} • ${selectedTrip.type}`;

  const elTripInfo = document.getElementById('selectedTripInfo');
  if (elTripInfo) elTripInfo.textContent = tripText;

  const elPrice = document.getElementById('tripPriceDisplay');
  if (elPrice) elPrice.textContent = selectedTrip.price.toLocaleString('vi-VN') + ' đ';

  renderSeats();
  updateSelectedSeatsDisplay();
  updateTotalPrice();

  goToStep(2);
}

function renderSeats() {
  const map = document.querySelector('.seat-map');
  if (!map) return;
  map.innerHTML = '';

  const isRoyal24 = selectedTrip.type.toLowerCase().includes('24');
  const layout = isRoyal24 ? ROYAL_24_VERTICAL : VIP_34_LAYOUT;

  Object.keys(layout).forEach(floorName => {
    const floorDiv = document.createElement('div');
    floorDiv.className = isRoyal24 ? 'floor' : 'floor vip-floor';
    floorDiv.innerHTML = `
      <div class="floor-title">${floorName}</div>
      <div class="steering"><i class="fas fa-dharmachakra"></i></div>
      <div class="seats-grid ${isRoyal24 ? 'vertical-layout' : 'vip-layout'}"></div>
    `;
    const grid = floorDiv.querySelector('.seats-grid');

    layout[floorName].forEach(row => {
      row.forEach(code => {
        if (!code) {
          const empty = document.createElement('div');
          empty.className = 'seat empty-slot';
          grid.appendChild(empty);
          return;
        }

        const seat = document.createElement('div');
        seat.className = 'seat available';
        seat.dataset.code = code;
        if (selectedTrip && selectedTrip.price) {
          const priceText = (selectedTrip.price / 1000).toLocaleString('vi-VN') + 'K';
          seat.innerHTML = `<strong>${code}</strong><span>${priceText}</span>`;
        } else {
          seat.innerHTML = `<strong>${code}</strong>`;
        }

        if (selectedTrip.hiddenSeats && selectedTrip.hiddenSeats.includes(code)) {
          seat.classList.remove('available');
          seat.classList.add('seat-hidden');
          seat.innerHTML = `<strong>${code}</strong><i class="fas fa-eye-slash" style="font-size:10px;margin-top:2px;"></i>`;
        } else if (selectedTrip.bookedSeats && selectedTrip.bookedSeats.includes(code)) {
          seat.classList.remove('available');
          seat.classList.add('booked');
        } else if (selectedTrip.heldSeats && selectedTrip.heldSeats.includes(code)) {
          seat.classList.remove('available');
          seat.classList.add('booked');
          seat.style.opacity = '0.5';
          seat.title = "Ghế đang được giữ";
        }

        if (selectedSeats.includes(code)) {
          seat.classList.remove('available');
          seat.classList.add('selected');
        }

        if (seat.classList.contains('available')) {
          seat.onclick = () => toggleSeat(code, seat);
        }

        grid.appendChild(seat);
      });
    });

    map.appendChild(floorDiv);
  });
}

function toggleSeat(code, seatElement) {
  if (seatElement.classList.contains('selected')) {
    seatElement.classList.remove('selected');
    seatElement.classList.add('available');
    selectedSeats = selectedSeats.filter(s => s !== code);
  } else {
    seatElement.classList.remove('available');
    seatElement.classList.add('selected');
    selectedSeats.push(code);
  }
  updateSelectedSeatsDisplay();
  updateTotalPrice();
}

function updateSelectedSeatsDisplay() {
  const displays = [
    document.getElementById('selectedSeatsList'),
    document.getElementById('selectedSeatsListStep3'),
    document.getElementById('seatsStep4')
  ];

  const text = selectedSeats.length === 0 ? 'Chưa chọn ghế nào' : selectedSeats.join(', ');

  displays.forEach(el => {
    if (el) el.textContent = text;
  });
}

function updateTotalPrice() {
  const displays = [
    document.getElementById('totalPrice'),
    document.getElementById('totalPriceStep3'),
    document.getElementById('totalPriceStep4')
  ];

  const total = selectedTrip && selectedSeats.length > 0
    ? selectedTrip.price * selectedSeats.length
    : 0;

  const text = total.toLocaleString('vi-VN') + ' đ';

  displays.forEach(el => {
    if (el) el.textContent = text;
  });
}

function updateStep3Info() {
  if (!selectedTrip) return;

  const tripText = document.getElementById('selectedTripInfo')?.textContent || '';
  const priceText = document.getElementById('tripPriceDisplay')?.textContent || '0 đ';

  const elTrip = document.getElementById('selectedTripInfoStep3');
  if (elTrip) elTrip.textContent = tripText;

  const elPrice = document.getElementById('tripPriceDisplayStep3');
  if (elPrice) elPrice.textContent = priceText;

  updateSelectedSeatsDisplay();
  updateTotalPrice();
}

function updateStep4Info() {
  if (!selectedTrip || !customerInfo.name) return;

  const tripText = document.getElementById('selectedTripInfo')?.textContent || '';

  document.getElementById('tripInfoStep4').textContent = tripText;
  document.getElementById('seatsStep4').textContent = selectedSeats.join(', ') || '-';
  document.getElementById('totalPriceStep4').textContent = document.getElementById('totalPrice')?.textContent || '0 đ';
  document.getElementById('tripPriceDisplayStep4').textContent = document.getElementById('tripPriceDisplay')?.textContent || '0 đ';

  document.getElementById('customerNameStep4').textContent = customerInfo.name;
  document.getElementById('customerPhoneStep4').textContent = customerInfo.phone;
  document.getElementById('customerEmailStep4').textContent = customerInfo.email || 'Không có';
  document.getElementById('pickupStep4').textContent = customerInfo.pickup || 'Theo chuyến';
  document.getElementById('dropoffStep4').textContent = customerInfo.dropoff || 'Theo chuyến';
}

function goToStep(stepNumber) {
  document.querySelectorAll('.step').forEach((el, i) => {
    el.classList.toggle('active', i + 1 <= stepNumber);
  });

  if (stepNumber < 3) {
    stopHoldTimer();
  }

  document.querySelectorAll('.step-content').forEach(el => el.classList.remove('active'));
  const targetStep = document.getElementById('step' + stepNumber);
  if (targetStep) targetStep.classList.add('active');

  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (stepNumber === 3) {
    updateStep3Info();
    // Auto-fill from logged in user
    const userDataStr = sessionStorage.getItem('userData') || localStorage.getItem('userData');
    if (userDataStr) {
      const userData = JSON.parse(userDataStr);
      const form = document.getElementById('customerForm');
      if (form && !form.dataset.filled) {
        form[0].value = userData.full_name || '';
        form[1].value = userData.phone || '';
        form[2].value = userData.email || '';
        form.dataset.filled = "true";
      }
    }
  }
  if (stepNumber === 4) updateStep4Info();
}

function startHoldTimer() {
  stopHoldTimer();
  const timerContainer = document.getElementById('holdTimerContainer');
  const timerDisplay = document.getElementById('holdTimer');
  if (!timerContainer || !timerDisplay) return;

  // Di chuyển timer vào sidebar của step hiện tại
  const activeStep = document.querySelector('.step-content.active');
  const sidebar = activeStep?.querySelector('aside');
  if (sidebar && !sidebar.contains(timerContainer)) {
    sidebar.insertBefore(timerContainer, sidebar.firstChild);
  }

  timerContainer.style.display = 'flex';
  let timeLeft = 480; // 8 minutes

  holdInterval = setInterval(() => {
    const mins = Math.floor(timeLeft / 60);
    const secs = timeLeft % 60;
    timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    if (timeLeft <= 0) {
      clearInterval(holdInterval);
      showWarning('Hết thời gian giữ vé! Vui lòng chọn lại ghế.');
      goToStep(2);
      chooseTrip(selectedTrip.id); // Refresh seats
    }
    timeLeft--;
  }, 1000);
}

function stopHoldTimer() {
  if (holdInterval) clearInterval(holdInterval);
  const timerContainer = document.getElementById('holdTimerContainer');
  if (timerContainer) timerContainer.style.display = 'none';

  // Release hold on backend
  if (selectedTrip && selectedSeats.length > 0) {
    fetch('/api/holding/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routeId: selectedTrip.id, seats: selectedSeats, holdId })
    });
  }
}

function setupEventListeners() {
  // Clickable steps navigation
  document.querySelectorAll('.progress-bar .step').forEach((el, index) => {
    el.onclick = () => {
      const targetStep = index + 1;
      const activeStepEl = document.querySelector('.step-content.active');
      const currentStep = activeStepEl ? parseInt(activeStepEl.id.replace('step', '')) : 1;

      // Allow going back, or going to step 2 if trip selected, etc.
      if (targetStep < currentStep) {
        goToStep(targetStep);
      } else if (targetStep === 2 && selectedTrip) {
        goToStep(2);
      } else if (targetStep === 3 && selectedSeats.length > 0) {
        goToStep(3);
      }
      // Step 4 and 5 usually require form submission or payment
    };
  });

  // Bước 2 → 3
  const toStep3Btn = document.getElementById('toStep3');
  if (toStep3Btn) {
    toStep3Btn.onclick = () => {
      if (selectedSeats.length === 0) {
        showWarning('Vui lòng chọn ít nhất 1 ghế!');
        return;
      }

      // Request hold
      fetch('/api/holding/hold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routeId: selectedTrip.id, seats: selectedSeats, holdId })
      }).then(res => res.json()).then(data => {
        if (data.success) {
          startHoldTimer();
          goToStep(3);
        } else {
          showError(data.message || 'Không thể giữ ghế, vui lòng thử lại.');
          chooseTrip(selectedTrip.id); // Refresh
        }
      }).catch(err => {
        console.error(err);
        showError('Lỗi kết nối máy chủ khi giữ ghế.');
      });
    };
  }

  // Bước 3 → 4
  const customerForm = document.getElementById('customerForm');
  if (customerForm) {
    customerForm.onsubmit = (e) => {
      e.preventDefault();
      customerInfo = {
        name: e.target[0].value.trim(),
        phone: e.target[1].value.trim(),
        email: e.target[2].value.trim(),
        pickup: e.target[3].value.trim(),
        dropoff: e.target[4].value.trim()
      };
      goToStep(4);
    };
  }

  // Nút "Thanh toán" → Mở pop-up
  const toStep5Btn = document.getElementById('toStep5');
  if (toStep5Btn) {
    toStep5Btn.onclick = () => {
      const payment = document.querySelector('input[name="payment"]:checked');
      if (!payment) {
        showWarning('Vui lòng chọn phương thức thanh toán!');
        return;
      }

      const total = selectedTrip.price * selectedSeats.length;
      const ticketCode = 'SN' + Date.now().toString().slice(-6);

      let modalHTML = '';

      if (payment.value === 'momo') {
        const momoPhone = '0974020616'; // User's MoMo
        const momoLink = `2|99|${momoPhone}|||0|0|${total}|${ticketCode}|transfer_myqr`;

        modalHTML = `
          <div class="momo-payment-box">
            <div class="momo-brand">
              <i class="fas fa-wallet"></i>
              <span>THANH TOÁN MOMO</span>
            </div>
            <div id="momoQRCode" class="momo-qr-container"></div>
            <div class="payment-details-card">
              <div class="pay-row">
                <span>Số tiền:</span>
                <strong class="pay-amount">${total.toLocaleString('vi-VN')} đ</strong>
              </div>
              <div class="pay-row">
                <span>Nội dung:</span>
                <strong class="pay-msg">${ticketCode}</strong>
              </div>
            </div>
            <div class="momo-instructions">
              <p><i class="fas fa-qrcode"></i> Mở ứng dụng MoMo để quét mã</p>
              <p class="warning-text">Vui lòng không thay đổi nội dung chuyển khoản</p>
            </div>
          </div>
        `;

        // Render QR after modal content is injected
        setTimeout(() => {
          const qrElement = document.getElementById('momoQRCode');
          if (qrElement) {
            new QRCode(qrElement, {
              text: momoLink,
              width: 200,
              height: 200,
              colorDark: "#A50064",
              colorLight: "#ffffff",
              correctLevel: QRCode.CorrectLevel.H
            });
          }
        }, 100);
      } else if (payment.value === 'bank') {
        const bankId = 'bidv';
        const accountNo = '5106962734';
        const accountName = encodeURIComponent('SAO NGHE LIMOUSINE');
        const vietQRUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-compact2.png?amount=${total}&addInfo=${ticketCode}&accountName=${accountName}`;

        modalHTML = `
          <div class="bank-payment-box">
            <div class="bank-brand">
              <i class="fas fa-university"></i>
              <span>CHUYỂN KHOẢN VIETQR</span>
            </div>
            
            <div class="vietqr-container">
              <img src="${vietQRUrl}" alt="VietQR" class="vietqr-img">
            </div>

            <div class="payment-details-card bank-info-card">
                <span>Ngân hàng:</span>
                <strong>BIDV</strong>
              </div>
              <div class="pay-row">
                <span>Số tài khoản:</span>
                <strong>${accountNo}</strong>
              </div>
              <div class="pay-row">
                <span>Chủ tài khoản:</span>
                <strong>SAO NGHỆ LIMOUSINE</strong>
              </div>
              <div class="pay-row highlight-row">
                <span>Số tiền:</span>
                <strong class="pay-amount">${total.toLocaleString('vi-VN')} đ</strong>
              </div>
              <div class="pay-row highlight-row">
                <span>Nội dung:</span>
                <strong class="pay-msg">${ticketCode}</strong>
              </div>
            </div>

            <div class="bank-instructions">
              <p><i class="fas fa-mobile-alt"></i> Mở ứng dụng Ngân hàng để quét mã QR</p>
              <p class="warning-text">Vui lòng giữ nguyên nội dung chuyển khoản để vé được xác nhận tự động</p>
            </div>
          </div>
        `;
      } else if (payment.value === 'cash') {
        modalHTML = `
          <div class="cash-message">
            <i class="fas fa-check-circle"></i>
            <h4>Đặt vé thành công!</h4>
            <p>Bạn đã chọn thanh toán khi lên xe.</p>
            <p>Vui lòng chuẩn bị đúng <strong>${total.toLocaleString('vi-VN')} đ</strong> tiền mặt để đưa cho tài xế.</p>
            <p>Mã vé của bạn: <strong>${ticketCode}</strong></p>
          </div>
        `;
      }

      const modalBody = document.getElementById('modalBody');
      if (modalBody) modalBody.innerHTML = modalHTML;

      const modal = document.getElementById('paymentModal');
      if (modal) modal.style.display = 'flex';

      // Lưu tạm để dùng ở bước 5
      customerInfo.paymentMethod = payment.value;
      customerInfo.ticketCode = ticketCode;
      customerInfo.totalAmount = total;
    };
  }

  // Đóng pop-up
  const closeModal = document.querySelector('.close-modal');
  if (closeModal) {
    closeModal.onclick = () => {
      document.getElementById('paymentModal').style.display = 'none';
    };
  }

  const cancelModal = document.querySelector('.btn-cancel-modal');
  if (cancelModal) {
    cancelModal.onclick = () => {
      document.getElementById('paymentModal').style.display = 'none';
    };
  }

  // Xác nhận thanh toán → Gửi về backend → Chuyển sang bước 5
  const confirmBtn = document.getElementById('confirmPayment');
  if (confirmBtn) {
    confirmBtn.onclick = async () => {
      const modal = document.getElementById('paymentModal');
      const btn = confirmBtn;
      const originalText = btn.innerHTML;

      try {
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang xử lý...';
        btn.disabled = true;

        const userDataStr = sessionStorage.getItem('userData') || localStorage.getItem('userData');
        const userData = userDataStr ? JSON.parse(userDataStr) : {};

        const response = await fetch('/api/cu_booking/book', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            routeId: selectedTrip.id,
            seats: selectedSeats,
            customerInfo: customerInfo,
            totalAmount: customerInfo.totalAmount,
            paymentMethod: customerInfo.paymentMethod,
            username: userData.username
          })
        });

        const data = await response.json();

        if (data.success) {
          customerInfo.ticketCode = data.bookingCode;
          modal.style.display = 'none';
          generateTicket();
          goToStep(5);
        } else {
          showError('Lỗi đặt vé: ' + data.message);
        }
      } catch (err) {
        console.error(err);
        showError('Không thể kết nối tới server. Vui lòng thử lại.');
      } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
      }
    };
  }

  // Nút quay lại chung (event delegation)
  document.addEventListener('click', function (e) {
    if (e.target.closest('.btn-back')) {
      const activeStepEl = document.querySelector('.step-content.active');
      if (activeStepEl) {
        const currentStep = parseInt(activeStepEl.id.replace('step', ''));
        if (currentStep > 1) {
          goToStep(currentStep - 1);
        }
      }
    }
  });
}

function generateTicket() {
  const ticketCode = customerInfo.ticketCode || 'SN000000';
  const totalPrice = customerInfo.totalAmount || 0;

  const [hours, minutes] = selectedTrip.time.split(':').map(Number);
  const durationHours = parseInt(selectedTrip.duration);
  const arrivalHour = (hours + durationHours) % 24;
  const nextDay = (hours + durationHours) >= 24 ? ' (Ngày hôm sau)' : '';

  const paymentText = {
    momo: 'Ví MoMo',
    bank: 'Chuyển khoản ngân hàng',
    cash: 'Thanh toán khi lên xe'
  };

  const ticketEl = document.getElementById('ticketCode');
  if (ticketEl) ticketEl.textContent = ticketCode;

  const detailsEl = document.getElementById('ticketDetails');
  if (detailsEl) {
    detailsEl.innerHTML = `
      <p><strong>Khách hàng:</strong> ${customerInfo.name}</p>
      <p><strong>Điện thoại:</strong> ${customerInfo.phone}</p>
      ${customerInfo.email ? `<p><strong>Email:</strong> ${customerInfo.email}</p>` : ''}
      <p><strong>Chuyến xe:</strong> ${selectedTrip.route}</p>
      <p><strong>Thời gian:</strong> ${selectedTrip.time} → ${arrivalHour}:${minutes.toString().padStart(2, '0')}${nextDay}</p>
      <p><strong>Loại xe:</strong> ${selectedTrip.type}</p>
      <p><strong>Ghế:</strong> ${selectedSeats.join(', ')}</p>
      <p><strong>Điểm đón:</strong> ${customerInfo.pickup || 'Theo chuyến'}</p>
      <p><strong>Điểm trả:</strong> ${customerInfo.dropoff || 'Theo chuyến'}</p>
      <p><strong>Thanh toán:</strong> ${paymentText[customerInfo.paymentMethod]}</p>
      <p style="margin-top:20px;font-size:22px;color:#FFCC00;"><strong>Tổng tiền: ${totalPrice.toLocaleString('vi-VN')} đ</strong></p>
    `;
  }

  const qrcodeContainer = document.getElementById('qrcode');
  if (qrcodeContainer) {
    qrcodeContainer.innerHTML = '';
    new QRCode(qrcodeContainer, {
      text: ticketCode,
      width: 160,
      height: 160
    });
  }
}