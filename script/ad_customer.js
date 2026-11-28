// ad_customer.js - Quản lý khách hàng - Sao Nghệ 2025 - DYNAMIC DATA FROM API

document.addEventListener('DOMContentLoaded', function () {
    const modal = document.getElementById('customerModal');
    const detailModal = document.getElementById('detailModal');
    const openBtn = document.getElementById('openAddModal');
    const closeBtns = document.querySelectorAll('.close');
    const form = document.getElementById('customerForm');
    const tbody = document.querySelector('#customerTable tbody');
    const searchInput = document.getElementById('searchCustomer');
    const filterDate = document.getElementById('filterDate');

    let editingId = null;
    let customers = [];

    const API_BASE = "/api/customers";

    // =============================================
    // LOAD DATA FROM API
    // =============================================

    async function loadCustomers() {
        try {
            const res = await fetch(API_BASE);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            customers = await res.json();
            renderTable();
        } catch (err) {
            console.error("Lỗi tải khách hàng:", err);
            showError("Không thể tải danh sách khách hàng từ server.");
        }
    }

    // =============================================
    // RENDER TABLE
    // =============================================

    function renderTable(data = customers) {
        tbody.innerHTML = '';
        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#888;padding:50px;">Không tìm thấy khách hàng nào</td></tr>';
            return;
        }

        data.forEach(c => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${c.id}</strong></td>
                <td>${c.fullName}</td>
                <td>${c.email || '-'}</td>
                <td>${c.phone}</td>

                <td>${c.createdAt ? c.createdAt.split('-').reverse().join('/') : ''}</td>
                <td><strong style="color:#FFCC00;">${c.totalBookings}</strong></td>
                <td>
                    <button class="action-btn view-btn" data-id="${c.id}" title="Xem"><i class="fas fa-eye"></i></button>
                    <button class="action-btn edit-btn" data-id="${c.id}" title="Sửa"><i class="fas fa-edit"></i></button>
                    <button class="action-btn delete-btn" data-id="${c.id}" title="Xóa"><i class="fas fa-trash"></i></button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // =============================================
    // FILTER FUNCTIONS
    // =============================================

    searchInput.addEventListener('input', applyFilters);
    filterDate.addEventListener('change', applyFilters);

    function applyFilters() {
        let filtered = customers;
        const query = searchInput.value.trim().toLowerCase();
        const date = filterDate.value;

        if (query) {
            filtered = filtered.filter(c =>
                c.fullName.toLowerCase().includes(query) ||
                (c.email && c.email.toLowerCase().includes(query)) ||
                c.phone.includes(query)
            );
        }
        if (date) filtered = filtered.filter(c => c.createdAt === date);
        renderTable(filtered);
    }

    document.getElementById('resetFilter').onclick = () => {
        searchInput.value = '';
        filterDate.value = '';
        renderTable();
    };

    // =============================================
    // MODAL CONTROLS
    // =============================================

    openBtn.onclick = () => {
        form.reset();
        document.getElementById('modalTitle').textContent = 'Thêm khách hàng mới';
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

        const customerData = {
            fullName: document.getElementById('fullName').value.trim(),
            phone: document.getElementById('phone').value.trim(),
            email: document.getElementById('email').value.trim(),
            gender: document.getElementById('gender').value,
            birth: document.getElementById('birth').value || null
        };

        try {
            const url = editingId ? `${API_BASE}/${editingId}` : API_BASE;
            const method = editingId ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(customerData)
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || `HTTP ${res.status}`);
            }

            await loadCustomers();
            modal.style.display = 'none';
            form.reset();
            showSuccess(editingId ? "Sửa khách hàng thành công!" : "Thêm khách hàng thành công!");
        } catch (err) {
            console.error("Lỗi lưu:", err);
            showError("Lỗi: " + err.message);
        }
    };

    // =============================================
    // TABLE ACTIONS - VIEW/EDIT/DELETE
    // =============================================

    tbody.addEventListener('click', async e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const id = btn.dataset.id;
        const c = customers.find(x => x.id === id);

        if (btn.classList.contains('view-btn')) {
            document.getElementById('detailId').textContent = c.id;
            document.getElementById('detailFullName').textContent = c.fullName;
            document.getElementById('detailPhone').textContent = c.phone;
            document.getElementById('detailEmail').textContent = c.email || '-';
            document.getElementById('detailGender').textContent = c.gender || '-';
            // Show birth in detail if needed, but avoiding too many element ID changes for now unless requested.
            // Let's assume detail modal doesn't strictly need it right now unless I add the element to HTML too.
            // But I will update edit-btn below.
            document.getElementById('detailCreated').textContent = c.createdAt ? c.createdAt.split('-').reverse().join('/') : '';
            document.getElementById('detailBookings').textContent = c.totalBookings;
            detailModal.style.display = 'flex';
        }

        if (btn.classList.contains('edit-btn')) {
            document.getElementById('fullName').value = c.fullName;
            document.getElementById('phone').value = c.phone;
            document.getElementById('email').value = c.email;
            document.getElementById('gender').value = c.gender || '';
            document.getElementById('birth').value = c.birth || '';
            editingId = id;
            document.getElementById('modalTitle').textContent = 'Sửa thông tin khách hàng';
            modal.style.display = 'flex';
        }

        if (btn.classList.contains('delete-btn')) {
            showConfirm(`Xóa khách hàng "${c.fullName}" (${c.phone})?`, async () => {
                try {
                    const res = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' });
                    if (!res.ok) throw new Error("Lỗi xóa");

                    await loadCustomers();
                    showSuccess("Xóa khách hàng thành công!");
                } catch (err) {
                    console.error("Lỗi xóa:", err);
                    showError("Lỗi: " + err.message);
                }
            });
        }
    });

    // =============================================
    // INITIAL LOAD
    // =============================================

    loadCustomers();
});