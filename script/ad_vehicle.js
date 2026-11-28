// ad_vehicle.js – Frontend hoàn chỉnh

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

const ROYAL_24_VERTICAL = {
    "Tầng 1": [
        ["A1", "A2"], ["A3", "A4"], ["A5", "A6"], ["A7", "A8"], ["A9", "A10"], ["A11", "A12"]
    ],
    "Tầng 2": [
        ["B1", "B2"], ["B3", "B4"], ["B5", "B6"], ["B7", "B8"], ["B9", "B10"], ["B11", "B12"]
    ]
};

document.addEventListener('DOMContentLoaded', function () {
    const modal = document.getElementById('vehicleModal');
    const openBtn = document.getElementById('openAddModal');
    const closeBtn = document.querySelector('.close');
    const cancelBtn = document.querySelector('.btn-cancel');
    const form = document.getElementById('vehicleForm');
    const tbody = document.querySelector('#vehicleTable tbody');
    const seatMap = document.getElementById('seatMap');
    const typeSelect = document.getElementById('vehicleType');

    let editingId = null;
    let vehicles = [];

    const API_BASE = "/api/vehicles";

    // =============================================
    // LOAD DANH SÁCH XE
    // =============================================
    async function loadVehicles() {
        try {
            const res = await fetch(API_BASE);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            vehicles = await res.json();
            renderTable();
        } catch (err) {
            console.error("Lỗi tải vehicles:", err);
            showError("Không thể tải danh sách xe từ server. Vui lòng kiểm tra console.");
        }
    }

    // =============================================
    // RENDER BẢNG XE
    // =============================================
    // =============================================
    // RENDER BẢNG XE
    // =============================================
    function renderTable(data = vehicles) {
        tbody.innerHTML = '';
        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#888;padding:30px;">Không tìm thấy xe phù hợp</td></tr>';
            return;
        }

        data.forEach(v => {
            const total = v.type.includes('24') ? 24 : 34;
            const hidden = v.hiddenSeats ? v.hiddenSeats.length : 0;
            const active = total - hidden;

            let statusClass = 'active';
            if (v.status === 'Bảo trì') statusClass = 'maintenance';
            if (v.status === 'Dừng hoạt động') statusClass = 'inactive';

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${v.id}</strong></td>
                <td>${v.licensePlate}</td>
                <td>${v.type}</td>
                <td>${active}/${total}</td>
                <td><span class="status ${statusClass}">${v.status}</span></td>
                <td>
                    <button class="action-btn edit-btn" data-id="${v.id}"><i class="fas fa-edit"></i></button>
                    <button class="action-btn delete-btn" data-id="${v.id}"><i class="fas fa-trash"></i></button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // =============================================
    // FILTER LOGIC
    // =============================================
    function filterVehicles() {
        const searchText = document.getElementById('searchVehicle').value.toLowerCase();
        const type = document.getElementById('filterType').value;
        const status = document.getElementById('filterStatus').value;

        const filtered = vehicles.filter(v => {
            const matchSearch = (v.licensePlate && v.licensePlate.toLowerCase().includes(searchText)) ||
                (v.id && v.id.toLowerCase().includes(searchText));
            const matchType = type ? v.type === type : true;
            const matchStatus = status ? v.status === status : true;
            return matchSearch && matchType && matchStatus;
        });

        renderTable(filtered);
    }

    document.getElementById('applyFilter').onclick = filterVehicles;
    document.getElementById('resetFilter').onclick = () => {
        document.getElementById('searchVehicle').value = '';
        document.getElementById('filterType').value = '';
        document.getElementById('filterStatus').value = '';
        renderTable(vehicles);
    };

    // =============================================
    // RENDER SƠ ĐỒ GHẾ
    // =============================================
    function renderSeatMap(type, hiddenSeats = []) {
        seatMap.innerHTML = '';
        const layout = type === 'ROYAL 24 CABIN' ? ROYAL_24_VERTICAL : VIP_34_LAYOUT;
        const isVIP = type === 'VIP 34 CABIN';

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
                    if (!code || code === null) {
                        const empty = document.createElement('div');
                        empty.className = 'seat empty-slot';
                        grid.appendChild(empty);
                        return;
                    }

                    const seat = document.createElement('div');
                    seat.className = 'seat available';
                    seat.dataset.code = code;
                    seat.innerHTML = `<strong>${code}</strong>`;

                    if (hiddenSeats.includes(code)) {
                        seat.classList.remove('available');
                        seat.classList.add('seat-hidden');
                    }

                    grid.appendChild(seat);
                });
            });

            seatMap.appendChild(floorDiv);
        });

        // Event delegation để click ghế
        seatMap.onclick = (e) => {
            const seat = e.target.closest('.seat');
            if (seat && seat.dataset.code) {
                seat.classList.toggle('seat-hidden');
                seat.classList.toggle('available');
            }
        };
    }

    // =============================================
    // XỬ LÝ THAY ĐỔI LOẠI XE
    // =============================================
    typeSelect.onchange = () => {
        const type = typeSelect.value;
        if (type) {
            // Khi đổi loại xe → reset ghế ẩn về rỗng
            renderSeatMap(type, []);
        } else {
            seatMap.innerHTML = '<p style="text-align:center;color:#888;margin:40px 0;">Chọn loại xe để xem sơ đồ</p>';
        }
    };

    // =============================================
    // MỞ MODAL THÊM XE
    // =============================================
    openBtn.onclick = () => {
        form.reset();
        editingId = null;
        document.getElementById('modalTitle').textContent = 'Thêm xe mới';
        seatMap.innerHTML = '<p style="text-align:center;color:#888;margin:40px 0;">Chọn loại xe để xem sơ đồ</p>';
        modal.style.display = 'flex';
    };

    // =============================================
    // ĐÓNG MODAL
    // =============================================
    [closeBtn, cancelBtn].forEach(btn => {
        btn.onclick = () => modal.style.display = 'none';
    });

    window.onclick = e => {
        if (e.target === modal) modal.style.display = 'none';
    };

    // =============================================
    // SUBMIT FORM (THÊM/SỬA XE)
    // =============================================
    form.onsubmit = async e => {
        e.preventDefault();

        // Lấy dữ liệu từ form
        const licensePlate = document.getElementById('licensePlate').value.trim();
        const selectedType = document.getElementById('vehicleType').value;
        const status = document.getElementById('status').value;

        // Validate
        if (!selectedType) {
            return showError("Vui lòng chọn loại xe");
        }
        if (!licensePlate) {
            return showError("Vui lòng nhập biển số xe");
        }

        // Lấy danh sách ghế ẩn từ sơ đồ
        const hiddenSeatsElements = seatMap.querySelectorAll('.seat-hidden'); // Changed from .seat.hidden to .seat-hidden
        const hiddenSeats = Array.from(hiddenSeatsElements).map(s => s.dataset.code);

        // Chuẩn bị dữ liệu gửi lên server
        const vehicle = {
            licensePlate: licensePlate,
            type: selectedType,
            status: status,
            hiddenSeats: hiddenSeats
        };

        console.log("📤 Dữ liệu gửi lên server:", vehicle);

        try {
            const url = editingId ? `${API_BASE}/${editingId}` : API_BASE;
            const method = editingId ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(vehicle)
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `HTTP ${res.status}`);
            }

            console.log("✅ Phản hồi từ server:", data);

            await loadVehicles();
            modal.style.display = 'none';
            form.reset();
            showSuccess(editingId ? "Sửa xe thành công!" : "Thêm xe thành công!");

        } catch (err) {
            console.error("Lỗi lưu xe:", err);
            showError("Lỗi lưu xe: " + err.message);
        }
    };

    // =============================================
    // XỬ LÝ NÚT EDIT/DELETE
    // =============================================
    tbody.addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;

        const id = btn.dataset.id;
        const v = vehicles.find(x => x.id === id);

        // NÚT EDIT
        if (btn.classList.contains('edit-btn')) {
            console.log("✏️ Sửa xe:", v);

            document.getElementById('licensePlate').value = v.licensePlate;
            document.getElementById('vehicleType').value = v.type;
            document.getElementById('status').value = v.status;

            // Render sơ đồ ghế với ghế ẩn hiện tại
            renderSeatMap(v.type, v.hiddenSeats || []);

            editingId = id;
            document.getElementById('modalTitle').textContent = 'Sửa thông tin xe';
            modal.style.display = 'flex';
        }

        // NÚT DELETE
        if (btn.classList.contains('delete-btn')) {
            showConfirm(`Xóa xe ${v.licensePlate} vĩnh viễn?`, async () => {
                try {
                    const res = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' });
                    if (!res.ok) throw new Error("Lỗi xóa");

                    await loadVehicles();
                    showSuccess("Xóa xe thành công!");
                } catch (err) {
                    console.error("Lỗi xóa xe:", err);
                    showError("Lỗi xóa xe: " + err.message);
                }
            });
        }
    });

    // =============================================
    // KHỞI TẠO
    // =============================================
    loadVehicles();
});