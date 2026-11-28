/**
 * chatbox.js - Sao Nghệ Customer Support Logic
 */
const ChatBot = {
    isOpen: false,
    currentStep: 'home',
    selectedRoute: null,

    // Knowledge Base
    responses: {
        'service': '🚐 <strong>Dịch vụ trên xe Sao Nghệ:</strong>\n- Wifi 5G tốc độ cao miễn phí\n- Toilet sạch sẽ ngay trên xe\n- Cổng sạc USB + ổ cắm 220V tại mỗi ghế\n- Miễn phí nước suối + khăn lạnh suốt hành trình\n- Hệ thống giường massage (đối với dòng Royal)',
        'policy': '📋 <strong>Chính sách Vé:</strong>\n- <strong>Đổi vé:</strong> Mỗi vé chỉ có thể đổi 1 lần duy nhất.\n- <strong>Hủy vé:</strong>\n  + Trước 6h giờ xuất phát: Hoàn <strong>100%</strong> tiền vé.\n  + Sau 6h hoặc sát giờ xuất phát: Phí hủy <strong>100%</strong> (không hoàn tiền).',
        'methods': '🎫 <strong>Cách mua vé Sao Nghệ:</strong>\n1. Gọi tổng đài: <strong>0988.456.789</strong>\n2. Mua trực tiếp tại quầy vé ở bến xe.\n3. Đặt trực tuyến qua website hoặc App Sao Nghệ.',
        'stations': '📍 <strong>Địa điểm bến xe xuất phát:</strong>\n- <strong>Vinh:</strong> Bến xe Bắc Vinh\n- <strong>Hà Nội:</strong> Bến xe Nước Ngầm\n- <strong>Đà Nẵng:</strong> Bến xe Trung tâm Đà Nẵng\n- <strong>Huế:</strong> Bến xe Bắc Huế',
    },

    init() {
        this.render();
        this.addEventListeners();
        this.addBotMessage("Chào mừng bạn đến với Sao Nghệ! Tôi có thể giúp gì cho bạn?");
    },

    render() {
        const html = `
            <div class="chatbox-container" id="chatboxContainer">
                <div class="chatbox-window">
                    <div class="chatbox-header">
                        <div class="header-avatar"><i class="fas fa-bus"></i></div>
                        <div class="header-info">
                            <h3>Sao Nghệ Support</h3>
                            <p>Tư vấn & Đặt vé tự động</p>
                        </div>
                    </div>
                    <div class="chatbox-messages" id="chatMessages"></div>
                    <div id="selectionArea"></div>
                    <div class="chatbox-quick-replies" id="quickReplies">
                        <button class="quick-reply-btn" data-type="trip">Gợi ý chuyến xe</button>
                        <button class="quick-reply-btn" data-type="service">Dịch vụ trên xe</button>
                        <button class="quick-reply-btn" data-type="policy">Chính sách hủy/đổi</button>
                        <button class="quick-reply-btn" data-type="methods">Cách mua vé</button>
                        <button class="quick-reply-btn" data-type="stations">Địa điểm bến xe</button>
                    </div>
                    <form class="chatbox-input-area" id="chatInputArea">
                        <input type="text" id="userMsgInput" placeholder="Nhập tin nhắn..." autocomplete="off">
                        <button type="submit" class="chat-send-btn"><i class="fas fa-paper-plane"></i></button>
                    </form>
                </div>
                <div class="chatbox-trigger" id="chatTrigger">
                    <i class="fas fa-comments"></i>
                    <i class="fas fa-times"></i>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
    },

    addEventListeners() {
        const trigger = document.getElementById('chatTrigger');
        const container = document.getElementById('chatboxContainer');
        const quickReplies = document.getElementById('quickReplies');
        const chatForm = document.getElementById('chatInputArea');
        const msgInput = document.getElementById('userMsgInput');

        trigger.onclick = () => {
            this.isOpen = !this.isOpen;
            container.classList.toggle('open', this.isOpen);
            if (this.isOpen) {
                const msgs = document.getElementById('chatMessages');
                msgs.scrollTop = msgs.scrollHeight;
                msgInput.focus();
            }
        };

        quickReplies.onclick = (e) => {
            const btn = e.target.closest('.quick-reply-btn');
            if (!btn) return;
            const type = btn.dataset.type;

            this.addUserMessage(btn.textContent);

            if (type === 'trip') {
                this.startTripFlow();
            } else {
                this.showServiceInfo(type);
            }
        };

        chatForm.onsubmit = (e) => {
            e.preventDefault();
            const text = msgInput.value.trim();
            if (!text) return;

            this.addUserMessage(text);
            msgInput.value = '';
            this.handleUserInput(text);
        };
    },

    handleUserInput(text) {
        const val = text.toLowerCase();

        // 1. Check Trip Keywords
        const tripKeywords = ["đặt vé", "tìm chuyến", "đi hà nội", "đi vinh", "đi huế", "đi đà nẵng", "lịch trình", "chuyến xe", "giá vé"];
        if (tripKeywords.some(k => val.includes(k))) {
            this.startTripFlow();
            return;
        }

        // 2. Check Service Keywords
        const serviceKeywords = ["tiện ích", "dịch vụ", "wifi", "nước suối", "massage", "toilet", "sạc"];
        if (serviceKeywords.some(k => val.includes(k))) {
            this.showServiceInfo('service');
            return;
        }

        // 3. Check Policy Keywords
        const policyKeywords = ["hủy vé", "đổi vé", "chính sách", "hoàn tiền", "quy định"];
        if (policyKeywords.some(k => val.includes(k))) {
            this.showServiceInfo('policy');
            return;
        }

        // 4. Check Booking Method Keywords
        const methodKeywords = ["mua vé", "tổng đài", "số điện thoại", "đặt app", "quầy vé"];
        if (methodKeywords.some(k => val.includes(k))) {
            this.showServiceInfo('methods');
            return;
        }

        // 5. Check Station Keywords
        const stationKeywords = ["bến xe", "địa chỉ", "vinh ở đâu", "hà nội ở đâu", "nước ngầm", "bắc vinh", "địa điểm"];
        if (stationKeywords.some(k => val.includes(k))) {
            this.showServiceInfo('stations');
            return;
        }

        // 6. Greetings
        const greetingKeywords = ["hi", "hello", "chào", "xin chào"];
        if (greetingKeywords.some(k => val.includes(k))) {
            this.addBotMessage("Xin chào! Tôi là trợ lý ảo của <strong>Sao Nghệ</strong>. Tôi có thể giúp gì cho bạn hôm nay?", true);
            return;
        }

        // 7. Fallback
        this.addBotMessage("Xin lỗi, tôi chưa hiểu ý của bạn. Bạn vui lòng chọn các lựa chọn có sẵn hoặc nhập từ khóa như <strong>'đặt vé'</strong>, <strong>'hủy vé'</strong>, <strong>'dịch vụ'</strong> để tôi hỗ trợ nhé!", true);
    },

    addUserMessage(text) {
        const msgs = document.getElementById('chatMessages');
        const html = `
            <div class="message user">
                ${text}
                <span class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
        `;
        msgs.insertAdjacentHTML('beforeend', html);
        msgs.scrollTop = msgs.scrollHeight;
    },

    addBotMessage(text, isHtml = false) {
        const msgs = document.getElementById('chatMessages');

        // Add typing indicator
        const typingHtml = `<div class="typing" id="typingIndicator"><span></span><span></span><span></span></div>`;
        msgs.insertAdjacentHTML('beforeend', typingHtml);
        msgs.scrollTop = msgs.scrollHeight;

        setTimeout(() => {
            const indicator = document.getElementById('typingIndicator');
            if (indicator) indicator.remove();

            const formattedText = text.replace(/\n/g, '<br>');
            const html = `
                <div class="message bot">
                    ${formattedText}
                    <span class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
            `;
            msgs.insertAdjacentHTML('beforeend', html);
            msgs.scrollTop = msgs.scrollHeight;
        }, 600);
    },

    showServiceInfo(type) {
        const text = this.responses[type] || "Rất tiếc, tôi chưa có thông tin về nội dung này.";
        this.addBotMessage(text, true);
    },

    // TRIP RECOMMENDATION FLOW
    startTripFlow() {
        this.addBotMessage("Vui lòng chọn tuyến đường bạn muốn đi:");

        const routes = [
            "Vinh-Hà Nội", "Vinh-Đà Nẵng", "Vinh-Huế",
            "Hà Nội-Vinh", "Huế-Vinh", "Đà Nẵng-Vinh"
        ];

        const selectionArea = document.getElementById('selectionArea');
        selectionArea.innerHTML = `
            <div class="selection-list" style="padding: 0 20px 15px;">
                ${routes.map(r => `<div class="selection-item" data-route="${r}">${r.replace('-', ' → ')}</div>`).join('')}
            </div>
        `;

        const items = selectionArea.querySelectorAll('.selection-item');
        items.forEach(item => {
            item.onclick = () => {
                this.selectedRoute = item.dataset.route;
                this.addUserMessage(item.textContent);
                selectionArea.innerHTML = '';
                this.askForDate();
            };
        });
    },

    askForDate() {
        this.addBotMessage("Bạn muốn đi vào ngày nào? (Vui lòng chọn ngày)");

        const selectionArea = document.getElementById('selectionArea');
        const today = new Date().toISOString().split('T')[0];

        selectionArea.innerHTML = `
            <div class="chat-date-input-container" style="padding: 0 20px 15px;">
                <input type="date" id="chatDateInput" min="${today}" value="${today}">
                <button id="chatDateBtn">Tìm kiếm</button>
            </div>
        `;

        document.getElementById('chatDateBtn').onclick = () => {
            const date = document.getElementById('chatDateInput').value;
            if (!date) return;

            this.addUserMessage(`Ngày ${date}`);
            selectionArea.innerHTML = '';
            this.fetchTrips(this.selectedRoute, date);
        };
    },

    async fetchTrips(route, date) {
        this.addBotMessage("Đang kiểm tra các chuyến xe trống...");

        try {
            const res = await fetch(`/api/cu_booking/search?route=${route}&date=${date}`);
            const data = await res.json();

            if (data.success && data.trips.length > 0) {
                this.addBotMessage(`Tìm thấy ${data.trips.length} chuyến xe cho lộ trình này:`);

                // Show up to 3 best results
                const topTrips = data.trips.slice(0, 3);
                topTrips.forEach(t => {
                    const cardHtml = `
                        <div class="chat-trip-card">
                            <h4>${t.time} • ${t.type}</h4>
                            <p><i class="fas fa-route"></i> ${t.route}</p>
                            <p><i class="fas fa-tag"></i> <strong>${t.price.toLocaleString()}đ</strong></p>
                            <p style="color: ${t.availableCount > 0 ? '#10b981' : '#f43f5e'}">
                                ${t.availableCount > 0 ? `Còn ${t.availableCount} ghế trống` : 'Hết vé'}
                            </p>
                            ${t.availableCount > 0 ? `
                                <a href="cu_booking.html?route=${route}&date=${date}&tripId=${t.id}" class="chat-book-btn">Đặt vé ngay</a>
                            ` : ''}
                        </div>
                    `;
                    this.addBotMessage(cardHtml, true);
                });

                if (data.trips.length > 3) {
                    this.addBotMessage(`<a href="cu_booking.html?route=${route}&date=${date}" style="color:#2563eb; font-weight:600;">Xem thêm ${data.trips.length - 3} chuyến khác</a>`, true);
                }
            } else {
                this.addBotMessage("Rất tiếc, hiện tại không còn chuyến xe nào trống cho yêu cầu của bạn. Bạn vui lòng thử chọn ngày khác nhé!");
            }
        } catch (err) {
            console.error(err);
            this.addBotMessage("Có lỗi xảy ra khi tìm chuyến. Bạn vui lòng thử lại sau hoặc gọi hotline <strong>0988.456.789</strong>.", true);
        }
    }
};

// Start when script loads
document.addEventListener('DOMContentLoaded', () => ChatBot.init());
