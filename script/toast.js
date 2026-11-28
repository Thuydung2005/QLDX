/* toast.js - Unified Notification System */

const Toast = {
    container: null,

    init() {
        if (!this.container) {
            this.container = document.createElement('div');
            this.container.className = 'toast-container';
            document.body.appendChild(this.container);
        }
    },

    show(message, type = 'info', title = '', duration = 4000) {
        this.init();

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;

        const icons = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle'
        };

        const titles = {
            success: 'Thành công!',
            error: 'Lỗi!',
            warning: 'Cảnh báo!',
            info: 'Thông báo'
        };

        const displayTitle = title || titles[type];
        const icon = icons[type];

        toast.innerHTML = `
            <i class="${icon}"></i>
            <div class="toast-content">
                <div class="toast-title">${displayTitle}</div>
                <div class="toast-message">${message}</div>
            </div>
            <div class="toast-close"><i class="fas fa-times"></i></div>
        `;

        this.container.appendChild(toast);

        const closeBtn = toast.querySelector('.toast-close');
        closeBtn.onclick = () => this.hide(toast);

        if (duration > 0) {
            setTimeout(() => this.hide(toast), duration);
        }
    },

    hide(toast) {
        toast.classList.add('hiding');
        toast.addEventListener('animationend', () => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        });
    },

    confirm(message, onConfirm, onCancel, options = {}) {
        const overlay = document.createElement('div');
        overlay.className = 'confirm-overlay';

        const box = document.createElement('div');
        box.className = 'confirm-box';

        const title = options.title || 'Xác nhận';
        const icon = options.icon || 'fas fa-question-circle';
        const yesText = options.yesText || 'Đồng ý';
        const noText = options.noText || 'Hủy bỏ';

        box.innerHTML = `
            <div class="confirm-icon"><i class="${icon}"></i></div>
            <h3>${title}</h3>
            <p>${message}</p>
            <div class="confirm-actions">
                <button class="confirm-btn confirm-btn-no">${noText}</button>
                <button class="confirm-btn confirm-btn-yes">${yesText}</button>
            </div>
        `;

        overlay.appendChild(box);
        document.body.appendChild(overlay);

        const btnYes = box.querySelector('.confirm-btn-yes');
        const btnNo = box.querySelector('.confirm-btn-no');

        btnYes.onclick = () => {
            document.body.removeChild(overlay);
            if (onConfirm) onConfirm();
        };

        btnNo.onclick = () => {
            document.body.removeChild(overlay);
            if (onCancel) onCancel();
        };

        // Close on clicking overlay (optional)
        overlay.onclick = (e) => {
            if (e.target === overlay) {
                document.body.removeChild(overlay);
                if (onCancel) onCancel();
            }
        };
    }
};

// Global helpers
window.showToast = (msg, type = 'info', title = '', duration = 4000) => Toast.show(msg, type, title, duration);
window.showSuccess = (msg, title = '') => Toast.show(msg, 'success', title);
window.showError = (msg, title = '') => Toast.show(msg, 'error', title);
window.showWarning = (msg, title = '') => Toast.show(msg, 'warning', title);
window.showConfirm = (msg, onConfirm, onCancel, opts = {}) => Toast.confirm(msg, onConfirm, onCancel, opts);
