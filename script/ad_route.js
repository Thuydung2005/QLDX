// ad_route.js - Quản lý chuyến xe - Sao Nghệ 2025 - DYNAMIC DATA FROM API

document.addEventListener('DOMContentLoaded', function () {
    const modal = document.getElementById('routeModal');
    const detailModal = document.getElementById('detailModal');
    const openBtn = document.getElementById('openAddModal');
    const closeBtns = document.querySelectorAll('.close');
    const form = document.getElementById('routeForm');
    const tbody = document.querySelector('#routeTable tbody');

    let editingId = null;
    let routes = [];
    let vehicles = [];

    // Set minimum date to today
    const today = new Date().toISOString().split('T')[0];
    const depDateInput = document.getElementById('departureDate');
    if (depDateInput) {
        depDateInput.min = today;
    }

    const API_BASE = "/api/routes";

    // =============================================
    // LOAD DATA FROM API
    // =============================================

    async function loadRoutes() {
        try {
            const res = await fetch(API_BASE);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            routes = await res.json();
            renderTable();
        } catch (err) {
            console.error("Lỗi tải routes:", err);
            showError("Không thể tải danh sách chuyến từ server. Vui lòng kiểm tra console.");
        }
    }

    async function loadVehicles() {
        try {
            const res = await fetch(`${API_BASE}/vehicles`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            vehicles = await res.json();

            const $select = $('#vehiclePlate');
            $select.empty().append('<option value=""></option>');

            vehicles.forEach(v => {
                $select.append(`<option value="${v.licensePlate}" data-type="${v.type}" data-seats="${v.seats}">
                    ${v.licensePlate} - ${v.type} (${v.seats} chỗ)
                </option>`);
            });

            if ($select.hasClass("select2-hidden-accessible")) $select.select2('destroy');
            $select.select2({
                placeholder: "Nhập biển số để tìm xe...",
                allowClear: true,
                width: '100%',
                dropdownParent: $('#routeModal .modal-body')
            });
        } catch (err) {
            console.error("Lỗi tải vehicles:", err);
            showError("Không thể tải danh sách xe. Vui lòng kiểm tra console.");
        }
    }

    // =============================================
    // RENDER TABLE
    // =============================================

    function getSeatStatus(availableSeats, totalSeats = null) {
        if (availableSeats === 0) {
            return "Hết chỗ";
        } else if (availableSeats > 0) {
            return "Còn chỗ";
        } else {
            return "Còn chỗ"; // Dự phòng
        }
    }

    function renderTable(data = routes) {
        tbody.innerHTML = '';
        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:#888;padding:50px;">Không có chuyến xe nào</td></tr>';
            return;
        }

        data.forEach(r => {
            // Determine Sale Status style
            const saleClass = r.statusSale === 'Đã mở bán vé' ? 'active' : 'inactive'; // Assuming css for inactive exists or use maintenance color

            // Trip Status style
            const tripClass =
                r.tripStatus === 'Đang di chuyển' ? 'almost-full' :
                    r.tripStatus === 'Đã kết thúc chuyến' ? 'completed' : 'available';

            // Disable Edit if trip is completed
            const isCompleted = r.tripStatus === 'Đã kết thúc chuyến';
            const editBtnStyle = isCompleted ? 'style="opacity:0.5;pointer-events:none;background:#ccc"' : '';

            const tr = document.createElement('tr');
            tr.innerHTML = `
            <td><strong>#${r.id}</strong></td>
            <td>${r.route}</td>
            <td>${r.vehiclePlate}</td>
            <td>${r.vehicleType}</td>
            <td>${r.date} ${r.time}</td>
            <td><strong>${r.availableSeats}/${r.totalSeats}</strong></td>
            <td><strong style="color:#FFCC00;">${r.price.toLocaleString('vi-VN')}đ</strong></td>
            <td><span class="status ${saleClass === 'active' ? 'available' : 'full'}">${r.statusSale || 'Đã mở bán vé'}</span></td>
            <td><span class="status ${tripClass}">${r.tripStatus}</span></td>
            <td>
                <button class="action-btn view-btn" data-id="${r.id}" title="Xem"><i class="fas fa-eye"></i></button>
                <button class="action-btn edit-btn" data-id="${r.id}" title="Sửa" ${isCompleted ? 'disabled' : ''} ${editBtnStyle}><i class="fas fa-edit"></i></button>
                <button class="action-btn delete-btn" data-id="${r.id}" title="Xóa"><i class="fas fa-trash"></i></button>
            </td>
        `;
            tbody.appendChild(tr);
        });
    }

    // =============================================
    // MODAL CONTROLS
    // =============================================

    openBtn.onclick = () => {
        form.reset();
        loadVehicles();
        modal.style.display = 'flex';
    };

    const cancelBtns = document.querySelectorAll('.btn-cancel');

    [...closeBtns, ...cancelBtns].forEach(btn => btn.onclick = () => {
        modal.style.display = 'none';
        detailModal.style.display = 'none';
    });

    window.onclick = e => {
        if (e.target === modal || e.target === detailModal) {
            modal.style.display = 'none';
            detailModal.style.display = 'none';
        }
    };

    // =============================================
    // FORM SUBMIT - CREATE/UPDATE
    // =============================================

    form.onsubmit = async e => {
        e.preventDefault();
        const selected = document.querySelector('#vehiclePlate option:checked');

        if (!selected || !selected.value) {
            return showError("Vui lòng chọn xe");
        }

        const routeData = {
            route: document.getElementById('routePath').value,
            vehiclePlate: selected.value,
            vehicleType: selected.dataset.type,
            date: document.getElementById('departureDate').value,
            time: document.getElementById('departureTime').value,
            price: parseInt(document.getElementById('ticketPrice').value),
            tripStatus: document.getElementById('tripStatus').value,
            statusSale: document.getElementById('statusSale').value
        };

        try {
            const url = editingId ? `${API_BASE}/${editingId}` : API_BASE;
            const method = editingId ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(routeData)
            });

            if (!res.ok) {
                const errorData = await res.json().catch(() => ({}));
                throw new Error(errorData.message || `HTTP ${res.status}`);
            }

            await loadRoutes();
            modal.style.display = 'none';
            form.reset();
            showSuccess(editingId ? "Sửa chuyến thành công!" : "Thêm chuyến thành công!");
        } catch (err) {
            console.error("Lỗi lưu:", err);
            showError("Lỗi lưu chuyến: " + err.message);
        }
    };

    // =============================================
    // TABLE ACTIONS - VIEW/EDIT/DELETE
    // =============================================

    tbody.addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const id = btn.dataset.id;
        const r = routes.find(x => x.id === id);

        if (btn.classList.contains('view-btn')) {
            document.getElementById('detailId').textContent = r.id;
            document.getElementById('detailRoute').textContent = r.route;
            document.getElementById('detailVehicle').innerHTML = `<strong>${r.vehiclePlate}</strong> - ${r.vehicleType}`;
            document.getElementById('detailDeparture').innerHTML = `${r.date} ${r.time}`;
            document.getElementById('detailSeats').textContent = `${r.availableSeats}/${r.totalSeats}`;
            document.getElementById('detailPrice').textContent = r.price.toLocaleString('vi-VN') + 'đ';

            const seatEl = document.getElementById('detailSeatStatus');
            // Show Sale Status directly
            seatEl.textContent = r.statusSale || 'Đã mở bán vé';
            seatEl.className = 'status ' + (r.statusSale === 'Đã mở bán vé' ? 'available' : 'full');

            const tripEl = document.getElementById('detailTripStatus');
            tripEl.textContent = r.tripStatus;
            tripEl.className = 'status ' + (r.tripStatus === 'Đang di chuyển' ? 'almost-full' : r.tripStatus === 'Đã kết thúc chuyến' ? 'completed' : 'available');

            detailModal.style.display = 'flex';
        }

        if (btn.classList.contains('edit-btn')) {
            document.getElementById('routePath').value = r.route;
            document.getElementById('departureDate').value = r.date;
            document.getElementById('departureTime').value = r.time;
            document.getElementById('ticketPrice').value = r.price;
            document.getElementById('tripStatus').value = r.tripStatus;
            document.getElementById('statusSale').value = r.statusSale || 'Đã mở bán vé';

            await loadVehicles();
            setTimeout(() => $('#vehiclePlate').val(r.vehiclePlate).trigger('change'), 100);

            editingId = id;
            document.getElementById('modalTitle').textContent = 'Sửa thông tin chuyến';
            modal.style.display = 'flex';
        }

        if (btn.classList.contains('delete-btn')) {
            showConfirm(`Xóa chuyến #${r.id} - ${r.route} (${r.date} ${r.time})?`, async () => {
                try {
                    const res = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' });
                    if (!res.ok) {
                        const errorData = await res.json().catch(() => ({}));
                        throw new Error(errorData.message || "Lỗi xóa");
                    }

                    await loadRoutes();
                    showSuccess("Xóa chuyến thành công!");
                } catch (err) {
                    console.error("Lỗi xóa:", err);
                    showError("Lỗi xóa chuyến: " + err.message);
                }
            });
        }
    });

    // =============================================
    // FILTER FUNCTIONS
    // =============================================

    document.getElementById('applyFilter').onclick = () => {
        let filtered = routes;
        const date = document.getElementById('filterDate').value;
        const route = document.getElementById('filterRoute').value;
        const seat = document.getElementById('filterSeatStatus').value;
        const trip = document.getElementById('filterTripStatus').value;

        if (date) filtered = filtered.filter(r => r.date === date);
        if (route) filtered = filtered.filter(r => r.route === route);
        if (seat) filtered = filtered.filter(r => (r.statusSale || 'Đã mở bán vé') === seat);
        if (trip) filtered = filtered.filter(r => r.tripStatus === trip);

        renderTable(filtered);
    };

    document.getElementById('resetFilter').onclick = () => {
        document.querySelectorAll('#filterDate, #filterRoute, #filterSeatStatus, #filterTripStatus').forEach(el => el.value = '');
        renderTable();
    };

    // =============================================
    // INITIAL LOAD
    // =============================================

    loadRoutes();
});


