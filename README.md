<div align="center">

# ✦ NOVA · AI Character Chat

**Nền tảng trò chuyện & nhập vai nhân vật AI thế hệ mới — lấy cảm hứng từ Janitor AI.**  
Tạo nhân vật của riêng bạn, xây dựng trí nhớ vĩnh viễn và đắm chìm vào những câu chuyện sống động ngay trên trình duyệt.

[![Live Demo](https://img.shields.io/badge/🌐_Dùng_thử_ngay-GitHub_Pages-E84855?style=for-the-badge)](https://vietanhnguyenkhac29-tech.github.io/Nova-AI-chat/)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-E6B873?style=for-the-badge&logoColor=white)](https://vietanhnguyenkhac29-tech.github.io/Nova-AI-chat/)
[![Version](https://img.shields.io/badge/Release-v3.0-0E1116?style=for-the-badge)](https://github.com/vietanhnguyenkhac29-tech/Nova-AI-chat)

### 👉 **[MỞ TRANG WEB TRỰC TIẾP: vietanhnguyenkhac29-tech.github.io/Nova-AI-chat](https://vietanhnguyenkhac29-tech.github.io/Nova-AI-chat/)**

</div>

---

## 🎭 Gặp gỡ dàn nhân vật nổi bật

<div align="center">

| Shenhe Wenne | Ellen Joe | Mifuyu Yukino | Kael | Aria Void | Lyra Thornwood |
|:---:|:---:|:---:|:---:|:---:|:---:|
| <img src="client/assets/avatars/shenhe.jpg" width="130" alt="Shenhe Wenne" /> | <img src="client/assets/avatars/ellen.jpg" width="130" alt="Ellen Joe" /> | <img src="client/assets/avatars/mifuyu.jpg" width="130" alt="Mifuyu Yukino" /> | <img src="client/assets/avatars/kael.jpg" width="130" alt="Kael" /> | <img src="client/assets/avatars/aria.jpg" width="130" alt="Aria Void" /> | <img src="client/assets/avatars/lyra.jpg" width="130" alt="Lyra Thornwood" /> |
| `Anime` · `Cold` | `Anime` · `Energetic` | `Romance` · `Teasing` | `Romance` · `18+` | `Sci-Fi` · `AI` | `Fantasy` · `Witch` |

</div>

---

## ✨ Vì sao bạn sẽ yêu thích NOVA?

- **🚀 Chat miễn phí ngay lập tức** — tích hợp sẵn **Nova Free Mode** để trải nghiệm roleplay ngay khi mở web, đồng thời hỗ trợ **Google Gemini (chuẩn cả khóa `AQ.` lẫn `AIza`)**, **OpenRouter `:free`**, **Groq**, **LM Studio / Ollama** và **Custom OpenAI Proxy** kiểu Janitor AI.
- **🧠 Trí nhớ nhân vật vĩnh viễn** — thiết lập tiểu sử, thế giới, ngoại hình, sở thích và quy tắc ứng xử; mọi thông tin luôn được gửi kèm AI để nhân vật nhập vai nhất quán.
- **💬 Phòng chat chia đôi màn hình (Split-Pane)** — vừa nhắn tin vừa xem hồ sơ nhân vật trực tiếp trên máy tính; hỗ trợ đầy đủ **sao chép, sửa, xóa, tạo lại, vuốt chọn phản hồi khác (`‹ 1/3 ›`), dừng sinh chữ** và **xuất lịch sử `.md`**.
- **🎨 Trình tạo & chỉnh sửa nhân vật 3 bước** — tải ảnh chân dung tự động nén thông minh, gắn tag nhanh, chọn phong cách *Roleplay / Casual Chat / Story Mode*, bật/tắt làm mờ `18+`.
- **👤 User Persona riêng & Cài đặt đầy đủ** — tùy biến hồ sơ của bạn để AI gọi đúng tên, chuyển **Tiếng Việt / English**, **Dark / Light Mode**, cỡ chữ, độ sáng tạo (`Temperature`), sao lưu/khôi phục `.json`.
- **📱 Responsive & PWA** — mượt mà trên Desktop, Tablet và Mobile; có thể cài trực tiếp ra màn hình chính như ứng dụng thực thụ.

---

## 🎨 Ngôn ngữ thiết kế 3 màu CSS chủ đạo

| Vai trò | Tên màu | Dark Mode | Light Mode |
|---|---|---|---|
| Nền chính | **Obsidian Charcoal** | `#0E1116` | `#F5F2EC` *(Alabaster)* |
| Màu nhấn | **Crimson Ember** | `#E84855` | `#CF3241` |
| Điểm nổi bật | **Champagne Gold** | `#E6B873` | `#A87624` |

---

## 📂 Cấu trúc thư mục gọn gàng

Ứng dụng được xuất bản lên **GitHub Pages** tự động qua **GitHub Actions** từ thư mục `client/`, giúp mã nguồn luôn ngăn nắp mà **không cần đổ file ra thư mục gốc**:

```text
Nova-AI-chat/
├── .github/workflows/pages.yml   # Tự động deploy client/ lên GitHub Pages
├── client/                       # Frontend SPA + PWA (nguồn xuất bản Pages)
│   ├── index.html
│   ├── manifest.json
│   ├── sw.js
│   ├── .nojekyll
│   ├── assets/
│   │   ├── avatars/              # Ảnh chân dung nhân vật mặc định
│   │   └── icons/                # Icon PWA (72px → 512px)
│   ├── css/                      # tokens, layout, components, chat
│   └── js/
│       ├── main.js               # Điểm khởi chạy & điều hướng SPA
│       ├── core/                 # state.js, api.js, pwa.js
│       ├── data/                 # seed.js (nhân vật, provider, i18n)
│       └── ui/                   # discover, chats, chatRoom, creator, settings, modal
├── server/                       # Backend Express + AI Proxy (tùy chọn khi tự host)
│   ├── index.js
│   ├── config/                   # db, store (JSON fallback), cors, rateLimit
│   ├── middleware/               # authenticate, errorHandler
│   ├── models/                   # User, Character, Chat (Mongoose)
│   └── routes/                   # auth, characters, chats, ai
├── .env.example
├── .gitignore
└── package.json
```

---

## 🛠️ Chạy đầy đủ cả Frontend + Backend trên máy (tùy chọn)

Nếu bạn muốn sử dụng **Backend Proxy** (bảo vệ API key trên server, dùng thêm Anthropic Claude không lo CORS hoặc lưu dữ liệu MongoDB/JSON):

```bash
git clone https://github.com/vietanhnguyenkhac29-tech/Nova-AI-chat.git
cd Nova-AI-chat
npm install
cp .env.example .env      # Điền API key của bạn vào .env (không commit file này!)
npm start                 # Mở http://localhost:3000
```

> **🔒 Lưu ý bảo mật:** Khi dùng trực tiếp trên bản GitHub Pages, khóa API bạn nhập chỉ lưu cục bộ trong trình duyệt (`localStorage`). Tuyệt đối không đăng khóa API thật lên GitHub công khai.

---

<div align="center">

**⭐ Nếu bạn thấy dự án hữu ích, hãy tặng 1 Star cho [Nova-AI-chat](https://github.com/vietanhnguyenkhac29-tech/Nova-AI-chat) nhé!**  
*Thiết kế & phát triển bởi **Vanhleg** · [Trải nghiệm ngay tại GitHub Pages](https://vietanhnguyenkhac29-tech.github.io/Nova-AI-chat/)*

</div>
