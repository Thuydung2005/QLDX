// login.js - Đăng nhập hoàn chỉnh + Toast thông báo đẹp

// Toggle hiển thị mật khẩu
function togglePassword() {
  const passwordField = document.getElementById('password');
  const eyeIcon = document.getElementById('eyeIcon');

  if (passwordField.type === 'password') {
    passwordField.type = 'text';
    eyeIcon.classList.replace('fa-eye', 'fa-eye-slash');
  } else {
    passwordField.type = 'password';
    eyeIcon.classList.replace('fa-eye-slash', 'fa-eye');
  }
}



// Tự động format số điện thoại thông minh (không ảnh hưởng username/email)
document.getElementById('username').addEventListener('input', function (e) {
  let value = e.target.value;

  if (/[a-zA-Z@._]/.test(value)) {
    return; // Là username hoặc email → để nguyên
  }

  let digits = value.replace(/\D/g, '');
  if (digits.length > 10) digits = digits.slice(0, 10);

  if (digits.length === 10 && !digits.startsWith('0')) {
    digits = '0' + digits.substring(1);
  }

  if (digits.startsWith('0') || digits === '') {
    e.target.value = digits;
  }
});

// Xử lý submit form đăng nhập
document.getElementById('loginForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  const loginInput = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const rememberMe = document.getElementById('remember').checked;
  const btn = document.querySelector('.btn-login');
  const originalHTML = btn.innerHTML;

  if (!loginInput || !password) {
    showError('Vui lòng nhập đầy đủ thông tin!');
    return;
  }

  if (password.length < 6) {
    showError('Mật khẩu phải có ít nhất 6 ký tự!');
    return;
  }

  // Loading button
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang đăng nhập...';
  btn.disabled = true;

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: loginInput, password: password })
    });

    const data = await response.json();

    if (data.success) {
      // Lưu thông tin cơ bản vào sessionStorage (luôn luôn lưu để header nhận diện)
      const sessionData = {
        username: data.user.username,
        full_name: data.user.full_name || data.user.username,
        email: data.user.email,
        phone: data.user.phone, // Store phone for auto-fill
        role: data.role,
        loggedIn: true
      };
      sessionStorage.setItem('userData', JSON.stringify(sessionData));

      // Lưu thông tin vào localStorage nếu nhớ đăng nhập
      if (rememberMe) {
        localStorage.setItem('userData', JSON.stringify(sessionData));
      } else {
        localStorage.removeItem('userData');
      }

      // Thông báo thành công ĐẸP
      const welcomeName = data.user.full_name || data.user.username;
      showSuccess(`Chào mừng ${welcomeName} trở lại! 🎉`);

      // Chuyển hướng sau 1.2 giây để người dùng kịp thấy toast
      setTimeout(() => {
        if (data.role === 'staff') {
          window.location.href = 'ad_vehicle.html';
        } 
        if (data.role === 'admin') {
          window.location.href = 'report.html';}
        else {
          window.location.href = 'home.html';
        }
      }, 1200);

    } else {
      showError(data.message || 'Đăng nhập thất bại!');
    }

  } catch (error) {
    console.error('Lỗi kết nối:', error);
    showError('Không thể kết nối đến server. Kiểm tra mạng!');
  } finally {
    btn.innerHTML = originalHTML;
    btn.disabled = false;
  }
});

// Kiểm tra đăng nhập tự động khi load trang
document.addEventListener('DOMContentLoaded', function () {
  const savedUser = localStorage.getItem('userData');
  if (savedUser) {
    const userData = JSON.parse(savedUser);
    if (userData.loggedIn && userData.role) {
      showSuccess(`Chào mừng trở lại, ${userData.full_name || userData.username}!`);
      setTimeout(() => {
        if (userData.role === 'admin' || userData.role === 'staff') {
          window.location.href = 'report.html';
        } else {
          window.location.href = 'home.html';
        }
      }, 1200);
    }
  }
});