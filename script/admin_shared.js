document.addEventListener('DOMContentLoaded', function () {
    // 1. Check Login
    const savedUser = sessionStorage.getItem('userData') || localStorage.getItem('userData');
    if (!savedUser) {
        window.location.href = 'login.html';
        return;
    }

    const userData = JSON.parse(savedUser);
    const role = userData.role;

    // 2. Update User Name in Header
    const userInfoSpan = document.querySelector('.user-info span strong');
    if (userInfoSpan) {
        userInfoSpan.textContent = userData.full_name || userData.username;
    }

    // 3. RESTRICT ACCESS for 'staff'
    if (role === 'staff') {
        const path = window.location.pathname;
        const pageName = path.split('/').pop();

        // A. Prevent access to restricted pages
        if (pageName === 'report.html' || pageName === 'ad_account.html') {
            alert('Bạn không có quyền truy cập trang này!');
            window.location.href = 'ad_booking.html'; // Redirect to allowed page
            return;
        }

        // B. Hide restricted menu items
        const reportMenu = document.querySelector('a[href="report.html"]');
        const accountMenu = document.querySelector('a[href="ad_account.html"]');

        if (reportMenu) reportMenu.style.display = 'none';
        if (accountMenu) accountMenu.style.display = 'none';

        // Also ensure Logout works correctly by clearing storage
    }

    // 4. Handle Logout (Global)
    const logoutBtn = document.querySelector('.logout');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function (e) {
            e.preventDefault();
            sessionStorage.removeItem('userData');
            localStorage.removeItem('userData');
            window.location.href = 'login.html';
        });
    }
});
