// ad_account.js - Quản lý tài khoản - Sao Nghệ 2025 - DYNAMIC DATA FROM API

document.addEventListener('DOMContentLoaded', function () {
    const modal = document.getElementById('accountModal');
    const detailModal = document.getElementById('detailModal');
    const openBtn = document.getElementById('openAddModal');
    const closeBtns = document.querySelectorAll('.close');
    const form = document.getElementById('accountForm');
    const tbody = document.querySelector('#accountTable tbody');
    const searchInput = document.getElementById('searchAccount');

    let editingId = null;
    let editingUsername = null;
    let accounts = [];

    const API_BASE = "/api/accounts";

    // =============================================
    // LOAD DATA FROM API
    // =============================================

    async function loadAccounts() {
        try {
            const res = await fetch(API_BASE);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            accounts = await res.json();
            renderTable();
        } catch (err) {
            console.error("Lỗi tải accounts:", err);
            showError("Không thể tải danh sách tài khoản từ server.");
        }
    }

    // =============================================
    // RENDER TABLE
    // =============================================

    function renderTable(data = accounts) {
        tbody.innerHTML = '';
        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#888;padding:50px;">Không tìm thấy tài khoản nào</td></tr>';
            return;
        }

        data.forEach(acc => {
            const statusClass = acc.status === 'Hoạt động' ? 'active' : 'locked';
            const lockIcon = acc.status === 'Hoạt động' ? 'fa-lock-open' : 'fa-lock';

            // Determine Role Badge Class
            let roleClass = 'customer';
            if (acc.role === 'Quản lý') roleClass = 'admin';
            if (acc.role === 'Nhân viên') roleClass = 'staff';

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>#${acc.id}</strong></td>
                <td><strong>${acc.username}</strong></td>
                <td>${acc.fullName}</td>
                <td>${acc.email}</td>
                <td>${acc.phone}</td>
                <td><span class="role-badge ${roleClass}">${acc.role}</span></td>
                <td><span class="status ${statusClass}">${acc.status}</span></td>
                <td>${acc.createdAt}</td>
                <td>
                    <button class="action-btn view-btn" data-username="${acc.username}" title="Xem"><i class="fas fa-eye"></i></button>
                    <button class="action-btn edit-btn" data-username="${acc.username}" title="Sửa"><i class="fas fa-edit"></i></button>
                    <button class="action-btn toggle-lock-btn ${acc.status === 'Bị khóa' ? 'locked' : ''}" data-username="${acc.username}" title="${acc.status === 'Hoạt động' ? 'Khóa' : 'Mở khóa'}">
                        <i class="fas ${lockIcon}"></i>
                    </button>
                    <button class="action-btn delete-btn" data-username="${acc.username}" title="Xóa"><i class="fas fa-trash"></i></button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // =============================================
    // MODAL CONTROLS
    // =============================================

    // =============================================
    // ROLE CHANGE LISTENER
    // =============================================
    const roleSelect = document.getElementById('role');
    const customerInfoFields = document.getElementById('customerInfoFields');

    roleSelect.addEventListener('change', function () {
        if (this.value === 'Khách hàng') {
            customerInfoFields.style.display = 'flex';
        } else {
            customerInfoFields.style.display = 'none';
        }
    });

    function resetForm() {
        form.reset();
        editingId = null;
        editingUsername = null;
        customerInfoFields.style.display = 'none'; // Reset visibility
        document.getElementById('modalTitle').textContent = 'Thêm tài khoản mới';
        document.getElementById('passLabel').textContent = '(bắt buộc)';
        document.getElementById('rePassLabel').textContent = '(bắt buộc)';
        document.getElementById('password').required = true;
        document.getElementById('confirmPassword').required = true;
    }

    openBtn.onclick = () => {
        resetForm();
        document.getElementById('username').disabled = false; // Cho phép nhập username mới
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

        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        if (!editingUsername && !password) {
            showWarning('Vui lòng nhập mật khẩu!');
            return;
        }
        if (!editingUsername && password !== confirmPassword) {
            showWarning('Mật khẩu nhập lại không khớp!');
            return;
        }

        const accountData = {
            username: username,
            fullName: document.getElementById('fullName').value.trim(),
            email: document.getElementById('email').value.trim().toLowerCase(),
            phone: document.getElementById('phone').value.trim(),
            role: document.getElementById('role').value,
            status: document.getElementById('status').value,
            password: password || undefined,
            // Extra fields for Customer
            birth: document.getElementById('birth').value || null,
            gender: document.getElementById('gender').value || null
        };

        try {
            const url = editingUsername ? `${API_BASE}/${editingUsername}` : API_BASE;
            const method = editingUsername ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(accountData)
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `HTTP ${res.status}`);
            }

            await loadAccounts();
            modal.style.display = 'none';
            const isEdit = !!editingUsername; // Capture state before reset
            resetForm();
            showSuccess(isEdit ? "Sửa tài khoản thành công!" : "Thêm tài khoản thành công!");
        } catch (err) {
            console.error("Lỗi lưu tài khoản:", err);
            showError("Lỗi: " + err.message);
        }
    };

    // =============================================
    // TABLE ACTIONS - VIEW/EDIT/LOCK/DELETE
    // =============================================

    tbody.addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const username = btn.dataset.username;
        const acc = accounts.find(a => a.username === username);

        // Xem chi tiết
        if (btn.classList.contains('view-btn')) {
            document.getElementById('detailId').textContent = acc.id;
            document.getElementById('detailUsername').textContent = acc.username;
            document.getElementById('detailFullName').textContent = acc.fullName;
            document.getElementById('detailEmail').textContent = acc.email;
            document.getElementById('detailPhone').textContent = acc.phone;
            document.getElementById('detailRole').textContent = acc.role;
            document.getElementById('detailCreated').textContent = acc.createdAt;

            // Hiển thị mật khẩu (mặc định ẩn)
            const passField = document.getElementById('detailPassword');
            const toggleBtn = document.getElementById('togglePassword');
            passField.textContent = '••••••••';
            toggleBtn.innerHTML = '<i class="fas fa-eye"></i>';
            toggleBtn.onclick = function () {
                if (passField.textContent === '••••••••') {
                    passField.textContent = acc.password;
                    toggleBtn.innerHTML = '<i class="fas fa-eye-slash"></i>';
                } else {
                    passField.textContent = '••••••••';
                    toggleBtn.innerHTML = '<i class="fas fa-eye"></i>';
                }
            };

            // Trạng thái
            const statusEl = document.getElementById('detailStatus');
            statusEl.textContent = acc.status;
            statusEl.className = 'status-badge ' + (acc.status === 'Hoạt động' ? 'active' : 'locked');

            detailModal.style.display = 'flex';
        }

        // Sửa
        // Sửa
        if (btn.classList.contains('edit-btn')) {
            document.getElementById('username').value = acc.username;
            document.getElementById('username').disabled = false; // Cho phép sửa username (backend check trùng)
            document.getElementById('fullName').value = acc.fullName;
            document.getElementById('email').value = acc.email;
            document.getElementById('phone').value = acc.phone;
            document.getElementById('role').value = acc.role;
            document.getElementById('status').value = acc.status;
            document.getElementById('birth').value = acc.birth || '';
            document.getElementById('gender').value = acc.gender || '';

            // Show/Hide customer fields based on role
            if (acc.role === 'Khách hàng') {
                customerInfoFields.style.display = 'flex';
            } else {
                customerInfoFields.style.display = 'none';
            }

            document.getElementById('password').value = '';
            document.getElementById('confirmPassword').value = '';
            document.getElementById('passLabel').textContent = '(để trống nếu không đổi)';
            document.getElementById('rePassLabel').textContent = '(để trống nếu không đổi)';
            document.getElementById('password').required = false;
            document.getElementById('confirmPassword').required = false;

            editingId = acc.id;
            editingUsername = acc.username;
            document.getElementById('modalTitle').textContent = 'Sửa tài khoản';
            modal.style.display = 'flex';
        }

        // Khóa/Mở khóa
        if (btn.classList.contains('toggle-lock-btn')) {
            try {
                const res = await fetch(`${API_BASE}/${username}/toggle-lock`, {
                    method: 'PATCH'
                });

                if (!res.ok) {
                    showError("Lỗi thay đổi trạng thái");
                    return;
                }

                await loadAccounts();
            } catch (err) {
                console.error("Lỗi toggle lock:", err);
                showError("Lỗi thay đổi trạng thái");
            }
        }

        // Xóa
        if (btn.classList.contains('delete-btn')) {
            showConfirm(`Xóa tài khoản "${acc.username}" (${acc.fullName})?`, async () => {
                try {
                    const res = await fetch(`${API_BASE}/${acc.username}`, { method: 'DELETE' });
                    const data = await res.json();

                    if (!res.ok) {
                        throw new Error(data.message || "Lỗi xóa");
                    }

                    await loadAccounts();
                    showSuccess("Xóa tài khoản thành công!");
                } catch (err) {
                    console.error("Lỗi xóa tài khoản:", err);
                    showError("Lỗi: " + err.message);
                }
            });
        }
    });

    // =============================================
    // FILTER FUNCTIONS
    // =============================================

    searchInput.addEventListener('input', applyFilters);

    function applyFilters() {
        let filtered = accounts;
        const query = searchInput.value.trim().toLowerCase();
        const role = document.getElementById('filterRole').value;
        const status = document.getElementById('filterStatus').value;

        if (query) {
            filtered = filtered.filter(a =>
                a.username.toLowerCase().includes(query) ||
                a.fullName.toLowerCase().includes(query) ||
                a.email.toLowerCase().includes(query) ||
                a.phone.includes(query)
            );
        }
        if (role) filtered = filtered.filter(a => a.role === role);
        if (status) filtered = filtered.filter(a => a.status === status);

        renderTable(filtered);
    }

    document.getElementById('applyFilter').onclick = applyFilters;
    document.getElementById('resetFilter').onclick = () => {
        searchInput.value = '';
        document.getElementById('filterRole').value = '';
        document.getElementById('filterStatus').value = '';
        renderTable();
    };

    // =============================================
    // INITIAL LOAD
    // =============================================

    loadAccounts();
});