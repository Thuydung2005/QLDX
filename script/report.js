// report.js - Báo cáo tương tác theo danh mục
let charts = {};

document.addEventListener('DOMContentLoaded', function () {
    // 1. Khởi tạo ngày mặc định
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const lastDay = now.toISOString().split('T')[0];

    document.getElementById('filterStartDate').value = firstDay;
    document.getElementById('filterEndDate').value = lastDay;

    document.getElementById('todayDate').textContent =
        now.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

    // 2. Fetch dữ liệu lần đầu
    fetchReportData();

    // 3. Sự kiện bấm nút Lọc
    document.getElementById('applyFilter').onclick = fetchReportData;
    document.getElementById('resetFilter').onclick = () => {
        document.getElementById('filterStartDate').value = firstDay;
        document.getElementById('filterEndDate').value = lastDay;
        document.getElementById('filterRoute').value = '';
        fetchReportData();
    };

    // 4. Sự kiện bấm vào scorecard để chuyển View
    document.querySelectorAll('.stat-card').forEach(card => {
        card.onclick = function () {
            const category = this.getAttribute('data-category');
            if (category) {
                switchView(category);
            }
        };
    });
});

function switchView(category) {
    // Cập nhật UI Scorecard
    document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active'));
    document.querySelector(`.stat-card[data-category="${category}"]`).classList.add('active');

    // Cập nhật Visibility của biểu đồ
    document.querySelectorAll('.charts-group').forEach(group => {
        group.classList.remove('active');
        if (group.getAttribute('data-category') === category) {
            group.classList.add('active');
        }
    });

    // Scroll nhẹ tới phần biểu đồ nếu đang ở mobile
    if (window.innerWidth < 768) {
        document.getElementById('chartSections').scrollIntoView({ behavior: 'smooth' });
    }
}

async function fetchReportData() {
    const start = document.getElementById('filterStartDate').value;
    const end = document.getElementById('filterEndDate').value;
    const route = document.getElementById('filterRoute').value;

    const url = `/api/report?startDate=${start}&endDate=${end}&routeName=${encodeURIComponent(route)}`;

    try {
        const res = await fetch(url);
        const data = await res.json();
        if (data.success) {
            updateDashboard(data);
        }
    } catch (err) {
        console.error("Fetch error:", err);
    }
}

function updateDashboard(data) {
    // 1. Cập nhật Số liệu
    updateSummaryStats(data.summary);

    // 2. Render Biểu đồ & Bảng theo từng danh mục
    renderTicketSection(data.charts, data.tables.todayTrips);
    renderRevenueSection(data.charts, data.tables.revenueByRoute);
    renderVehicleSection(data.charts, data.tables.vehicleTrips, data.charts.vehicleStatus);
    renderCustomerSection(data.charts, data.tables.topCustomers);
}

function updateSummaryStats(summary) {
    animateValue('totalTickets', 0, summary.totalTickets, 1000, '');
    animateValue('revenue', 0, summary.totalRevenue, 1000, ' ₫');
    animateValue('activeBuses', 0, summary.activeBuses, 1000, '');
    animateValue('newCustomers', 0, summary.newCustomers, 1000, '');
}

// --- CATEGORY RENDERING ---

