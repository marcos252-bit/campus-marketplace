# 🎓 CampusKart — College Student Marketplace

CampusKart is a premium, mobile-first Web Application (PWA) built for closed student communities to buy and sell used items securely. It includes a built-in chat system, trust score calculation, verified badges, and a simulated Escrow payment system with OTP confirmations for meetups.

---

## 🚀 How to Run Locally

### 1. Install Dependencies
Make sure you have [Node.js](https://nodejs.org/) installed, then run:
```bash
npm install
```

### 2. Start the Server
```bash
npm start
```
The application will be running at **http://localhost:3000**.

---

## 🌐 Deploying & Sharing (Get a Free Live Link)

Since this app requires a Node.js backend to manage live listings, user accounts, and real-time chat, it **cannot** be hosted directly on static hosting like GitHub Pages. Instead, you can host it for free on **Render** (or Koyeb, Railway, etc.).

Here are the step-by-step instructions to get a shareable link:

### Step 1: Install Git & Push to GitHub

1. **Install Git**:
   If you don't have Git installed, download and install it from [git-scm.com](https://git-scm.com/).
2. **Initialize Git**:
   Open your terminal in this directory (`d:\campus-marketplace`) and run:
   ```bash
   git init
   git add .
   git commit -m "Initial commit of CampusKart"
   ```
3. **Create a GitHub Repository**:
   - Go to [github.com](https://github.com/) and create a new **public** or **private** repository (do not add a README, license, or gitignore since we already have them).
   - Copy the commands under *"…or push an existing repository from the command line"*.
4. **Push the Code**:
   ```bash
   git branch -M main
   git remote add origin <your-github-repo-url>
   git push -u origin main
   ```

---

### Step 2: Deploy to Render (100% Free)

1. Go to [Render.com](https://render.com/) and sign up with your GitHub account.
2. Click **New** (top right) and select **Web Service**.
3. Choose your **CampusKart** repository from the list.
4. Set the following configuration options:
   - **Name**: `campuskart` (or any custom name)
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Instance Type**: `Free`
5. Click **Deploy Web Service**.

Once the build finishes (takes ~2 minutes), Render will provide you with a public URL like `https://campuskart.onrender.com`.

**That's it! 🎉 You can now copy that link, send it to your friends on WhatsApp, and start trading!**

---

## 📱 PWA Features (Installing on Mobile)
Since CampusKart is a Progressive Web App (PWA):
- **iOS**: Open the link in Safari, tap the **Share** button, and select **Add to Home Screen**.
- **Android**: Open the link in Chrome and tap the **Add to Home Screen** banner at the bottom.

---

## 🛡️ Trust & Safety Features
- **OTP Verification**: Enter `1234` as the verification code to verify user profiles.
- **Escrow Deals**: Secure items by funding them through the wallet. The seller receives the money only when they confirm the transaction with the buyer's meetup OTP.
- **Admin Control**: Access the dashboard at `#admin` to ban/unban users or delete listings.
