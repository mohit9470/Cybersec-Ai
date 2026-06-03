# CyberSec AI Assistant — Operator Terminal UI

This folder contains the frontend implementation for the **CyberSec AI Assistant**, a high-performance, dark-themed, glassmorphic single-page application (SPA) tailored for autonomous security operations (SecOps). The interface supports speech-to-text (STT) voice commands, interactive swagger-docs navigation, real-time Server-Sent Events (SSE) streaming, and rich visual analytics.

---

## 🚀 Features

### 🛡️ 1. Recon Console (Terminal)
*   **Interactive Chat Console:** Real-time feedback from the AI orchestrator via SSE streams.
*   **Tool Scope Configurator:** Interactive action chips to toggle tools on/off (e.g., `subfinder`, `amass`, `nuclei`, `nmap`, `whois`, `shodan`, `linkfinder`, `sqlmap`, `xss_scan`, etc.).
*   **Push-to-Talk (PTT):** Hold spacebar or click the microphone icon to record voice commands using the Web Speech API.

### 📊 2. Target Metrics Dashboard
*   **KPI Cards:** Track total targets profiled, subdomains discovered, open ports, and vulnerabilities.
*   **Vulnerability Severity Distribution:** Visualized using Chart.js doughnut charts.
*   **Scans Frequency Chart:** Visualized using Chart.js bar charts.
*   **Exposed Vulnerability Matrix:** Interactive table mapping target, vulnerability type, severity, endpoint details, and source.

### 🌐 3. Target Intelligence Profiles
*   **Asset Explorer:** Sidebar selector for all monitored target assets.
*   **D3.js Network Graph:** Dynamic, interactive topology visualization mapping subdomains and open ports.

### 📅 4. Automation & Reports Center
*   **Scan Scheduling:** Configure automated recurring scans (Daily, Weekly, or 1-minute test triggers) per asset.
*   **Active Cron Schedules:** View, monitor, and revoke active background cron jobs.
*   **Narrative Export:** Export and download pentesting reports/markdown logs directly.

### 🏆 5. Bug Bounty Triage Workspace
*   **Scope Validator:** Validate target boundaries against active HackerOne and Bugcrowd scopes.
*   **Submission Logger:** Log and track programs, bounties paid, CVSS vectors, and severity.
*   **Script Generator:** Describe a security/recon task to instantly generate Python/Bash scripts.
*   **H1 Submission Compiler:** Convert vulnerability profiles into professional bug reports automatically using Cerebras LLM.

---

## 🛠️ Technology Stack

*   **HTML5 & Vanilla JavaScript:** Core app structure and frontend logic.
*   **Tailwind CSS (via CDN):** Modern styling featuring a custom glassmorphism theme, smooth animations, and a tailored cyberpunk color palette.
*   **Icons:** [Tabler Icons](https://tabler.io/icons) for clean, interactive iconography.
*   **Typography:** Google Fonts (`Outfit` for UI layout, `JetBrains Mono` for logs/terminal commands).
*   **Visualizations:**
    *   [Chart.js](https://www.chartjs.org/) for doughnut and bar chart metrics.
    *   [D3.js (v7)](https://d3js.org/) for rendering the interactive SVG force-directed network topology.
*   **Voice Integration:** [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) (`SpeechRecognition` for speech-to-text and `SpeechSynthesis` for audio reading output).

---

## 📂 File Structure

```
frontend/
├── index.html   # Main Single-Page Application (SPA) layout, stylesheets & CDNs
├── app.js       # Core logic: authentication interceptors, SSE streaming, voice commands, D3.js & Chart.js controllers
└── README.md    # This documentation file
```

---

## ⚙️ Running Locally

Since the frontend is built on pure HTML5/JS/CSS, it does not require a build step. You can serve it in a couple of ways:

### Method A: Serve with Python (Recommended for simplicity)
Navigate to the frontend folder and start a quick HTTP server:
```bash
cd frontend
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

### Method B: Proxied via Backend (FastAPI Static Files)
When running the entire Docker Compose suite:
```bash
docker-compose up --build
```
The FastAPI backend will automatically serve these files and you can access the dashboard directly at `http://localhost:8000`.

### API Routing
The application automatically detects its hostname:
*   If running on `localhost` or `127.0.0.1`, it routes API requests to the local backend at `http://127.0.0.1:8000`.
*   If deployed on a remote domain, it will target the hostname it's hosted on.