function renderTicketSection(chartsData, tableData) {
    // Chart: Trend
    const ctxTrend = document.getElementById('ticketTrendChart').getContext('2d');
    if (charts.ticketTrend) charts.ticketTrend.destroy();
    charts.ticketTrend = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: chartsData.dailyRevenue.map(d => formatDate(d.date)),
            datasets: [{
                label: 'Số lượng vé',
                data: chartsData.dailyRevenue.map(d => d.tickets),
                borderColor: '#FFCC00',
                backgroundColor: 'rgba(255, 204, 0, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: { responsive: true, plugins: { legend: { display: false } } }
    });

    // Chart: Route
    const ctxRoute = document.getElementById('routeChart').getContext('2d');
    if (charts.route) charts.route.destroy();
    charts.route = new Chart(ctxRoute, {
        type: 'doughnut',
        data: {
            labels: chartsData.routePerformance.map(r => r.route_name),
            datasets: [{
                data: chartsData.routePerformance.map(r => r.bookingCount),
                backgroundColor: ['#FFCC00', '#FF9900', '#FF6600', '#FFBB33', '#FFCC66'],
                borderWidth: 0
            }]
        },
        options: { cutout: '65%' }
    });

    // Table: Today Trips
    const tbody = document.querySelector('#ticketTable tbody');
    tbody.innerHTML = '';
    if (!tableData || tableData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center">Không có dữ liệu hôm nay</td></tr>';
    } else {
        tableData.forEach(t => {
            const rate = t.capacity > 0 ? ((t.soldSeats / t.capacity) * 100).toFixed(1) + '%' : '0%';
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${t.route_name.replace('-', ' → ')}</td>
                <td style="text-align:center">${t.tripCount}</td>
                <td>${t.soldSeats} / ${t.capacity}</td>
                <td>
                    <div style="width:100%; background:#eee; height:8px; border-radius:4px; margin-bottom:4px">
                        <div style="width:${rate}; background:#FFCC00; height:100%; border-radius:4px"></div>
                    </div>
                    ${rate}
                </td>
                <td>${t.revenue.toLocaleString('vi-VN')} ₫</td>
            `;
            tbody.appendChild(tr);
        });
    }
}

function renderRevenueSection(chartsData, tableData) {
    // Chart: Revenue Line
    const ctxRev = document.getElementById('revenueChart').getContext('2d');
    if (charts.revenue) charts.revenue.destroy();
    charts.revenue = new Chart(ctxRev, {
        type: 'line',
        data: {
            labels: chartsData.dailyRevenue.map(d => formatDate(d.date)),
            datasets: [{
                label: 'Doanh thu (VNĐ)',
                data: chartsData.dailyRevenue.map(d => d.revenue),
                borderColor: '#2ecc71',
                backgroundColor: 'rgba(46, 204, 113, 0.1)',
                fill: true
            }]
        }
    });

    // Chart: Polar Area for Payment
    const ctxPay = document.getElementById('paymentPolarChart').getContext('2d');
    if (charts.payment) charts.payment.destroy();
    charts.payment = new Chart(ctxPay, {
        type: 'polarArea',
        data: {
            labels: chartsData.paymentDistribution.map(p => p.payment_method || 'Khác'),
            datasets: [{
                data: chartsData.paymentDistribution.map(p => p.count),
                backgroundColor: [
                    'rgba(52, 152, 219, 0.7)',
                    'rgba(231, 76, 60, 0.7)',
                    'rgba(241, 196, 15, 0.7)',
                    'rgba(46, 204, 113, 0.7)',
                    'rgba(155, 89, 182, 0.7)'
                ]
            }]
        }
    });

    // Table: Revenue breakdown
    const tbody = document.querySelector('#revenueTable tbody');
    tbody.innerHTML = '';
    const totalRev = tableData.reduce((sum, r) => sum + r.revenue, 0);
    tableData.forEach(r => {
        const percent = totalRev > 0 ? ((r.revenue / totalRev) * 100).toFixed(1) + '%' : '0%';
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${r.route_name}</td>
            <td style="text-align:center">${r.bookingCount}</td>
            <td>${r.revenue.toLocaleString('vi-VN')} ₫</td>
            <td style="font-weight:bold; color:#27ae60">${percent}</td>
        `;
        tbody.appendChild(tr);
    });
}

function renderVehicleSection(chartsData, tableData, statusData) {
    // Chart: Trips per Vehicle (Horizontal Bar)
    const ctxVehBar = document.getElementById('vehicleTripBarChart').getContext('2d');
    if (charts.vehicleBar) charts.vehicleBar.destroy();
    charts.vehicleBar = new Chart(ctxVehBar, {
        type: 'bar',
        data: {
            labels: chartsData.vehicleTrips.map(v => v.license_plate),
            datasets: [{
                label: 'Số chuyến hoàn thành',
                data: chartsData.vehicleTrips.map(v => v.tripCount),
                backgroundColor: '#3498db'
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false } },
            scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
    });

    // Chart: Vehicle Status (Doughnut)
    const ctxVehStatus = document.getElementById('vehicleStatusChart').getContext('2d');
    if (charts.vehicleStatus) charts.vehicleStatus.destroy();
    charts.vehicleStatus = new Chart(ctxVehStatus, {
        type: 'doughnut',
        data: {
            labels: statusData.map(v => v.status),
            datasets: [{
                data: statusData.map(v => v.count),
                backgroundColor: ['#2ecc71', '#e67e22', '#e74c3c']
            }]
        }
    });

    // Table: Vehicle List
    const tbody = document.querySelector('#vehicleTable tbody');
    tbody.innerHTML = '';
    tableData.forEach(v => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${v.license_plate}</td>
            <td>${v.vehicle_type}</td>
            <td style="text-align:center">${v.tripCount}</td>
            <td><span class="status-badge active">Đang ổn định</span></td>
        `;
        tbody.appendChild(tr);
    });
}

function renderCustomerSection(chartsData, tableData) {
    // Chart: Growth
    const ctxGrow = document.getElementById('customerGrowthChart').getContext('2d');
    if (charts.growth) charts.growth.destroy();
    charts.growth = new Chart(ctxGrow, {
        type: 'line',
        data: {
            labels: chartsData.customerGrowth.map(c => formatDate(c.date)),
            datasets: [{
                label: 'Khách mới',
                data: chartsData.customerGrowth.map(c => c.count),
                borderColor: '#e84393',
                backgroundColor: 'rgba(232, 67, 147, 0.1)',
                fill: true
            }]
        }
    });

    // Chart: Gender
    const ctxGen = document.getElementById('customerGenderChart').getContext('2d');
    if (charts.gender) charts.gender.destroy();
    charts.gender = new Chart(ctxGen, {
        type: 'pie',
        data: {
            labels: chartsData.customerDemographics.map(c => c.gender),
            datasets: [{
                data: chartsData.customerDemographics.map(c => c.count),
                backgroundColor: ['#ff7675', '#74b9ff', '#55efc4']
            }]
        }
    });

    // Table: Top Customers
    const tbody = document.querySelector('#customerTable tbody');
    tbody.innerHTML = '';
    tableData.forEach(c => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${c.full_name}</td>
            <td>${c.phone}</td>
            <td style="text-align:center">${c.bookingCount}</td>
            <td>${c.totalSpent.toLocaleString('vi-VN')} ₫</td>
        `;
        tbody.appendChild(tr);
    });
}

// --- UTILS ---

function formatDate(dateStr) {
    const date = new Date(dateStr);
    return `${date.getDate()}/${date.getMonth() + 1}`;
}

function animateValue(id, start, end, duration, suffix = '') {
    const obj = document.getElementById(id);
    if (!obj) return;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const value = Math.floor(progress * (end - start) + start);
        obj.textContent = value.toLocaleString('vi-VN') + suffix;
        if (progress < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
}
