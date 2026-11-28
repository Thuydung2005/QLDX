// ad_booking.js - Quản lý đặt vé - Sao Nghệ 2025 - UPDATED
// Includes: Edit booking, Change ticket, Cancel ticket, History tracking

const VIP_34_LAYOUT = {
    "Tầng 1": [["C1-1", null, "A1-1"], ["C1-2", "B1-1", "A1-2"], ["C1-3", "B1-2", "A1-3"], ["C1-4", "B1-3", "A1-4"], ["C1-5", "B1-4", "A1-5"], ["C1-6", "B1-5", "A1-6"]],
    "Tầng 2": [["C2-1", null, "A2-1"], ["C2-2", "B2-1", "A2-2"], ["C2-3", "B2-2", "A2-3"], ["C2-4", "B2-3", "A2-4"], ["C2-5", "B2-4", "A2-5"], ["C2-6", "B2-5", "A2-6"]]
};

const ROYAL_24_VERTICAL = {
    "Tầng 1": [["A1", "A2"], ["A3", "A4"], ["A5", "A6"], ["A7", "A8"], ["A9", "A10"], ["A11", "A12"]],
    "Tầng 2": [["B1", "B2"], ["B3", "B4"], ["B5", "B6"], ["B7", "B8"], ["B9", "B10"], ["B11", "B12"]]
};

