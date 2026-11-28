// home.js - Hoàn chỉnh 2025 với logic Profile
document.addEventListener('DOMContentLoaded', () => {
  // Ngày tối thiểu là hôm nay
  const today = new Date().toISOString().split('T')[0];
  const departDateInput = document.getElementById('departDate');
  if (departDateInput) {
    departDateInput.min = today;
    departDateInput.value = today;
  }

  // Form tìm kiếm
  const quickSearchForm = document.getElementById('quickSearchForm');
  if (quickSearchForm) {
    quickSearchForm.onsubmit = function (e) {
      e.preventDefault();
      const route = document.getElementById('routeSelect').value;
      const date = document.getElementById('departDate').value;
      if (!route || !date) {
        showWarning('Vui lòng chọn tuyến đường và ngày đi!');
        return;
      }
      sessionStorage.setItem('searchRoute', route);
      sessionStorage.setItem('searchDate', date);
      window.location.href = 'cu_booking.html';
    };
  }

  // === BANNER SLIDER ===
  const slides = document.querySelectorAll('.slide');
  const dots = document.querySelectorAll('.dot');
  const prevBtn = document.querySelector('.prev-btn');
  const nextBtn = document.querySelector('.next-btn');
  let currentSlide = 0;
  let autoSlide;

  function showSlide(n) {
    if (slides.length > 0) {
      slides.forEach((s, i) => s.classList.toggle('active', i === n));
      dots.forEach((d, i) => d.classList.toggle('active', i === n));
      currentSlide = n;
    }
  }

  function nextSlide() {
    if (slides.length > 0) {
      currentSlide = (currentSlide + 1) % slides.length;
      showSlide(currentSlide);
    }
  }

  if (prevBtn) {
    prevBtn.onclick = () => {
      currentSlide = (currentSlide - 1 + slides.length) % slides.length;
      showSlide(currentSlide);
      resetTimer();
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => { nextSlide(); resetTimer(); };
  }
  dots.forEach((dot, i) => dot.onclick = () => { showSlide(i); resetTimer(); });

  function startTimer() {
    autoSlide = setInterval(nextSlide, 6000);
  }
  function resetTimer() {
    clearInterval(autoSlide);
    startTimer();
  }

  // Tạm dừng khi hover
  const bannerSlider = document.querySelector('.banner-slider');
  if (bannerSlider) {
    bannerSlider.addEventListener('mouseenter', () => clearInterval(autoSlide));
    bannerSlider.addEventListener('mouseleave', startTimer);
  }

  showSlide(0);
  startTimer();

  // === XỬ LÝ ĐĂNG NHẬP VS HEADER ===
  const authButtons = document.getElementById('authButtons');
  const userProfile = document.getElementById('userProfile');
  const userNameElem = document.getElementById('userName');
  const btnLogout = document.getElementById('btnLogout');

  function updateHeader() {
    // Ưu tiên sessionStorage (phiên hiện tại), sau đó đến localStorage (ghi nhớ đăng nhập)
    const userDataStr = sessionStorage.getItem('userData') || localStorage.getItem('userData');
    if (userDataStr) {
      try {
        const userData = JSON.parse(userDataStr);
        if (userData.loggedIn) {
          if (authButtons) authButtons.style.display = 'none';
          if (userProfile) userProfile.style.display = 'flex';
          if (userNameElem) userNameElem.textContent = userData.full_name || userData.username;
          return;
        }
      } catch (e) {
        console.error("Error parsing user data:", e);
      }
    }
    // Chưa đăng nhập
    if (authButtons) authButtons.style.display = 'block';
    if (userProfile) userProfile.style.display = 'none';
  }

  if (btnLogout) {
    btnLogout.onclick = function (e) {
      e.preventDefault();
      showConfirm('Bạn có chắc chắn muốn đăng xuất không?', () => {
        sessionStorage.removeItem('userData');
        localStorage.removeItem('userData');
        window.location.reload();
      });
    };
  }

  updateHeader();
});