# NOVA · AI Chat

[![PWA](https://img.shields.io/badge/PWA-Ready-brightgreen)](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
[![Node.js](https://img.shields.io/badge/Node.js-18+-43853d.svg)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248.svg)](https://mongodb.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

NOVA is a modern, responsive **AI Character Chat** web application built as a Progressive Web App (PWA). It allows users to discover, create, and engage in immersive roleplay conversations with customizable AI characters powered by local LLMs (LM Studio) or cloud APIs.

## ✨ **Key Features**

| Feature | Description |
|---------|-------------|
| **🎭 Character Discovery** | Browse popular/public characters by categories (Anime, Romance, Fantasy, Sci-Fi, Horror, etc.) with advanced filtering, search, and tag system. |
| **🧠 Custom Character Creation** | Multi-step wizard to build detailed AI personas with personality traits, backstory, appearance, memory, first messages, writing style (roleplay/chat/story), and custom accent colors. |
| **💬 Persistent Chats** | Save and manage unlimited chat histories. Regenerate responses, continue conversations, delete chats. |
| **🔒 User Authentication** | Secure JWT-based auth with registration, login, profile management, and user-specific data isolation. |
| **⚙️ AI Backend Flexibility** | Switch between **LM Studio (local)**, **Claude API**, **OpenAI API**. Proxy endpoint for seamless integration. Test connections, set max tokens. |
| **📱 Fully Responsive PWA** | Installable app with offline service worker, push notifications ready, adaptive UI (desktop/mobile/tablet). |
| **🎨 Modern UI/UX** | Dark/Light mode, compact view, NSFW filters, smooth animations, Sora + DM Sans fonts, custom themes per character. |
| **🚀 Production-Ready** | Rate limiting, CORS, MongoDB schemas with validation, error handling, multer file uploads, helmet security. |

## 🏗️ **Tech Stack**

```
Frontend: Vanilla HTML/CSS/JS + PWA manifest/service worker
Backend:  Node.js/Express + MongoDB/Mongoose + JWT
AI:      LM Studio proxy (/v1/chat/completions) + OpenAI/Claude compatible
Database: MongoDB (Users, Characters, Chats/Messages)
Other:   Multer (avatar uploads), Nodemon, Morgan logging
```

## 📁 **Project Structure**

```
Koke AI - phần mềm AI chat/
├── Web/                 # Frontend (PWA entrypoint)
│   ├── index.html       # SPA with Home/Chats/Settings pages
│   ├── style.css        # Responsive CSS (dark theme default)
│   └── app.js           # All logic, API calls, state management
├── Server/              # Express API Backend
│   ├── index.js         # Server entrypoint (port 3000)
│   ├── models/          # Mongoose schemas (User, Character, Chat)
│   ├── routes/          # REST API (auth, characters, chats, proxy)
│   ├── config/          # db.js, cors.js, rateLimit.js
│   └── middleware/      # JWT auth, error handler
├── Mobile/              # PWA assets
│   ├── manifest.json    # App metadata, icons, shortcuts
│   ├── sw.js            # Service worker
│   └── icons/           # 72x72 to 512x512 PNGs
└── README.md            # This file!
```

## 🚀 **Quick Start**

### 1. **Prerequisites**
- Node.js ≥18
- MongoDB (local or Atlas)
- LM Studio running with a model loaded (default: `http://172.16.0.2:1234`)

### 2. **Backend Setup**
```bash
cd Server
copy .env.example .env          # Edit: MONGO_URI, JWT_SECRET, LM_STUDIO_URL
npm install
npm run dev                     # http://localhost:3000
```

### 3. **Frontend** (Static hosting)
Serve `Web/` folder via any static server:
```bash
# Python 3
cd Web
python -m http.server 8080     # http://localhost:8080

# Or open index.html directly in browser
```

**Important**: In `app.js`, set API base URL to `http://localhost:3000/api`

### 4. **PWA Installation**
- Visit in Chrome/Edge/Safari
- Click \"Install\" → Works offline, adds to home screen

## 🔌 **API Documentation**

See [Server/README.MD](Server/README.MD) for complete endpoints, auth details, and proxy usage.

**Base URL**: `http://localhost:3000/api`

**Auth Header**: `Authorization: Bearer <jwt_token>`

### Key Endpoints
```
POST  /api/auth/register     # {email, password, username}
POST  /api/auth/login        # → JWT token
GET   /api/characters        # User's characters
POST  /api/characters        # Create character
POST  /api/ai/chat           # AI completion proxy
GET   /api/chats             # Chat history
```

## 🎮 **User Flow**

1. **Register/Login** → Personalized dashboard
2. **Discover** characters → Filter by tags/categories
3. **Create** custom character (3-step form: Basic → Memory → Style)
4. **Chat** → Real-time AI responses, persistent history
5. **Settings** → Theme, NSFW filter, AI model config

## 🛠️ **Customization**

### Change AI Backend
```js
// app.js Settings
model: \"lmstudio\" | \"openai\" | \"claude\"
LM Studio URL: http://your-ip:1234
API Key: sk-... (for cloud)
```

### Add New Categories/Tags
Edit hardcoded arrays in `app.js`:
```js
const categories = [\"anime\", \"romance\", \"fantasy\", ...]
```

### Custom Domain (Production)
1. Deploy backend to Render/Vercel
2. Host frontend on Netlify/Vercel
3. Update manifest.json theme_color, icons
4. Add HTTPS + real push notifications

## 📊 **Models & Characters Schema**

**Character** (rich personality system):
```js
{
  name, avatar, color, nsfw,
  personality, background, world, appearance, likes,
  rules, greeting, style: \"roleplay|chat|story\",
  tags: [\"female\", \"anime\", \"tsundere\"],
  likes: Number, userId, visibility: \"public|private\"
}
```

**Injected to every AI prompt** for consistency.

## 🤝 **Contributing**

1. Fork → Clone → Create feature branch
2. `npm install` in Server/
3. Test locally
4. Submit PR with description

## 📄 **License**

MIT License. See [LICENSE](LICENSE) (create if missing).

## 🙌 **Acknowledgments**

- **LM Studio** for local LLM inference
- **MongoDB Atlas** for easy cloud DB
- **Heroicons** for beautiful SVG icons
- Fonts: [Sora](https://fonts.google.com/specimen/Sora) + [DM Sans](https://fonts.google.com/specimen/DM+Sans)

---

⭐ **Star this repo if you found it useful!**  
**Made with ❤️ by Vanhleg** | [Twitter @vanhleg](https://twitter.com/vanhleg)

---

**Ready to chat?** → `http://localhost:8080` 🚀
