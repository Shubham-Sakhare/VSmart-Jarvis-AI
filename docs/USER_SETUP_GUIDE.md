# VSmart AI Desktop — Complete Windows Setup & User Guide

Welcome to **VSmart AI Desktop**. Follow this step-by-step guide to activate your license, optionally connect your own personal Google Gemini API key via Windows Environment Variables, or run 100% free offline AI with Local Ollama.

---

## 1. Install & Activate Your License

1. Download and run the **VSmart AI** Windows installer.
2. Launch **VSmart AI** from your Desktop or Start Menu.
3. On the activation screen, enter:
   - Your **purchase email address**
   - Your **16-character license key** (`XXXX-XXXX-XXXX-XXXX`)
4. Click **Activate**. Your license binds securely to your Windows PC (1 device per key). If you switch laptops later, open **Settings → License** and click **Deactivate** first.

---

## 2. How to Add Your Own `GEMINI_API_KEY` in Windows (Step-by-Step)

By default, if you do not add your own key, VSmart AI automatically uses the fallback server connection (when available) or Local Ollama. Adding your own free Gemini API key lets VSmart AI run on your personal Google quota directly on your PC.

### Step 1: Create Your Free Gemini API Key
1. Open your web browser and go to **https://aistudio.google.com/apikey**
2. Sign in with your Google account.
3. Click **Create API key** (select or create a Google Cloud project if prompted).
4. Copy the generated key and keep it private. Do not share your key publicly.

### Step 2: Open Windows Environment Variables
1. Press the **Windows Key** on your keyboard.
2. Type **Environment Variables**.
3. Click **Edit the system environment variables** (or **Edit environment variables for your account**).
4. In the **System Properties** window, click the **Environment Variables...** button near the bottom right.

### Step 3: Add `GEMINI_API_KEY` as a User Variable
1. Look at the top box labeled **User variables for [Your Username]**.
2. Click **New...**.
3. Enter the exact details below:
   - **Variable name:** `GEMINI_API_KEY`
   - **Variable value:** Paste the API key you copied from Google AI Studio.
4. Click **OK** to close the **New User Variable** box.
5. Click **OK** on **Environment Variables**, then click **OK** on **System Properties** to save your changes.

### Step 4: Restart VSmart AI
1. Completely exit VSmart AI:
   - Right-click the **VSmart AI** icon in the Windows System Tray (bottom-right near the clock) and select **Quit**.
2. Re-open **VSmart AI** from your Desktop or Start Menu.
3. VSmart AI will now automatically read `GEMINI_API_KEY` from your Windows environment and use your personal quota.

> **Tip:** If you ever want to change or remove your key later, repeat Steps 2–4 and either **Edit** or **Delete** the `GEMINI_API_KEY` user variable in Windows.

---

## 3. Optional: 100% Free Offline AI (Local Ollama)

If you prefer completely offline AI with no cloud key required:

1. Download and install **Ollama** from **https://ollama.com**.
2. Open **Windows PowerShell** and download a local model:
   - Recommended (16 GB+ RAM): `ollama pull llama3.1:8b`
   - Lightweight (8 GB RAM): `ollama pull qwen2.5:3b`
3. Open **VSmart AI → Settings → AI Brain**, choose **Local Ollama**, select your downloaded model, and click **Save**.

---

## 4. Quick Voice & Keyboard Shortcuts

- **Start / Stop Voice Listening:** Click the center Iron-Man Hologram, click the Mic button, or press `Alt + V`.
- **Quick Command Palette:** `Ctrl + K`
- **Floating Mini Voice Bar:** `Ctrl + Shift + Space`
- **Stop Speaking / Cancel Reply:** `Esc` or say **"Stop"**.