document.addEventListener('DOMContentLoaded', function () {
    // Set minimum date to today
    const today = new Date().toISOString().split('T')[0];
    const pickDateInput = document.getElementById('pickDate');
    if (pickDateInput) {
        pickDateInput.min = today;
        pickDateInput.value = today;
    }

    const modal = document.getElementById('bookingModal');
    const detailModal = document.getElementById('detailModal');
    const tbody = document.querySelector('#bookingTable tbody');
    const closeBtns = document.querySelectorAll('.close');

    let routes = [];
    let vehicles = [];
    let bookings = [];
    let selectedTrip = null;
    let selectedSeats = [];
    let selectedCustomerId = null; // Fix ReferenceError
    let currentViewBooking = null;

    // Edit mode variables
    let editingId = null;
    let isEditingMode = false;
    let oldTrip = null;
    let oldSeats = [];

    const holdId = 'AD-' + Math.random().toString(36).substring(2, 11);
    let holdInterval = null;

    const API_BASE_BOOKING = "/api/bookings";
    const API_BASE_ROUTE = "/api/routes";

    // =============================================
    // LOAD DATA FROM API
    // =============================================

    async function loadRoutes() {
        try {
            const res = await fetch(API_BASE_ROUTE);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            routes = await res.json();
            loadRouteSelect();
        } catch (err) {
            console.error("Lỗi tải routes:", err);
            showError("Không thể tải danh sách chuyến từ server.");
        }
    }

    async function loadVehicles() {
        try {
            const res = await fetch(`${API_BASE_ROUTE}/vehicles`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            vehicles = await res.json();
        } catch (err) {
            console.error("Lỗi tải vehicles:", err);
        }
    }

    async function loadBookings() {
        try {
            const res = await fetch(API_BASE_BOOKING);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            bookings = await res.json();
            renderTable();
        } catch (err) {
            console.error("Lỗi tải bookings:", err);
            showError("Không thể tải danh sách đặt vé từ server.");
        }
    }

    // =============================================
    // WIZARD STEPS
    // =============================================

    function showStep(step) {
        document.querySelectorAll('.step').forEach(s => s.style.display = 'none');
        document.getElementById('step' + step).style.display = 'block';
        if (step < 3) stopHoldTimer();
    }

    function resetForm() {
        document.getElementById('pickDate').value = '';
        document.getElementById('pickRoute').value = '';
        document.getElementById('customerName').value = '';
        document.getElementById('customerPhone').value = '';
        document.getElementById('pickupPoint').value = '';
        document.getElementById('dropoffPoint').value = '';
        document.getElementById('paymentMethod').value = 'Tiền mặt';
        document.getElementById('paymentStatus').value = 'Chưa thanh toán';
        document.getElementById('tripList').innerHTML = '';
        document.getElementById('seatMap').innerHTML = '';
        document.getElementById('selectedSeatsDisplay').textContent = 'Chưa chọn';
        document.getElementById('totalPriceDisplay').textContent = '0đ';
        document.getElementById('changeTripBtn').style.display = 'none';
        document.getElementById('modalTitle').textContent = 'Đặt vé mới';

        selectedTrip = null;
        selectedSeats = [];
        editingId = null;
        isEditingMode = false;
        oldTrip = null;
        oldSeats = [];
    }

    function loadRouteSelect() {
        const select = document.getElementById('pickRoute');
        const filterSelect = document.getElementById('filterRoute');
        const uniqueRoutes = [...new Set(routes.map(r => r.route))];
        select.innerHTML = '<option value="">-- Chọn tuyến đường --</option>';
        filterSelect.innerHTML = '<option value="">Tất cả tuyến</option>';
        uniqueRoutes.forEach(r => {
            select.innerHTML += `<option value="${r}">${r}</option>`;
            filterSelect.innerHTML += `<option value="${r}">${r}</option>`;
        });
    }

    // Bước 1 → 2
    document.getElementById('toStep2').onclick = () => {
        const date = document.getElementById('pickDate').value;
        const routeName = document.getElementById('pickRoute').value;
        if (!date || !routeName) return showWarning('Vui lòng chọn ngày và tuyến đường!');

        // Filter trips by exact date and status conditions
        const trips = routes.filter(r => r.date === date && r.route === routeName && r.tripStatus === 'Chưa xuất bến' && r.statusSale === 'Đã mở bán vé');
        const container = document.getElementById('tripList');
        container.innerHTML = trips.length === 0 ? '<p style="text-align:center;color:#aaa;padding:50px 0;">Không có chuyến nào</p>' : '';

        trips.sort((a, b) => a.time.localeCompare(b.time));
        trips.forEach(trip => {
            const seatsInfo = trip.availableSeats <= 5
                ? `<span style="color:#e74c3c;font-weight:bold;">Chỉ còn ${trip.availableSeats} ghế</span>`
                : `${trip.availableSeats}/${trip.totalSeats} ghế trống`;

            const item = document.createElement('div');
            item.className = 'trip-item-list';
            item.innerHTML = `
                <div class="trip-time"><strong>${trip.time}</strong><small>${trip.date}</small></div>
                <div class="trip-route">
                    <strong>${trip.route}</strong>
                    <div class="trip-vehicle">${trip.vehiclePlate} <span class="vehicle-type">(${trip.vehicleType})</span></div>
                </div>
                <div class="trip-seats">${seatsInfo}</div>
                <div class="trip-price"><strong>${trip.price.toLocaleString('vi-VN')}đ</strong></div>
                <div class="trip-action">
                    <button class="btn-select-trip ${trip.availableSeats === 0 ? 'disabled' : ''}" 
                            ${trip.availableSeats === 0 ? 'disabled' : ''}>Chọn chuyến</button>
                </div>
            `;

            const btn = item.querySelector('.btn-select-trip');
            btn.onclick = (e) => {
                e.stopPropagation();
                if (trip.availableSeats === 0) {
                    showWarning('Chuyến này đã hết ghế!');
                    return;
                }
                selectTrip(trip);
            };

            container.appendChild(item);
        });
        showStep(2);
    };

    document.getElementById('backToStep1').onclick = () => showStep(1);

    // Select trip → Step 3
    function selectTrip(trip) {
        selectedTrip = trip;
        updateTripInfoUI(trip);
        renderSeatMap(trip);
        showStep(3);
    }

    function updateTripInfoUI(trip) {
        const tripHTML = `
            <strong>${trip.route}</strong> - ${trip.date} ${trip.time}<br>
            Xe: ${trip.vehiclePlate} (${trip.vehicleType}) - Giá: ${trip.price.toLocaleString('vi-VN')}đ
        `;

        document.querySelectorAll('#selectedTripInfo').forEach(el => {
            el.innerHTML = tripHTML;
        });
    }

    function startHoldTimer() {
        stopHoldTimer();
        const timerContainer = document.getElementById('holdTimerContainer');
        const timerDisplay = document.getElementById('holdTimer');
        if (!timerContainer || !timerDisplay) return;

        timerContainer.style.display = 'flex';
        let timeLeft = 300;

        holdInterval = setInterval(() => {
            const mins = Math.floor(timeLeft / 60);
            const secs = timeLeft % 60;
            timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

            if (timeLeft <= 0) {
                clearInterval(holdInterval);
                showWarning('Hết thời gian giữ vé! Vui lòng chọn lại ghế.');
                selectedSeats = [];
                showStep(3);
                renderSeatMap(selectedTrip);
            }
            timeLeft--;
        }, 1000);
    }

    function stopHoldTimer() {
        if (holdInterval) clearInterval(holdInterval);
        const timerContainer = document.getElementById('holdTimerContainer');
        if (timerContainer) timerContainer.style.display = 'none';

        if (selectedTrip && selectedSeats.length > 0) {
            fetch('/api/holding/release', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ routeId: selectedTrip.id, seats: selectedSeats, holdId })
            });
        }
    }

    // Render seat map
    function renderSeatMap(trip, preSelectedSeats = []) {
        const seatMap = document.getElementById('seatMap');
        seatMap.innerHTML = '';

        const vehicle = vehicles.find(v => v.licensePlate === trip.vehiclePlate);
        if (!vehicle) {
            seatMap.innerHTML = '<p style="color:#e74c3c;text-align:center;">Không tìm thấy thông tin xe!</p>';
            return;
        }

        const layout = vehicle.type === 'ROYAL 24 CABIN' ? ROYAL_24_VERTICAL : VIP_34_LAYOUT;
        const isVIP = vehicle.type === 'VIP 34 CABIN';
        const hiddenSeats = vehicle.hiddenSeats || [];

        const bookedSeats = bookings
            .filter(b => b.routeId === trip.id && b.id !== editingId && b.returnStatus !== 'Hủy vé' && b.returnStatus !== 'Đổi vé')
            .flatMap(b => JSON.parse(b.seatNumbers || '[]'));

        // Fetch held seats 
        fetch(`/api/holding/seats/${trip.id}?holdId=${holdId}`)
            .then(res => res.json())
            .then(data => {
                const heldSeats = data.heldSeats || [];
                continueRendering(heldSeats);
            });

        function continueRendering(heldSeats) {
            Object.keys(layout).forEach(floorName => {
                const floorDiv = document.createElement('div');
                floorDiv.className = isVIP ? 'floor vip-floor' : 'floor';
                floorDiv.innerHTML = `
                <div class="floor-title">${floorName}</div>
                <div class="steering"><i class="fas fa-dharmachakra"></i></div>
                <div class="seats-grid ${isVIP ? 'vip-layout' : 'vertical-layout'}"></div>
            `;
                const grid = floorDiv.querySelector('.seats-grid');

                layout[floorName].forEach(row => {
                    row.forEach(code => {
                        const seat = document.createElement('div');

                        if (!code) {
                            seat.className = 'seat empty-slot';
                            grid.appendChild(seat);
                            return;
                        }

                        seat.className = 'seat';
                        seat.dataset.code = code;
                        seat.innerHTML = `<strong>${code}</strong><span>${(trip.price / 1000).toLocaleString('vi-VN')}K</span>`;

                        if (hiddenSeats.includes(code)) {
                            seat.classList.add('seat-hidden');
                        } else if (bookedSeats.includes(code) && !preSelectedSeats.includes(code)) {
                            seat.classList.add('booked');
                        } else if (heldSeats.includes(code)) {
                            seat.classList.add('booked');
                            seat.style.opacity = '0.5';
                            seat.title = "Đang được giữ bởi người khác";
                        } else {
                            seat.classList.add('available');
                            seat.onclick = () => {
                                if (seat.classList.contains('selected')) {
                                    seat.classList.remove('selected');
                                    selectedSeats = selectedSeats.filter(c => c !== code);
                                } else {
                                    if (selectedSeats.length >= 5) {
                                        showWarning('Chỉ được chọn tối đa 5 ghế!');
                                        return;
                                    }
                                    seat.classList.add('selected');
                                    selectedSeats.push(code);
                                }
                                updateSummary(trip);
                            };
                        }

                        if (preSelectedSeats.includes(code)) {
                            seat.classList.add('selected');
                            if (!selectedSeats.includes(code)) {
                                selectedSeats.push(code);
                            }
                        }

                        grid.appendChild(seat);
                    });
                });

                seatMap.appendChild(floorDiv);
            });
            updateSummary(trip);
        }
    }

    document.getElementById('backToStep2').onclick = () => showStep(2);

    function updateSummary(trip) {
        const seatsText = selectedSeats.length > 0 ? selectedSeats.sort().join(', ') : 'Chưa chọn';
        const total = selectedSeats.length * trip.price;
        const totalText = total.toLocaleString('vi-VN') + 'đ';

        document.querySelector('#step3 #selectedSeatsDisplay').textContent = seatsText;
        document.querySelector('#step3 #totalPriceDisplay').textContent = totalText;
        document.querySelector('#step4 #selectedSeatsDisplay').textContent = seatsText;
        document.querySelector('#step4 #totalPriceDisplay').textContent = totalText;
    }

    // Step 3 → 4
    document.getElementById('toStep4').onclick = () => {
        if (selectedSeats.length === 0) {
            showWarning('Vui lòng chọn ít nhất 1 ghế!');
            return;
        }

        if (isEditingMode) {
            // No need to hold seats when editing (they are already booked or being updated)
            showStep(4);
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
                showStep(4);
            } else {
                showError(data.message || 'Ghế đã bị chọn bởi người khác.');
                renderSeatMap(selectedTrip);
            }
        });
    };


    document.getElementById('backToStep3').onclick = () => showStep(3);

    // Change trip button
    document.getElementById('changeTripBtn').onclick = () => {
        const currentBooking = bookings.find(b => b.id === editingId);
        if (currentBooking && currentBooking.change_count >= 1) {
            showWarning('Vé này đã đổi 1 lần rồi. Không thể đổi thêm!');
            return;
        }

        oldTrip = selectedTrip;
        oldSeats = [...selectedSeats];
        selectedTrip = null;
        selectedSeats = [];
        showStep(1);
    };

    // Save booking

    // --- ADD CUSTOMER LOGIC ---
    let saveNewCustomer = false;
    // Old logic removed to support direct add


    // --- FORM SUBMIT ---
    document.getElementById('bookingForm').onsubmit = async e => {
        e.preventDefault();

        if (!selectedTrip || selectedSeats.length === 0) {
            showError('Lỗi: Thiếu thông tin chuyến hoặc ghế!');
            return;
        }

        // Validation for new fields if not selecting existing customer (optional strictness)
        // Since we allow free text for booking contact info, strictly speaking we only need name/phone

        const payload = {
            routeId: selectedTrip.id,
            customerId: selectedCustomerId || null, // If explicit generic add, this might be null
            saveNewCustomer: saveNewCustomer, // SEND FLAG
            customerName: document.getElementById('customerName').value.trim(),
            customerPhone: document.getElementById('customerPhone').value.trim(),
            customerEmail: document.getElementById('customerEmail').value.trim(),
            customerGender: document.getElementById('customerGender').value,
            seatNumbers: selectedSeats,
            totalAmount: (selectedTrip.price * selectedSeats.length),
            paymentMethod: document.getElementById('paymentMethod').value,
            paymentStatus: document.getElementById('paymentStatus').value,
            pickupPoint: document.getElementById('pickupPoint').value.trim(),
            dropoffPoint: document.getElementById('dropoffPoint').value.trim()
        };

        try {
            let url, method;

            if (editingId && isEditingMode) {
                // Determine if it's "Change Ticket" (Route change) or just "Edit Info/Seats" (Same route)
                if (oldTrip && oldTrip.id !== selectedTrip.id) {
                    // Change ticket (New Route)
                    url = `${API_BASE_BOOKING}/${editingId}/change`;
                    method = 'PATCH';
                    payload.newRouteId = selectedTrip.id;
                    payload.newSeatNumbers = selectedSeats.sort();
                } else {
                    // Edit booking (Same Route, Maybe new seats)
                    url = `${API_BASE_BOOKING}/${editingId}`;
                    method = 'PUT';
                }
            } else {
                // Create new
                url = API_BASE_BOOKING;
                method = 'POST';
            }

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `HTTP ${res.status}`);
            }

            await loadBookings();
            await loadRoutes();
            modal.style.display = 'none';
            resetForm();

            if (data.refund) {
                showSuccess(`${data.message}! Hoàn tiền: ${data.refund.toLocaleString('vi-VN')}đ`);
            } else {
                showSuccess(data.message || (editingId ? "Cập nhật thành công!" : `Đặt vé thành công! Mã: ${data.code}`));
            }
        } catch (err) {
            console.error("Lỗi lưu booking:", err);
            showError("Lỗi: " + err.message);
        }
    };

    // =============================================
    // RENDER TABLE
    // =============================================

    function renderTable() {
        tbody.innerHTML = '';
        bookings.forEach(b => {
            const seats = JSON.parse(b.seatNumbers || '[]');
            const seatsDisplay = seats.join(', ');
            const paymentClass = b.paymentStatus === 'Đã thanh toán' ? 'paid' : 'unpaid';

            // Show return status only if it exists
            const returnHTML = b.returnStatus ? `<span class="status ${b.returnStatus === 'Hủy vé' ? 'cancelled' : 'changed'}">${b.returnStatus}</span>` : '';

            const tr = document.createElement('tr');
            // Using b.departureTime from backend which is now formatted properly "HH:mm DD/MM/YYYY"
            // Or construct it:
            let timeDisplay = b.departureTime || b.bookingDate;

            tr.innerHTML = `
                <td><strong>${b.code || '-'}</strong></td>
                <td>${b.customerName}</td>
                <td>${b.customerPhone}</td>
                <td>${b.routeName}<br><small style="color:#aaa">${b.departureTime || b.bookingDate}</small></td>
                <td><strong>${seatsDisplay}</strong></td>
                <td>${b.pickupPoint || '-'}</td>
                <td>${b.dropoffPoint || '-'}</td>
                <td><strong style="color:#FFCC00;">${(b.totalAmount || 0).toLocaleString()}đ</strong></td>
                <td><span class="status ${paymentClass}">${b.paymentStatus}</span></td>
                <td>${returnHTML}</td>
                <td style="text-align:center;">
                    <button class="action-btn view-btn" data-id="${b.id}" title="Xem"><i class="fas fa-eye"></i></button>
                    <button class="action-btn edit-btn" data-id="${b.id}" title="Sửa" ${b.returnStatus === 'Hủy vé' ? 'disabled' : ''}><i class="fas fa-edit"></i></button>
                    <button class="action-btn delete-btn" data-id="${b.id}" title="Xóa"><i class="fas fa-trash"></i></button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // =============================================
    // TABLE ACTIONS
    // =============================================

    tbody.addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const id = btn.dataset.id;
        const b = bookings.find(x => x.id === id);
        if (!b) return;

        if (btn.classList.contains('edit-btn')) {
            if (b.returnStatus === 'Hủy vé') {
                showWarning('Vé đã hủy không thể sửa!');
                return;
            }

            editingId = b.id;
            isEditingMode = true;
            const route = routes.find(r => r.id === b.routeId);
            if (!route) {
                // Fallback for when current route might not be in the list?
                // Should not happen unless route is deleted.
                showError('Không tìm thấy thông tin chuyến!');
                return;
            }

            oldTrip = route;
            oldSeats = JSON.parse(b.seatNumbers);

            // Populate form
            document.getElementById('customerName').value = b.customerName;
            document.getElementById('customerPhone').value = b.customerPhone;
            document.getElementById('pickupPoint').value = b.pickupPoint || '';
            document.getElementById('dropoffPoint').value = b.dropoffPoint || '';
            document.getElementById('paymentMethod').value = b.paymentMethod || 'Tiền mặt';
            document.getElementById('paymentStatus').value = b.paymentStatus || 'Chưa thanh toán';

            document.getElementById('modalTitle').textContent = `Sửa vé - Mã: ${b.code}`;

            // Show change trip button if not changed yet
            const changeTripBtn = document.getElementById('changeTripBtn');
            if (b.change_count >= 1 || b.returnStatus === 'Đổi vé') {
                changeTripBtn.style.display = 'none';
            } else {
                changeTripBtn.style.display = 'inline-flex';
            }

            selectedTrip = route;
            selectedSeats = [];
            updateTripInfoUI(route);
            renderSeatMap(route, oldSeats);
            showStep(3);
            modal.style.display = 'flex';
            return;
        }

        if (btn.classList.contains('view-btn')) {
            currentViewBooking = b;
            const seats = JSON.parse(b.seatNumbers || '[]');

            document.getElementById('viewCode').textContent = b.code || '—';
            document.getElementById('viewName').textContent = b.customerName;
            document.getElementById('viewPhone').textContent = b.customerPhone;
            document.getElementById('viewRoute').textContent = b.routeName || '—';
            // Use pre-formatted date string from backend
            document.getElementById('viewDateTime').textContent = b.departureTime || '';

            document.getElementById('viewPickup').textContent = b.pickupPoint || '-';
            document.getElementById('viewDropoff').textContent = b.dropoffPoint || '-';
            document.getElementById('viewSeat').textContent = seats.join(', ');
            document.getElementById('viewPrice').textContent = (b.totalAmount || 0).toLocaleString() + 'đ';
            document.getElementById('viewPaymentMethod').textContent = b.paymentMethod || 'Tiền mặt';
            document.getElementById('viewPaymentStatus').textContent = b.paymentStatus;
            document.getElementById('viewPaymentStatus').className = 'status ' + (b.paymentStatus === 'Đã thanh toán' ? 'paid' : 'unpaid');

            // Show/hide cancel status
            if (b.returnStatus) {
                document.getElementById('viewCancelStatus').textContent = b.returnStatus;
                document.getElementById('viewCancelStatus').className = 'status ' + (b.returnStatus === 'Hủy vé' ? 'cancelled' : 'changed');
                document.getElementById('viewCancelStatus').style.display = 'inline-block';
            } else {
                document.getElementById('viewCancelStatus').style.display = 'none';
            }

            // Parse history if exists for specific boxes
            let exchangeHistory = null;
            let cancelHistory = null;

            if (b.history) {
                let historyArray;
                try {
                    historyArray = typeof b.history === 'string' ? JSON.parse(b.history) : b.history;
                } catch (e) { historyArray = []; }

                // Find the latest "Đổi vé" and "Hủy vé" entries
                const reversedHistory = [...historyArray].reverse();
                exchangeHistory = reversedHistory.find(h => h.action === 'Đổi vé');
                cancelHistory = reversedHistory.find(h => h.action === 'Hủy vé');
            }

            // Populate specific Exchange Box (Yellow)
            const exchangeBox = document.getElementById('exchangeHistoryBox');
            const exchangeContent = document.getElementById('exchangeHistoryContent');
            if (exchangeHistory) {
                exchangeBox.style.display = 'block';
                // Darker colors for readability on yellow background
                const diffColor = exchangeHistory.refund.includes('Hoàn tiền') ? '#1b5e20' : (exchangeHistory.refund.includes('Trả thêm') ? '#e65100' : '#2c3e50');
                exchangeContent.innerHTML = `
                    <strong style="color:#d35400; font-size:15px; display:block; margin-bottom:5px;">
                        <i class="fas fa-exchange-alt"></i> Lịch sử đổi vé:
                    </strong>
                    <strong>Ngày giờ:</strong> ${exchangeHistory.time}<br>
                    <strong>Nội dung:</strong> ${exchangeHistory.details}<br>
                    <strong>Chênh lệch:</strong> <span style="color:${diffColor}; font-weight:bold;">${exchangeHistory.refund}</span>
                `;
            } else {
                exchangeBox.style.display = 'none';
            }

            // Populate specific Cancel Box (Red)
            const cancelBox = document.getElementById('cancelHistoryBox');
            const cancelContent = document.getElementById('cancelHistoryContent');
            if (cancelHistory) {
                cancelBox.style.display = 'block';
                // Darker colors for readability on red background
                const refundColor = cancelHistory.refund.includes('0%') ? '#c62828' : '#1b5e20';
                cancelContent.innerHTML = `
                    <strong style="color:#c0392b; font-size:15px; display:block; margin-bottom:5px;">
                        <i class="fas fa-times-circle"></i> Lịch sử hủy vé:
                    </strong>
                    <strong>Ngày giờ:</strong> ${cancelHistory.time}<br>
                    <strong>Nội dung:</strong> ${cancelHistory.details}<br>
                    <strong>Hoàn tiền:</strong> <span style="color:${refundColor}; font-weight:bold;">${cancelHistory.refund}</span>
                `;
            } else {
                cancelBox.style.display = 'none';
            }

            document.getElementById('viewBookedDate').textContent = new Date(b.bookingDate).toLocaleString('vi-VN');

            // Show/hide change button
            const changeBtn = document.getElementById('changeTicketBtnInView');
            if (b.change_count >= 1 || b.returnStatus === 'Hủy vé') {
                changeBtn.style.display = 'none';
            } else {
                changeBtn.style.display = 'inline-block';
            }

            // Show/hide cancel button
            const cancelBtn = document.getElementById('cancelTicketBtn');
            const printBtn = document.getElementById('printTicketBtn');

            if (b.returnStatus === 'Hủy vé') {
                cancelBtn.style.display = 'none';
                printBtn.style.display = 'none';
            } else {
                cancelBtn.style.display = 'inline-block';
                printBtn.style.display = 'inline-block';
            }

            detailModal.style.display = 'flex';
        }

        if (btn.classList.contains('delete-btn')) {
            showConfirm(`Xóa vé "${b.code}"?`, async () => {
                try {
                    const res = await fetch(`${API_BASE_BOOKING}/${id}`, { method: 'DELETE' });
                    const data = await res.json();

                    if (!res.ok) {
                        throw new Error(data.message || "Lỗi xóa");
                    }

                    await loadBookings();
                    await loadRoutes();
                    showSuccess("Xóa vé thành công!");
                } catch (err) {
                    console.error("Lỗi xóa vé:", err);
                    showError("Lỗi: " + err.message);
                }
            });
        }
    });

    // Change ticket button in detail modal
    document.getElementById('changeTicketBtnInView').onclick = () => {
        const b = currentViewBooking;
        if (!b) return;

        if (b.change_count >= 1 || b.returnStatus === 'Đã đổi') {
            showWarning('Vé này đã được đổi 1 lần rồi!');
            return;
        }

        detailModal.style.display = 'none';
        const editBtn = tbody.querySelector(`.edit-btn[data-id="${b.id}"]`);
        if (editBtn) editBtn.click();
    };

    // Cancel ticket button in detail modal
    document.getElementById('cancelTicketBtn').onclick = () => {
        showConfirm('Hủy vé này? Hoàn 100% nếu còn >=6h, Mất tiền nếu <6h', async () => {
            const b = currentViewBooking;
            try {
                const res = await fetch(`${API_BASE_BOOKING}/${b.id}/cancel`, { method: 'PATCH' });
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.message || "Lỗi hủy vé");
                }

                await loadBookings();
                await loadRoutes();
                detailModal.style.display = 'none';
                showSuccess(`${data.message}! Hoàn ${data.refundPercentage}%: ${data.refund.toLocaleString('vi-VN')}đ`);
            } catch (err) {
                console.error("Lỗi hủy vé:", err);
                showError("Lỗi: " + err.message);
            }
        });
    };

    document.getElementById('printTicketBtn').onclick = () => {
        const b = currentViewBooking;
        if (!b) return;
        preparePrintArea(b);
        // Wait for QR code rendering before printing
        setTimeout(() => {
            window.print();
        }, 150);
    };

    function preparePrintArea(b) {
        const printArea = document.getElementById('printArea');
        const route = routes.find(r => r.id === b.routeId) || {};
        const seats = JSON.parse(b.seatNumbers || '[]');
        const bookingDate = new Date(b.bookingDate);
        const bookingDateStr = bookingDate.toLocaleDateString('vi-VN');
        const bookingTimeStr = bookingDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

        printArea.innerHTML = `
            <div class="ticket-premium">
                <!-- Header: Logo, Name, Hotline -->
                <div class="p-header">
                    <div class="p-brand">
                        <img src="../picture/logo.png" alt="Sao Nghệ" class="p-logo">
                        <div class="p-company">
                            <h1>SAO NGHỆ LIMOUSINE</h1>
                            <p>Sự hài lòng của quý khách là ưu tiên hàng đầu</p>
                        </div>
                    </div>
                    <div class="p-hotline">
                        <div class="hl-label">HOTLINE</div>
                        <div class="hl-number">1900 6484</div>
                    </div>
                </div>

                <!-- Success Header: Date/Time -->
                <div class="p-success-strip">
                    <div class="p-success-title"><i class="fas fa-check-circle"></i> MUA VÉ THÀNH CÔNG</div>
                    <div class="p-timestamp">
                        <span>Ngày đặt: <strong>${bookingDateStr}</strong></span>
                        <span class="p-sep">|</span>
                        <span>Giờ đặt: <strong>${bookingTimeStr}</strong></span>
                    </div>
                </div>

                <div class="p-main-content">
                    <!-- Customer + QR -->
                    <div class="p-customer-row">
                        <div class="p-user-info">
                            <div class="p-sec-title">THÔNG TIN KHÁCH HÀNG</div>
                            <div class="p-field"><span><i class="fas fa-user-circle"></i> Họ tên:</span> <strong>${b.customerName}</strong></div>
                            <div class="p-field"><span><i class="fas fa-phone-alt"></i> Điện thoại:</span> <strong>${b.customerPhone}</strong></div>
                            <div class="p-field"><span><i class="fas fa-tag"></i> Mã vé:</span> <strong class="p-code">${b.code || '—'}</strong></div>
                        </div>
                        <div class="p-qr-area">
                            <div id="printQRCode" class="real-qr-premium"></div>
                            <div class="p-qr-label">MÃ SOÁT VÉ</div>
                        </div>
                    </div>

                    <!-- Trip Info -->
                    <div class="p-trip-card">
                        <div class="p-sec-title">THÔNG TIN CHUYẾN ĐI</div>
                        <div class="p-trip-grid">
                            <div class="p-grid-item full">
                                <span class="p-label"><i class="fas fa-route"></i> Tuyến:</span>
                                <span class="p-value p-route-name">${b.routeName}</span>
                            </div>
                            <div class="p-grid-item">
                                <span class="p-label"><i class="fas fa-calendar-alt"></i> Ngày giờ:</span>
                                <span class="p-value">${b.departureTime || ''}</span>
                            </div>
                            <div class="p-grid-item">
                                <span class="p-label"><i class="fas fa-chair"></i> Ghế:</span>
                                <span class="p-value p-seats">${seats.join(', ')}</span>
                            </div>
                        </div>
                    </div>

                    <!-- Pick-up/Drop-off -->
                    <div class="p-points">
                        <div class="p-point p-pickup">
                            <i class="fas fa-map-marker-alt"></i>
                            <div class="p-point-content">
                                <div class="p-label">ĐIỂM ĐÓN</div>
                                <div class="p-value">${b.pickupPoint || '-'}</div>
                            </div>
                        </div>
                        <div class="p-point p-dropoff">
                            <i class="fas fa-map-pin"></i>
                            <div class="p-point-content">
                                <div class="p-label">ĐIỂM TRẢ</div>
                                <div class="p-value">${b.dropoffPoint || '-'}</div>
                            </div>
                        </div>
                    </div>

                    <!-- Vehicle Plate -->
                    <div class="p-vehicle-strip">
                        <span class="p-label"><i class="fas fa-bus"></i> BIỂN SỐ XE DI CHUYỂN:</span>
                        <span class="p-plate">${route.vehiclePlate || 'ĐANG CẬP NHẬT'}</span>
                    </div>
                </div>

                <!-- Footer: Wishes & Thanks -->
                <div class="p-footer">
                    <div class="p-price-area">
                        <div class="p-price-label">TỔNG TIỀN THANH TOÁN</div>
                        <div class="p-total-amount">${(b.totalAmount || 0).toLocaleString()} VNĐ</div>
                    </div>
                    <div class="p-thanks">
                        <p class="p-wish">Chúc quý khách một chuyến đi thượng lộ bình an!</p>
                        <p class="p-note">Cảm ơn quý khách đã tin tưởng và đồng hành cùng Sao Nghệ.</p>
                    </div>
                </div>
                
                <div class="p-print-time">In lúc: ${new Date().toLocaleString('vi-VN')}</div>
            </div>
        `;

        // Generate the real QR code inside the div
        setTimeout(() => {
            const qrElement = document.getElementById("printQRCode");
            if (qrElement) {
                new QRCode(qrElement, {
                    text: b.code || "SAONGHE",
                    width: 120,
                    height: 120,
                    colorDark: "#000000",
                    colorLight: "#ffffff",
                    correctLevel: QRCode.CorrectLevel.H
                });
            }
        }, 10);
    }

    // Modal controls
    document.getElementById('openAddModal').onclick = () => {
        resetForm();
        showStep(1);
        modal.style.display = 'flex';
    };

    const cancelBtns = document.querySelectorAll('.btn-cancel');

    [...closeBtns, ...cancelBtns].forEach(btn => btn.onclick = () => {
        stopHoldTimer();
        modal.style.display = detailModal.style.display = 'none';
        resetForm();
    });

    window.onclick = e => {
        if (e.target.classList.contains('modal')) {
            modal.style.display = detailModal.style.display = 'none';
            resetForm();
        }
    };

    // =============================================
    // INITIAL LOAD
    // =============================================

    // =============================================
    // QUICK SEARCH CUSTOMER (CUSTOM DROPDOWN)
    // =============================================

    const searchInput = document.getElementById('quickSearchPhone');
    const dropdown = document.getElementById('searchDropdown');
    let searchTimeout = null;

    searchInput.addEventListener('input', () => {
        const keyword = searchInput.value.trim();
        if (searchTimeout) clearTimeout(searchTimeout);

        if (!keyword) {
            dropdown.innerHTML = '';
            dropdown.classList.remove('show');
            return;
        }

        searchTimeout = setTimeout(async () => {
            try {
                const res = await fetch(`/api/customers/search?keyword=${encodeURIComponent(keyword)}`);
                const customers = await res.json();

                if (customers.length > 0) {
                    dropdown.innerHTML = customers.map(c => `
                        <div class="search-item" data-json='${JSON.stringify(c)}'>
                            <div class="item-icon">
                                <i class="fas fa-user"></i>
                            </div>
                            <div class="item-info">
                                <strong>${c.fullName}</strong>
                                <span><i class="fas fa-phone-alt" style="font-size:11px; margin-right:5px;"></i>${c.phone}</span>
                            </div>
                            <div class="item-meta">
                                ${c.email ? `<span><i class="fas fa-envelope" style="margin-right:5px;"></i>${c.email}</span>` : ''}
                                <span style="display:block; margin-top:2px;">${c.gender || ''}</span>
                            </div>
                        </div>
                    `).join('');
                    dropdown.classList.add('show');

                    // Add click events to items
                    document.querySelectorAll('.search-item').forEach(item => {
                        item.onclick = () => {
                            const c = JSON.parse(item.dataset.json);
                            selectedCustomerId = c.id; // Set selected ID
                            fillCustomerInfo(c);
                            dropdown.classList.remove('show');
                            // searchInput.value = ''; // Optional: Clear search input
                        };
                    });
                } else {
                    dropdown.innerHTML = '<div style="padding:15px;text-align:center;color:#999;">Không tìm thấy kết quả</div>';
                    dropdown.classList.add('show');
                }

            } catch (err) {
                console.error("Lỗi search:", err);
            }
        }, 300);
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.remove('show');
        }
    });

    // =============================================
    // ADD NEW CUSTOMER DIRECTLY FROM FORM
    // =============================================
    const btnAddCustomer = document.getElementById('btnAddCustomer');
    if (btnAddCustomer) {
        btnAddCustomer.addEventListener('click', async () => {
            const fullName = document.getElementById('customerName').value.trim();
            const phone = document.getElementById('customerPhone').value.trim();
            const email = document.getElementById('customerEmail').value.trim();
            const gender = document.getElementById('customerGender').value;

            if (!fullName || !phone) {
                showError('Vui lòng nhập Họ tên và Số điện thoại!');
                return;
            }

            // Simple phone validation
            if (!/^\d{10,11}$/.test(phone)) {
                showError('Số điện thoại không hợp lệ!');
                return;
            }

            try {
                const btn = btnAddCustomer;
                const originalText = btn.innerHTML;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang xử lý...';
                btn.disabled = true;

                const response = await fetch('/api/customers', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ fullName, phone, email, gender })
                });

                const resData = await response.json();

                if (resData.success) {
                    showSuccess('Thêm khách hàng mới thành công!');
                    selectedCustomerId = resData.customerId; // Set newly created ID

                    // Optional: Visual feedback that customer is selected
                    // Maybe lock the phone field or just leave it?
                    // For now just toast is enough.
                } else {
                    showError(resData.message || 'Lỗi khi thêm khách hàng.');
                }

            } catch (err) {
                console.error('Lỗi thêm khách hàng:', err);
                showError('Lỗi kết nối server.');
            } finally {
                btnAddCustomer.innerHTML = '<i class="fas fa-plus"></i> Thêm khách hàng';
                btnAddCustomer.disabled = false;
            }
        });
    }

    function fillCustomerInfo(c) {
        document.getElementById('customerName').value = c.fullName;
        document.getElementById('customerPhone').value = c.phone;
        document.getElementById('customerEmail').value = c.email || '';
        document.getElementById('customerGender').value = c.gender || '';
    }

    function resetCustomerFields() {
        document.getElementById('customerName').value = '';
        document.getElementById('customerPhone').value = '';
        document.getElementById('customerEmail').value = '';
        document.getElementById('customerGender').value = '';
    }

    loadRoutes();
    loadVehicles();
    loadBookings();
});