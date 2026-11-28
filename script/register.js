// register.js - Phiên bản hỗ trợ Popup OTP
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('registerForm');
  const phoneInput = document.getElementById('phone');
  const usernameInput = document.getElementById('username');

  // 1. Định dạng input
  phoneInput.addEventListener('input', function (e) {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 10) v = v.slice(0, 10);
    if (v.startsWith('0')) v = v.slice(1);
    if (v) v = '0' + v;
    e.target.value = v;
  });

  usernameInput.addEventListener('input', function () {
    this.value = this.value.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase();
  });

  // 2. Selectors
  const btnSubmit = form.querySelector('button[type="submit"]');
  const otpModal = document.getElementById('otpModal');
  const displayEmail = document.getElementById('displayEmail');
  const otpInputs = document.querySelectorAll('.otp-inputs input');
  const btnVerify = document.getElementById('btnVerify');
  const btnResend = document.getElementById('btnResend');
  const closeOtp = document.getElementById('closeOtp');

  // 3. Logic OTP Inputs (nhảy ô)
  otpInputs.forEach((input, index) => {
    input.addEventListener('input', (e) => {
      // Chỉ cho phép số
      e.target.value = e.target.value.replace(/[^0-9]/g, '');
      if (e.target.value.length === 1 && index < otpInputs.length - 1) {
        otpInputs[index + 1].focus();
      }
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !e.target.value && index > 0) {
        otpInputs[index - 1].focus();
      }
    });
  });

  // 4. Gửi OTP Bước 1
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fullname = document.getElementById('fullname').value.trim();
    const username = usernameInput.value.trim();
    const phone = phoneInput.value;
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirmPassword').value;
    const gender = document.getElementById('gender').value;
    const birth = document.getElementById('birth').value;
    const agree = document.getElementById('agree').checked;

    if (!fullname || !username || !phone || !email || !password || !gender || !birth) {
      showWarning('Vui lòng điền đầy đủ tất cả thông tin!');
      return;
    }

    if (password !== confirm) {
      showWarning('Mật khẩu xác nhận không khớp!');
      return;
    }

    if (!/^0[3|5|7|8|9][0-9]{8}$/.test(phone)) {
      showWarning('Số điện thoại không hợp lệ!');
      return;
    }

    if (!agree) {
      showWarning('Bạn phải đồng ý với điều khoản chính sách!');
      return;
    }

    btnSubmit.disabled = true;
    btnSubmit.querySelector('span').textContent = 'Đang gửi mã OTP...';

    try {
      const res = await fetch('/api/register/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, phone })
      });
      const data = await res.json();

      if (data.success) {
        displayEmail.textContent = email;
        otpModal.classList.add('active');
        otpInputs.forEach(i => i.value = ''); // Reset inputs
        otpInputs[0].focus();
        startResendTimer();
      } else {
        showError('Lỗi: ' + data.message);
      }
    } catch (err) {
      console.error(err);
      showError('Không thể kết nối tới server!');
    } finally {
      btnSubmit.disabled = false;
      btnSubmit.querySelector('span').textContent = 'Tiếp tục & Gửi OTP';
    }
  });

  // 5. Xác nhận Bước 2
  btnVerify.addEventListener('click', async () => {
    const otpCode = Array.from(otpInputs).map(i => i.value).join('');
    if (otpCode.length !== 6) {
      showWarning('Vui lòng nhập đủ 6 số OTP!');
      return;
    }

    const payload = {
      fullname: document.getElementById('fullname').value.trim(),
      username: usernameInput.value.trim(),
      phone: phoneInput.value,
      email: document.getElementById('email').value.trim(),
      password: document.getElementById('password').value,
      gender: document.getElementById('gender').value,
      birth: document.getElementById('birth').value,
      otpCode: otpCode
    };

    btnVerify.disabled = true;
    btnVerify.textContent = 'Đang xác thực...';

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        showSuccess('Đăng ký tài khoản thành công! Chào mừng bạn đến với Sao Nghệ Limousine.');
        window.location.href = 'login.html';
      } else {
        showError('Lỗi: ' + data.message);
      }
    } catch (err) {
      console.error(err);
      showError('Lỗi hệ thống khi xác nhận OTP!');
    } finally {
      btnVerify.disabled = false;
      btnVerify.textContent = 'Xác nhận Đăng ký';
    }
  });

  // 6. Close Modal
  closeOtp.addEventListener('click', () => {
    otpModal.classList.remove('active');
  });

  // 7. Resend Timer
  let timer;
  function startResendTimer() {
    let seconds = 60;
    btnResend.disabled = true;
    clearInterval(timer);
    timer = setInterval(() => {
      seconds--;
      btnResend.textContent = `Gửi lại mã (${seconds}s)`;
      if (seconds <= 0) {
        clearInterval(timer);
        btnResend.disabled = false;
        btnResend.textContent = 'Gửi lại mã ngay';
      }
    }, 1000);
  }

  btnResend.addEventListener('click', () => {
    // Kích hoạt lại việc gửi OTP
    form.dispatchEvent(new Event('submit'));
  });
});
