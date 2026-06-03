/**
 * CyberSec AI — Dashboard & Console controller
 * Handles: tab navigation, Chart.js widgets, D3.js topology network, voice commands, and SSE streams
 */

// If hosted on Vercel/external domain, route API requests to localhost:8000 backend.
const API = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
  ? window.location.origin
  : 'http://127.0.0.1:8000';

// ── Authentication Interceptor & State ──────────────────────────────────────────
let isRegisterMode = false;
const originalFetch = window.fetch;

window.fetch = async function(url, options) {
  options = options || {};
  options.headers = options.headers || {};
  
  const token = localStorage.getItem('cybersec_jwt_token');
  if (token) {
    if (url.startsWith('/') || url.startsWith(API) || url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1:8000')) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }
  }
  
  const response = await originalFetch(url, options);
  
  if (response.status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
     handleLogout();
  }
  
  return response;
};

function toggleAuthMode() {
  isRegisterMode = !isRegisterMode;
  const title = document.getElementById('auth-title');
  const subtitle = document.getElementById('auth-subtitle');
  const workspaceGroup = document.getElementById('auth-workspace-group');
  const submitBtn = document.getElementById('auth-submit-btn');
  const toggleBtn = document.getElementById('auth-toggle-btn');
  const errorMsg = document.getElementById('auth-error-msg');
  
  errorMsg.classList.add('hidden');
  
  if (isRegisterMode) {
    title.textContent = "REGISTER NEW OPERATOR";
    subtitle.textContent = "CREATE SECURITY TERMINAL CREDENTIALS";
    workspaceGroup.classList.remove('hidden');
    submitBtn.innerHTML = '<i class="ti ti-user-plus text-sm"></i> Register Account';
    toggleBtn.textContent = "[ Already have an account? Login Operator ]";
  } else {
    title.textContent = "CONSOLE ACCESS REQUIRED";
    subtitle.textContent = "OPERATOR AUTHENTICATION INTERFACE";
    workspaceGroup.classList.add('hidden');
    submitBtn.innerHTML = '<i class="ti ti-key text-sm"></i> Authenticate Session';
    toggleBtn.textContent = "[ Need an account? Register Operator ]";
  }
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const workspaceName = document.getElementById('auth-workspace').value.trim();
  const errorMsg = document.getElementById('auth-error-msg');
  const submitBtn = document.getElementById('auth-submit-btn');
  
  submitBtn.disabled = true;
  errorMsg.classList.add('hidden');
  
  const endpoint = isRegisterMode ? '/api/auth/register' : '/api/auth/login';
  const payload = { email, password };
  if (isRegisterMode && workspaceName) {
    payload.workspace_name = workspaceName;
  }
  
  try {
    const resp = await originalFetch(`${API}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (resp.ok) {
      const data = await resp.json();
      localStorage.setItem('cybersec_jwt_token', data.access_token);
      localStorage.setItem('cybersec_active_workspace_id', data.workspace_id);
      localStorage.setItem('cybersec_user_email', data.email);
      localStorage.setItem('cybersec_user_role', data.role);
      
      document.getElementById('auth-form').reset();
      await initAuthenticatedSession();
    } else {
      const errData = await resp.json();
      errorMsg.textContent = errData.detail || "Authentication failed. Check credentials.";
      errorMsg.classList.remove('hidden');
    }
  } catch (e) {
    errorMsg.textContent = `Error connecting to backend: ${e.message}`;
    errorMsg.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
  }
}

function handleLogout() {
  localStorage.removeItem('cybersec_jwt_token');
  localStorage.removeItem('cybersec_active_workspace_id');
  localStorage.removeItem('cybersec_user_email');
  localStorage.removeItem('cybersec_user_role');
  
  document.getElementById('auth-overlay').classList.remove('hidden');
  document.getElementById('auth-overlay').classList.add('flex');
}

async function initAuthenticatedSession() {
  const token = localStorage.getItem('cybersec_jwt_token');
  if (!token) {
    handleLogout();
    return;
  }
  
  document.getElementById('auth-overlay').classList.add('hidden');
  document.getElementById('auth-overlay').classList.remove('flex');
  
  const email = localStorage.getItem('cybersec_user_email') || 'Operator';
  const role = localStorage.getItem('cybersec_user_role') || 'analyst';
  document.getElementById('sidebar-user-email').textContent = email;
  document.getElementById('sidebar-user-role').textContent = role;
  
  await loadWorkspacesList();
  
  // Load standard components
  loadChatHistory();
  loadTargetsList();
  if (currentTab === 'dashboard') loadDashboardData();
  else if (currentTab === 'targets') loadTargetsPage();
  else if (currentTab === 'automation') loadAutomationPage();
  else if (currentTab === 'bounty') loadBountyPage();
}

async function loadWorkspacesList() {
  try {
    const resp = await fetch(`${API}/api/auth/workspaces`);
    if (resp.ok) {
      const workspaces = await resp.json();
      const select = document.getElementById('workspace-select');
      select.innerHTML = '';
      
      workspaces.forEach(w => {
        const opt = document.createElement('option');
        opt.value = w.id;
        opt.textContent = w.name;
        select.appendChild(opt);
      });
      
      const activeId = localStorage.getItem('cybersec_active_workspace_id');
      if (activeId) {
        select.value = activeId;
      } else if (workspaces.length > 0) {
        select.value = workspaces[0].id;
        localStorage.setItem('cybersec_active_workspace_id', workspaces[0].id);
      }
    }
  } catch (e) {
    console.error("Failed to load workspaces:", e);
  }
}

async function changeActiveWorkspace(workspaceId) {
  try {
    const resp = await fetch(`${API}/api/auth/workspaces/${workspaceId}/switch`, {
      method: 'POST'
    });
    if (resp.ok) {
      const data = await resp.json();
      localStorage.setItem('cybersec_jwt_token', data.access_token);
      localStorage.setItem('cybersec_active_workspace_id', data.workspace_id);
      localStorage.setItem('cybersec_user_role', data.role);
      
      await initAuthenticatedSession();
    } else {
      alert("Failed to switch workspace context.");
    }
  } catch (e) {
    console.error(e);
  }
}

function showCreateWorkspaceModal() {
  document.getElementById('workspace-modal').classList.remove('hidden');
  document.getElementById('workspace-modal').classList.add('flex');
}

function closeCreateWorkspaceModal() {
  document.getElementById('workspace-modal').classList.add('hidden');
  document.getElementById('workspace-modal').classList.remove('flex');
  document.getElementById('new-workspace-name').value = '';
}

async function submitCreateWorkspace() {
  const name = document.getElementById('new-workspace-name').value.trim();
  if (!name) {
    alert("Please enter a workspace name.");
    return;
  }
  
  try {
    const resp = await fetch(`${API}/api/auth/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (resp.ok) {
      const newWs = await resp.json();
      closeCreateWorkspaceModal();
      await changeActiveWorkspace(newWs.id);
    } else {
      const err = await resp.json();
      alert(`Error creating workspace: ${err.detail || resp.statusText}`);
    }
  } catch (e) {
    alert(`Request failed: ${e.message}`);
  }
}

// ── API Key Management ──────────────────────────────────────────
async function loadApiKeys() {
  const tbody = document.getElementById('api-keys-tbody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-cyber-textDim font-mono"><i class="ti ti-loader animate-spin mr-1"></i> Querying keys...</td></tr>`;
  
  try {
    const resp = await fetch(`${API}/api/auth/keys`);
    if (resp.ok) {
      const keys = await resp.json();
      tbody.innerHTML = '';
      if (keys.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-cyber-textDim">No active developer API keys found.</td></tr>`;
        return;
      }
      keys.forEach(k => {
        const tr = document.createElement('tr');
        tr.className = "border-b border-cyber-border hover:bg-cyber-bg3/30 transition-colors font-mono text-xs";
        tr.innerHTML = `
          <td class="py-2.5 px-4 text-cyber-text">${k.label || 'N/A'}</td>
          <td class="py-2.5 px-4 text-cyan-400">${k.prefix}</td>
          <td class="py-2.5 px-4 font-semibold text-cyber-accent uppercase text-[10px]">${k.role}</td>
          <td class="py-2.5 px-4">
            <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-cyber-success/20 text-cyber-success">active</span>
          </td>
          <td class="py-2.5 px-4 text-cyber-textMuted">${new Date(k.created_at).toLocaleString()}</td>
          <td class="py-2.5 px-4 text-right">
            <button onclick="revokeApiKey(${k.id})" class="text-cyber-danger hover:underline font-semibold font-mono text-[10px]">
              [ Revoke ]
            </button>
          </td>
        `;
        tbody.appendChild(tr);
      });
    } else {
      tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-cyber-danger">Failed to load API keys</td></tr>`;
    }
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-cyber-danger">Error: ${e.message}</td></tr>`;
  }
}

async function generateApiKey() {
  const labelInput = document.getElementById('api-key-label');
  const roleSelect = document.getElementById('api-key-role');
  const label = labelInput.value.trim();
  const role = roleSelect.value;
  
  if (!label) {
    alert("Please enter a label for the API Key.");
    return;
  }
  
  try {
    const resp = await fetch(`${API}/api/auth/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, role })
    });
    if (resp.ok) {
      const data = await resp.json();
      labelInput.value = '';
      
      const displayContainer = document.getElementById('new-key-display-container');
      const codeEl = document.getElementById('new-key-code');
      codeEl.textContent = data.raw_key;
      displayContainer.classList.remove('hidden');
      
      loadApiKeys();
    } else {
      const err = await resp.json();
      alert(`Error generating key: ${err.detail || resp.statusText}`);
    }
  } catch (e) {
    alert(`Failed: ${e.message}`);
  }
}

function copyNewApiKey() {
  const codeEl = document.getElementById('new-key-code');
  const key = codeEl.textContent;
  if (!key) return;
  
  navigator.clipboard.writeText(key).then(() => {
    alert("API key copied to clipboard! Keep it safe.");
  }).catch(e => {
    const area = document.createElement('textarea');
    area.value = key;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    document.body.removeChild(area);
    alert("API key copied to clipboard! Keep it safe.");
  });
}

async function revokeApiKey(keyId) {
  if (!confirm("Are you sure you want to revoke and permanently delete this API key?")) return;
  try {
    const resp = await fetch(`${API}/api/auth/keys/${keyId}`, {
      method: 'DELETE'
    });
    if (resp.ok) {
      loadApiKeys();
    } else {
      alert("Failed to revoke API key.");
    }
  } catch (e) {
    console.error(e);
  }
}

function toggleChip(button) {
  button.classList.toggle('sel');
  const icon = button.querySelector('i');
  if (icon) {
    if (button.classList.contains('sel')) {
      icon.className = 'ti ti-checkbox';
    } else {
      icon.className = 'ti ti-square';
    }
  }
}

// ── Application State ──────────────────────────────────────────────────────────
let currentTab = 'chat';
let currentMode = 'recon'; // defaults to recon
let chatHistory = [];      // [{role, content}] for multi-turn context
let recognition = null;
let isListening = false;
let lastScanId = null;     // for report downloads
let isSpacePressed = false; // Push-to-Talk spacebar state
let voiceHistory = [];

// Chart.js Instances
let severityChartInstance = null;
let targetScansChartInstance = null;

// Initialize session ID dynamically or from localStorage
let sessionId = localStorage.getItem('cybersec_session_id');
if (!sessionId) {
  sessionId = 'session-' + Math.random().toString(36).substring(2, 11);
  localStorage.setItem('cybersec_session_id', sessionId);
}

// ── Text-to-Speech (TTS) Configuration ──────────────────────────────────────────
let isTtsEnabled = localStorage.getItem('cybersec_tts_enabled') === 'true';

function updateTTSButton() {
  const btn = document.getElementById('tts-btn');
  if (!btn) return;
  if (isTtsEnabled) {
    btn.classList.add('border-cyber-accent', 'text-cyber-accent', 'bg-cyber-accent/10');
    btn.innerHTML = '<i class="ti ti-volume"></i>';
    btn.title = "Toggle Voice Feedback (On)";
  } else {
    btn.classList.remove('border-cyber-accent', 'text-cyber-accent', 'bg-cyber-accent/10');
    btn.innerHTML = '<i class="ti ti-volume-off"></i>';
    btn.title = "Toggle Voice Feedback (Off)";
  }
}

function toggleTTS() {
  isTtsEnabled = !isTtsEnabled;
  localStorage.setItem('cybersec_tts_enabled', isTtsEnabled);
  updateTTSButton();
  if (!isTtsEnabled) {
    window.speechSynthesis?.cancel();
    resetAllSpeakButtons();
  }
}

function cleanMarkdownForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' [code block bypassed] ') // skip code blocks
    .replace(/`([^`]+)`/g, '$1') // remove backticks
    .replace(/\*\*([^*]+)\*\*/g, '$1') // remove bold
    .replace(/#+\s+(.*)/g, '$1') // remove headers
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // clean links
    .replace(/(?:https?|ftp):\/\/[\n\S]+/g, '') // remove urls
    .replace(/<[^>]*>/g, '') // remove HTML tags
    .trim();
}

function resetAllSpeakButtons() {
  document.querySelectorAll('.speak-msg-btn').forEach(btn => {
    btn.classList.remove('text-cyber-success', 'speaking');
    btn.innerHTML = '<i class="ti ti-volume"></i>';
  });
}

function speakText(text) {
  if (!isTtsEnabled || !window.speechSynthesis) return;
  const buttons = document.querySelectorAll('.speak-msg-btn');
  const lastBtn = buttons.length > 0 ? buttons[buttons.length - 1] : null;
  speakTextForce(text, lastBtn);
}

function speakTextForce(text, btnElement = null) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  resetAllSpeakButtons();
  
  const cleanText = cleanMarkdownForSpeech(text);
  if (!cleanText) return;
  
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = 'en-IN'; // Indian English
  
  const voices = window.speechSynthesis.getVoices();
  const indVoice = voices.find(v => v.lang.includes('IN') || v.name.includes('India') || v.name.includes('Indian'));
  if (indVoice) {
    utterance.voice = indVoice;
  }
  
  if (btnElement) {
    utterance.onstart = () => {
      btnElement.classList.add('text-cyber-success', 'speaking');
      btnElement.innerHTML = '<i class="ti ti-volume-2"></i>';
    };
    
    const resetBtn = () => {
      btnElement.classList.remove('text-cyber-success', 'speaking');
      btnElement.innerHTML = '<i class="ti ti-volume"></i>';
    };
    
    utterance.onend = resetBtn;
    utterance.onerror = resetBtn;
  }
  
  window.speechSynthesis.speak(utterance);
}

// ── Tab Switching Navigation ──────────────────────────────────────────────────
function switchTab(tabName) {
  currentTab = tabName;
  
  // Hide all panels
  document.getElementById('panel-chat').classList.add('hidden');
  document.getElementById('panel-dashboard').classList.add('hidden');
  document.getElementById('panel-targets').classList.add('hidden');
  document.getElementById('panel-automation').classList.add('hidden');
  document.getElementById('panel-bounty').classList.add('hidden');
  
  // Reset all nav styling
  const navBtns = ['chat', 'dashboard', 'targets', 'automation', 'bounty'];
  navBtns.forEach(b => {
    const btn = document.getElementById(`nav-${b}-btn`);
    if (btn) {
      btn.className = "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 text-cyber-textMuted hover:text-cyber-text hover:bg-cyber-bg3";
    }
  });

  // Activate selected panel and button
  document.getElementById(`panel-${tabName}`).classList.remove('hidden');
  const activeBtn = document.getElementById(`nav-${tabName}-btn`);
  if (activeBtn) {
    activeBtn.className = "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 text-cyber-accent bg-cyber-accent/10 border-l-2 border-cyber-accent font-medium";
  }

  // Update topbar descriptions
  const titleEl = document.getElementById('topbar-title');
  const subEl = document.getElementById('topbar-sub');
  
  if (tabName === 'chat') {
    titleEl.textContent = "Recon Console";
    subEl.textContent = "Live scanning workspace, passive subdomain enum & WHOIS logs";
  } else if (tabName === 'dashboard') {
    titleEl.textContent = "Target Metrics Dashboard";
    subEl.textContent = "Vulnerability distributions, scan analytics, and exposed assets summary";
    loadDashboardData();
  } else if (tabName === 'targets') {
    titleEl.textContent = "Target Intelligence Profiles";
    subEl.textContent = "Aggregated asset details, subdomain network graph, and port timelines";
    loadTargetsPage();
  } else if (tabName === 'automation') {
    titleEl.textContent = "Automation & Reports Center";
    subEl.textContent = "Schedule recurring scans, manage cron tasks, and download pentest logs";
    loadAutomationPage();
  } else if (tabName === 'bounty') {
    titleEl.textContent = "Bug Bounty Triage Workspace";
    subEl.textContent = "Verify asset scopes, calculate CVSS severity, draft HackerOne reports, and track rewards";
    loadBountyPage();
  }
}

// ── Voice Command Recognition (Web Speech API) ─────────────────────────────────
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

// Live Voice Waveform Visualizer
let audioContext = null;
let audioAnalyser = null;
let audioStream = null;
let animationFrameId = null;

async function startVisualizer() {
  try {
    audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioContext.createMediaStreamSource(audioStream);
    audioAnalyser = audioContext.createAnalyser();
    audioAnalyser.fftSize = 64; 
    source.connect(audioAnalyser);
    
    const bufferLength = audioAnalyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const spans = document.querySelectorAll('.vwave span');
    if (spans.length === 0) return;
    
    spans.forEach(span => {
      span.style.animation = 'none';
      span.style.transition = 'transform 0.05s ease';
    });
    
    function draw() {
      if (!isListening) return;
      animationFrameId = requestAnimationFrame(draw);
      audioAnalyser.getByteFrequencyData(dataArray);
      
      for (let i = 0; i < spans.length; i++) {
        const value = dataArray[i * 2] || 0;
        const scaleY = 0.25 + (value / 255) * 2.25;
        spans[i].style.transform = `scaleY(${scaleY})`;
      }
    }
    draw();
  } catch (err) {
    console.warn("Could not start waveform visualizer:", err);
  }
}

function stopVisualizer() {
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  if (audioStream) {
    audioStream.getTracks().forEach(track => track.stop());
    audioStream = null;
  }
  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }
  
  const spans = document.querySelectorAll('.vwave span');
  spans.forEach(span => {
    span.style.animation = '';
    span.style.transform = '';
    span.style.transition = '';
  });
}

if (!SR) {
  document.getElementById('no-support').classList.remove('hidden');
  document.getElementById('vbtn').disabled = true;
} else {
  recognition = new SR();
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = 'en-IN'; // Indian English + Hindi fallback

  recognition.onstart = () => {
    isListening = true;
    const vbtn = document.getElementById('vbtn');
    vbtn.className = "voice-btn w-11 h-11 rounded-xl bg-cyber-danger text-white flex items-center justify-center shadow-neonRed animate-pulse";
    vbtn.innerHTML = '<i class="ti ti-player-stop"></i>';
    
    document.getElementById('vbanner').classList.remove('hidden');
    document.getElementById('vbanner').classList.add('flex');
    document.getElementById('iwrap').classList.add('border-cyber-danger');
    
    document.getElementById('vstatus').textContent = isSpacePressed ? 'Push-to-Talk active… release Space to send' : 'Listening… speak command';
    
    const msgInput = document.getElementById('msg-input');
    msgInput.value = '';
    msgInput.placeholder = 'Listening...';
    startVisualizer();
  };

  recognition.onresult = (e) => {
    let interim = '', final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) final += t;
      else interim += t;
    }
    const msgInput = document.getElementById('msg-input');
    msgInput.value = final || interim;
    autoResize(msgInput);
    if (final) {
      document.getElementById('vstatus').textContent = '✓ Transcribed — submitting...';
    } else {
      document.getElementById('vstatus').textContent = interim || 'Listening…';
    }
  };

  recognition.onend = () => {
    isListening = false;
    resetVoiceUI();
    const val = document.getElementById('msg-input').value.trim();
    if (val) {
      setTimeout(() => { 
        document.getElementById('msg-input').value = val; 
        handleSend(true); 
      }, 250);
    }
  };

  recognition.onerror = (e) => {
    isListening = false;
    resetVoiceUI();
    const msgs = {
      'not-allowed': 'Microphone permission denied. Enable microphone in browser settings.',
      'no-speech':   'No speech detected.',
      'network':     'Network communication error during speech recognition.',
      'aborted':     null
    };
    const errMsg = msgs[e.error];
    if (errMsg) {
      addMsg('ai', `<div class="tag tag-red inline-flex items-center gap-1 bg-cyber-danger/20 text-red-300 px-2 py-0.5 rounded-full text-[10px] mb-2"><i class="ti ti-microphone-off"></i> Voice Error</div><div>${errMsg}</div>`);
    }
  };
}

function toggleVoice() {
  if (!recognition) return;
  if (isListening) { stopListen(); return; }
  try { recognition.start(); } catch(e) { console.error(e); }
}

function stopListen() {
  if (recognition && isListening) recognition.stop();
}

function resetVoiceUI() {
  const vbtn = document.getElementById('vbtn');
  vbtn.className = "voice-btn w-11 h-11 rounded-xl bg-cyber-bg3 border border-cyber-border hover:border-cyber-accent text-cyber-textMuted hover:text-cyber-accent flex items-center justify-center transition-all";
  vbtn.innerHTML = '<i class="ti ti-microphone"></i>';
  
  const vbanner = document.getElementById('vbanner');
  vbanner.classList.remove('flex');
  vbanner.classList.add('hidden');
  
  document.getElementById('iwrap').classList.remove('border-cyber-danger');
  document.getElementById('msg-input').placeholder = 'Type target query or click mic to record...';
  stopVisualizer();
}

// ── UI Helper Utilities ───────────────────────────────────────────────────────
function autoResize(el) {
  el.style.height = '20px';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { 
    e.preventDefault(); 
    handleSend(); 
  }
}

function qi(msg) { 
  document.getElementById('msg-input').value = msg; 
  switchTab('chat');
  handleSend(); 
}

function getActiveTools() {
  return [...document.querySelectorAll('.chip.sel')]
    .map(c => c.textContent.trim());
}

function addMsg(role, html) {
  const chat = document.getElementById('chat');
  const d = document.createElement('div');
  d.className = 'flex gap-4' + (role === 'user' ? ' flex-row-reverse' : '');
  
  const avClass = role === 'user' ? 'bg-cyber-success/15 border-cyber-success/25 text-cyber-success' : 'bg-cyber-accent/15 border-cyber-accent/25 text-cyber-accent';
  const avIcon = role === 'user' ? '<i class="ti ti-user text-sm"></i>' : '<i class="ti ti-shield-lock text-sm"></i>';
  
  const bubbleClass = role === 'user' ? 'bg-cyber-bg3 border border-cyber-border' : 'glass-card border-l-2 border-l-cyber-accent';
  
  d.innerHTML = `
    <div class="w-8 h-8 rounded-full border flex items-center justify-center flex-shrink-0 ${avClass}">
      ${avIcon}
    </div>
    <div class="${bubbleClass} max-w-[80%] p-4 text-sm leading-relaxed shadow-glass">
      ${html}
    </div>
  `;
  
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d.querySelector('.glass-card, .bg-cyber-bg3');
}

function addTyping() {
  const chat = document.getElementById('chat');
  const d = document.createElement('div');
  d.id = 'typing-msg';
  d.className = 'flex gap-4';
  d.innerHTML = `
    <div class="w-8 h-8 rounded-full border border-cyber-accent/25 bg-cyber-accent/15 flex items-center justify-center text-cyber-accent flex-shrink-0">
      <i class="ti ti-shield-lock text-sm"></i>
    </div>
    <div class="glass-card max-w-[80%] p-4 border-l-2 border-l-cyber-accent flex items-center gap-1.5 shadow-glass">
      <div class="flex gap-1 items-center py-1">
        <span class="w-2 h-2 rounded-full bg-cyber-accent animate-bounce" style="animation-delay: 0s"></span>
        <span class="w-2 h-2 rounded-full bg-cyber-accent animate-bounce" style="animation-delay: 0.2s"></span>
        <span class="w-2 h-2 rounded-full bg-cyber-accent animate-bounce" style="animation-delay: 0.4s"></span>
      </div>
    </div>
  `;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
}

function removeTyping() {
  document.getElementById('typing-msg')?.remove();
}

function addToolEvent(text, done = false) {
  const chat = document.getElementById('chat');
  const d = document.createElement('div');
  const borderCol = done ? 'border-cyber-success' : 'border-cyber-accent';
  d.className = `p-3 bg-cyber-bg3/60 border-l-4 ${borderCol} rounded-lg text-xs font-mono text-cyber-textMuted flex items-center gap-2 max-w-[80%] ml-12`;
  d.innerHTML = text;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}

// ── Format Markdown utility ──────────────────────────────────────────────────
function fmt(text) {
  text = text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  text = text.replace(/```(\w*)\n?([\s\S]*?)```/g, (_,lang,code) =>
    `<pre class="codeblock bg-cyber-bg3 border border-cyber-border rounded-lg p-3 my-2 font-mono text-xs overflow-x-auto text-[#a8d0ff] whitespace-pre">${code.trim()}</pre>`);
  text = text.replace(/`([^`]+)`/g,'<code class="font-mono bg-cyber-bg3 px-1 rounded text-cyan-300">$1</code>');
  text = text.replace(/\*\*(.*?)\*\*/g,'<strong class="font-semibold text-white">$1</strong>');
  text = text.replace(/\n/g,'<br>');
  return text;
}

// ── Submit message to SSE orchestrator ─────────────────────────────────────────
async function handleSend(isVoice = false) {
  const msgInput = document.getElementById('msg-input');
  const msg = msgInput.value.trim();
  const sbtn = document.getElementById('sbtn');
  
  if (!msg || sbtn.disabled) return;

  msgInput.value = '';
  msgInput.style.height = '20px';

  // Render User bubble
  const voiceTag = isVoice
    ? `<div class="tag inline-flex items-center gap-1 bg-cyber-success/20 text-cyber-success px-2 py-0.5 rounded-full text-[10px] mb-2"><i class="ti ti-microphone"></i> voice</div><br>`
    : '';
  addMsg('user', voiceTag + msg.replace(/</g,'&lt;'));

  // Save context history
  chatHistory.push({ role: 'user', content: msg });
  if (isVoice) {
    addToVoiceHistory(msg);
  }

  addTyping();
  sbtn.disabled = true;

  try {
    const resp = await fetch(`${API}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: msg,
        mode: currentMode,
        active_tools: getActiveTools(),
        history: chatHistory.slice(-10),
        is_voice: isVoice,
        session_id: sessionId,
      }),
    });

    if (!resp.ok) throw new Error(`HTTP Error Status: ${resp.status}`);

    removeTyping();

    const bubble = addMsg('ai', `
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-semibold text-cyber-accent tracking-wider uppercase font-mono flex items-center gap-1.5">
          <i class="ti ti-cpu"></i> Shell Response
        </span>
        <button class="speak-msg-btn text-cyber-textDim hover:text-cyber-accent transition-colors" title="Read Aloud"><i class="ti ti-volume"></i></button>
      </div>
      <span id="stream-out"></span>
    `);
    const streamOut = bubble.querySelector('#stream-out');
    let fullText = '';

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        try {
          const data = JSON.parse(line.slice(6));

          if (data.type === 'token') {
            fullText += data.content;
            streamOut.innerHTML = fmt(fullText);
            document.getElementById('chat').scrollTop = document.getElementById('chat').scrollHeight;
          }

          if (data.type === 'tool_call') {
            addToolEvent(
              `<i class="ti ti-terminal text-cyber-accent animate-pulse"></i>` +
              `Executing: <strong>${data.tool}</strong> &rarr; <code class="text-cyan-300 font-mono text-[10px] bg-cyber-bg/40 px-1 rounded">${JSON.stringify(data.input)}</code>`
            );
          }

          if (data.type === 'tool_result') {
            addToolEvent(
              `<i class="ti ti-check text-cyber-success"></i>` +
              `Task <strong>${data.tool}</strong> complete. Saved to database.`,
              true
            );
          }

          if (data.type === 'error') {
            streamOut.innerHTML = `<span class="text-cyber-danger">${data.content}</span>`;
          }

          if (data.type === 'done') {
            chatHistory.push({ role: 'assistant', content: fullText });
            if (isTtsEnabled) {
              speakText(fullText);
            }
          }
        } catch(_) {}
      }
    }
  } catch(e) {
    removeTyping();
    addMsg('ai', `
      <div class="tag inline-flex items-center gap-1 bg-cyber-danger/20 text-red-300 px-2 py-0.5 rounded-full text-[10px] mb-2"><i class="ti ti-alert-triangle"></i> connection failed</div>
      <div class="text-xs">
        System offline or FastAPI disconnected. Verify uvicorn is active at <code>${API}</code>.<br>
        Error: <code class="text-red-400 font-mono">${e.message}</code>
      </div>
    `);
  }

  sbtn.disabled = false;
  document.getElementById('chat').scrollTop = document.getElementById('chat').scrollHeight;
  loadTargetsList(); // reload sidebar targets
}

function clearChat() {
  document.getElementById('chat').innerHTML = '';
  chatHistory = [];
  addMsg('ai', `
    <div class="tag inline-flex items-center gap-1 bg-cyber-accent/20 text-cyber-accent px-2 py-0.5 rounded-full text-[10px] mb-2"><i class="ti ti-refresh"></i> Cache Purged</div>
    <div>Session memory reset. What target are we scanning next?</div>
  `);
}

async function loadChatHistory() {
  try {
    const resp = await fetch(`${API}/api/chat/history/${sessionId}`);
    if (resp.ok) {
      const data = await resp.json();
      if (data.history && data.history.length > 0) {
        document.getElementById('chat').innerHTML = '';
        chatHistory = [];
        for (const msg of data.history) {
          const tag = msg.role === 'assistant'
            ? `<div class="flex items-center justify-between mb-2">
                 <span class="text-xs font-semibold text-cyber-accent tracking-wider uppercase font-mono flex items-center gap-1.5"><i class="ti ti-cpu"></i> Shell Response</span>
                 <button class="speak-msg-btn text-cyber-textDim hover:text-cyber-accent transition-colors" title="Read Aloud"><i class="ti ti-volume"></i></button>
               </div>`
            : '';
          addMsg(msg.role, tag + fmt(msg.content));
          chatHistory.push({ role: msg.role, content: msg.content });
        }
      }
    }
  } catch (e) {
    console.error("Failed to load chat history:", e);
  }
}

// ── Panel 2: Target Metrics Dashboard (Chart.js implementation) ─────────────
async function loadDashboardData() {
  try {
    // 1. Fetch data
    const targetResp = await fetch(`${API}/api/targets`);
    const historyResp = await fetch(`${API}/api/recon/history`);
    
    if (!targetResp.ok || !historyResp.ok) return;
    
    const targetData = await targetResp.json();
    const historyData = await historyResp.json();
    
    const targets = targetData.targets || [];
    const scans = historyData.scans || [];
    
    // 2. Metrics summary
    document.getElementById('dashboard-targets-count').textContent = targets.length;
    
    let totalSubs = 0;
    let totalPorts = 0;
    let totalVulns = 0;
    
    let criticalCount = 0;
    let highCount = 0;
    let mediumCount = 0;
    let lowCount = 0;
    
    const vulnMatrixRows = [];
    
    targets.forEach(t => {
      totalSubs += (t.subdomains || []).length;
      totalPorts += (t.open_ports || []).length;
      totalVulns += (t.vulnerabilities || []).length;
      
      (t.vulnerabilities || []).forEach(v => {
        const severity = (v.severity || 'medium').toLowerCase();
        if (severity === 'critical') criticalCount++;
        else if (severity === 'high') highCount++;
        else if (severity === 'medium') mediumCount++;
        else lowCount++;
        
        vulnMatrixRows.push(`
          <tr class="border-b border-cyber-border hover:bg-cyber-bg3/30 transition-colors">
            <td class="py-3 px-4 font-mono font-semibold text-cyber-accent">${t.target}</td>
            <td class="py-3 px-4 font-mono">${v.type}</td>
            <td class="py-3 px-4">
              <span class="px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                severity === 'critical' ? 'bg-red-500/20 text-red-400' :
                severity === 'high' ? 'bg-orange-500/20 text-orange-400' :
                severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                'bg-blue-500/20 text-blue-400'
              }">${severity}</span>
            </td>
            <td class="py-3 px-4 truncate max-w-xs font-mono" title="${v.details}">${v.details}</td>
            <td class="py-3 px-4 text-cyber-textMuted uppercase font-mono text-[10px]">${v.source}</td>
          </tr>
        `);
      });
    });
    
    document.getElementById('dashboard-subdomains-count').textContent = totalSubs;
    document.getElementById('dashboard-ports-count').textContent = totalPorts;
    document.getElementById('dashboard-vulns-count').textContent = totalVulns;
    
    // Populate vuln table
    const matrixContainer = document.getElementById('vuln-matrix-rows');
    if (vulnMatrixRows.length > 0) {
      matrixContainer.innerHTML = vulnMatrixRows.join('');
    } else {
      matrixContainer.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-cyber-textDim">No vulnerabilities detected across targets.</td></tr>`;
    }
    
    // 3. Render Chart 1: Vulnerability Severity Doughnut
    if (severityChartInstance) severityChartInstance.destroy();
    const severityCtx = document.getElementById('vulnSeverityChart').getContext('2d');
    severityChartInstance = new Chart(severityCtx, {
      type: 'doughnut',
      data: {
        labels: ['Critical', 'High', 'Medium', 'Low'],
        datasets: [{
          data: [criticalCount, highCount, mediumCount, lowCount],
          backgroundColor: ['#ef4444', '#f97316', '#eab308', '#3b82f6'],
          borderColor: '#0b0b14',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#9090a8', font: { family: 'Outfit' } }
          }
        }
      }
    });

    // 4. Render Chart 2: Target Scans Count Bar Chart
    const targetScanCounts = {};
    scans.forEach(s => {
      if (s.target) {
        targetScanCounts[s.target] = (targetScanCounts[s.target] || 0) + 1;
      }
    });
    
    const targetLabels = Object.keys(targetScanCounts);
    const scanCounts = Object.values(targetScanCounts);
    
    if (targetScansChartInstance) targetScansChartInstance.destroy();
    const scansCtx = document.getElementById('targetScansChart').getContext('2d');
    targetScansChartInstance = new Chart(scansCtx, {
      type: 'bar',
      data: {
        labels: targetLabels,
        datasets: [{
          label: 'Scans Dispatched',
          data: scanCounts,
          backgroundColor: 'rgba(127, 119, 221, 0.45)',
          borderColor: '#7f77dd',
          borderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.03)' }, ticks: { color: '#9090a8', font: { family: 'JetBrains Mono', size: 10 } } },
          y: { grid: { color: 'rgba(255,255,255,0.03)' }, ticks: { color: '#9090a8', stepSize: 1 } }
        },
        plugins: {
          legend: { display: false }
        }
      }
    });
  } catch (e) {
    console.error("Dashboard error loading data:", e);
  }
}

// ── Panel 3: Target Intelligence Profiles & D3 Graph ──────────────────────────
async function loadTargetsPage() {
  try {
    const resp = await fetch(`${API}/api/targets`);
    if (!resp.ok) return;
    const data = await resp.json();
    const list = document.getElementById('targets-sidebar-list');
    list.innerHTML = '';
    
    if (data.targets.length === 0) {
      list.innerHTML = `<div class="text-xs text-cyber-textDim p-3 text-center">No targets discovered.</div>`;
      return;
    }
    
    data.targets.forEach(t => {
      const btn = document.createElement('button');
      btn.className = "w-full text-left px-3 py-2 rounded-lg text-xs font-mono font-semibold transition-all hover:bg-cyber-bg3 text-cyber-textMuted hover:text-cyber-text flex items-center justify-between";
      btn.innerHTML = `
        <span><i class="ti ti-target text-cyber-accent mr-2"></i>${t.target}</span>
        <span class="text-[9px] bg-cyber-bg/60 border border-cyber-border text-cyber-textDim px-1.5 py-0.5 rounded">${(t.subdomains || []).length} subs</span>
      `;
      btn.onclick = () => selectTarget(t.target);
      list.appendChild(btn);
    });
  } catch (e) {
    console.error("Targets page sidebar loading error:", e);
  }
}

async function selectTarget(targetName) {
  const detailsArea = document.getElementById('target-details-area');
  
  // Renders Loading State
  detailsArea.innerHTML = `
    <div class="h-full flex items-center justify-center">
      <div class="flex items-center gap-2 font-mono text-xs text-cyber-accent">
        <i class="ti ti-loader animate-spin text-base"></i> Aggregating Asset Intelligence...
      </div>
    </div>
  `;
  
  try {
    const targetResp = await fetch(`${API}/api/targets`);
    const historyResp = await fetch(`${API}/api/recon/history`);
    
    if (!targetResp.ok || !historyResp.ok) return;
    const tData = await targetResp.json();
    const hData = await historyResp.json();
    
    const profile = tData.targets.find(t => t.target === targetName);
    if (!profile) return;
    
    const targetScans = hData.scans
      .filter(s => s.target === targetName)
      .sort((a,b) => new Date(b.started_at) - new Date(a.started_at));
      
    // Layout Structure for details view
    detailsArea.innerHTML = `
      <div class="space-y-6">
        
        <!-- Header Info Card -->
        <div class="glass-card p-5 border-l-4 border-l-cyber-accent shadow-glass">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-bold text-cyber-text font-mono">${profile.target}</h2>
            <span class="text-[10px] text-cyber-textDim font-mono">Last Scanned: ${profile.last_scanned_at ? new Date(profile.last_scanned_at).toLocaleString() : 'N/A'}</span>
          </div>
          
          <!-- WHOIS mini profile -->
          <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-4 border-t border-cyber-border text-xs">
            <div>
              <div class="text-cyber-textDim font-semibold">Registrar</div>
              <div class="text-cyber-textMuted mt-1 font-mono">${profile.whois_info?.registrar || 'N/A'}</div>
            </div>
            <div>
              <div class="text-cyber-textDim font-semibold">Organization</div>
              <div class="text-cyber-textMuted mt-1 font-mono">${profile.whois_info?.org || 'N/A'}</div>
            </div>
            <div>
              <div class="text-cyber-textDim font-semibold">Country</div>
              <div class="text-cyber-textMuted mt-1 font-mono">${profile.whois_info?.country || 'N/A'}</div>
            </div>
            <div>
              <div class="text-cyber-textDim font-semibold">Name Servers</div>
              <div class="text-cyber-textMuted mt-1 font-mono truncate" title="${(profile.whois_info?.name_servers || []).join(', ')}">
                ${(profile.whois_info?.name_servers || []).join(', ') || 'N/A'}
              </div>
            </div>
          </div>
        </div>

        <!-- D3 Visual Topology Map -->
        <div class="glass-card p-5 flex flex-col">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-cyber-textMuted mb-4">Attack Surface Topology Graph</h3>
          <div id="d3-topology-container" class="relative w-full h-[350px] bg-cyber-bg2/40 border border-cyber-border rounded-xl overflow-hidden flex items-center justify-center shadow-inner">
            <!-- D3 graph renders here -->
          </div>
        </div>

        <!-- Inventory breakdown tables -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <!-- Subdomains List -->
          <div class="glass-card p-5 flex flex-col h-80">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-cyber-textMuted mb-3">Discovered Subdomains (${(profile.subdomains || []).length})</h3>
            <div class="flex-1 overflow-y-auto space-y-1.5 pr-2 font-mono text-xs text-cyber-textMuted">
              ${(profile.subdomains || []).map(s => `
                <div class="p-2 bg-cyber-bg3 border border-cyber-border rounded hover:border-cyber-accent/40 transition-colors">${s}</div>
              `).join('') || '<div class="text-cyber-textDim text-center p-6">No subdomains discovered.</div>'}
            </div>
          </div>

          <!-- Open Ports List -->
          <div class="glass-card p-5 flex flex-col h-80">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-cyber-textMuted mb-3">Port Mapping (${(profile.open_ports || []).length})</h3>
            <div class="flex-1 overflow-y-auto pr-2">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b border-cyber-border text-cyber-textDim font-mono">
                    <th class="py-2">Port</th>
                    <th class="py-2">Protocol</th>
                    <th class="py-2">Service</th>
                  </tr>
                </thead>
                <tbody class="font-mono text-cyber-textMuted">
                  ${(profile.open_ports || []).map(p => `
                    <tr class="border-b border-cyber-border/40">
                      <td class="py-2 text-cyber-accent font-semibold">${p}</td>
                      <td class="py-2">TCP</td>
                      <td class="py-2">Active</td>
                    </tr>
                  `).join('') || '<tr><td colspan="3" class="py-6 text-center text-cyber-textDim">No open ports identified.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        <!-- Scans Chronological Timeline -->
        <div class="glass-card p-5">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-cyber-textMuted mb-4">Historical Scanning Timeline</h3>
          <div class="relative border-l-2 border-cyber-border pl-6 ml-2 space-y-5">
            ${targetScans.map(s => {
              const start = new Date(s.started_at);
              return `
                <div class="relative">
                  <!-- timeline dot -->
                  <div class="absolute -left-[31px] top-1.5 w-2 h-2 rounded-full bg-cyber-accent ring-4 ring-cyber-bg"></div>
                  <div>
                    <span class="text-[10px] text-cyber-textDim font-mono">${start.toLocaleString()}</span>
                    <h4 class="text-xs font-bold text-cyber-text mt-0.5 font-mono uppercase">${s.scan_type} Scanning Log</h4>
                    <div class="text-[11px] text-cyber-textMuted mt-1 bg-cyber-bg3/40 p-2.5 rounded border border-cyber-border/60 max-h-40 overflow-y-auto font-mono">
                      ${JSON.stringify(s.result, null, 2)}
                    </div>
                  </div>
                </div>
              `;
            }).join('') || '<div class="text-cyber-textDim text-center p-4">No scan sessions recorded.</div>'}
          </div>
        </div>

      </div>
    `;

    // ── Render D3 topology ──
    renderD3Topology("d3-topology-container", profile);

  } catch (e) {
    console.error("Targets details loading error:", e);
  }
}

function renderD3Topology(containerId, profile) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  
  const width = container.clientWidth || 600;
  const height = 350;
  
  const svg = d3.select(`#${containerId}`)
    .append("svg")
    .attr("width", "100%")
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("background", "transparent");
    
  const g = svg.append("g");
  
  // Set up SVG zoom handler
  svg.call(d3.zoom().on("zoom", (event) => {
    g.attr("transform", event.transform);
  }));
  
  // Compile Nodes & Links
  const nodes = [{ id: profile.target, group: "root", val: 16, color: "#7f77dd" }];
  const links = [];
  
  // Add subdomain nodes
  (profile.subdomains || []).forEach(sub => {
    nodes.push({ id: sub, group: "subdomain", val: 10, color: "#1d9e75" });
    links.push({ source: profile.target, target: sub });
  });
  
  // Add port nodes
  (profile.open_ports || []).forEach(port => {
    const portId = `Port-${port}`;
    nodes.push({ id: portId, group: "port", val: 7, color: "#2d8cf0" });
    links.push({ source: profile.target, target: portId });
  });

  // Add vulnerability nodes
  (profile.vulnerabilities || []).forEach((vuln, i) => {
    const vulnId = `Vuln-${i}`;
    nodes.push({ id: vulnId, label: vuln.type, group: "vuln", val: 7, color: "#e24b4a" });
    links.push({ source: profile.target, target: vulnId });
  });

  const simulation = d3.forceSimulation(nodes)
    .force("link", d3.forceLink(links).id(d => d.id).distance(75))
    .force("charge", d3.forceManyBody().strength(-150))
    .force("center", d3.forceCenter(width / 2, height / 2));
    
  const link = g.append("g")
    .selectAll("line")
    .data(links)
    .join("line")
    .attr("class", "d3-link");
    
  const node = g.append("g")
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("class", "d3-node")
    .attr("r", d => d.val)
    .attr("fill", d => d.color)
    .call(d3.drag()
      .on("start", (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on("drag", (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on("end", (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      })
    );
    
  node.append("title")
    .text(d => d.label || d.id);
    
  const text = g.append("g")
    .selectAll("text")
    .data(nodes)
    .join("text")
    .attr("class", "d3-text")
    .attr("dx", d => d.val + 4)
    .attr("dy", 3.5)
    .text(d => d.label || d.id);
    
  simulation.on("tick", () => {
    link
      .attr("x1", d => d.source.x)
      .attr("y1", d => d.source.y)
      .attr("x2", d => d.target.x)
      .attr("y2", d => d.target.y);
      
    node
      .attr("cx", d => d.x)
      .attr("cy", d => d.y);
      
    text
      .attr("x", d => d.x)
      .attr("y", d => d.y);
  });
}

// ── Panel 4: Schedules & Reports (APScheduler + Celery + API narrative) ──────
async function loadAutomationPage() {
  loadSchedulesList();
  loadReportsList();
}

async function loadSchedulesList() {
  try {
    const resp = await fetch(`${API}/api/schedule`);
    if (!resp.ok) return;
    const data = await resp.json();
    const container = document.getElementById('active-schedules-list');
    container.innerHTML = '';
    
    if (data.schedules.length === 0) {
      container.innerHTML = `<div class="text-xs text-cyber-textDim p-4 text-center">No active schedules configured.</div>`;
      return;
    }
    
    data.schedules.forEach(s => {
      const row = document.createElement('div');
      row.className = "p-3 bg-cyber-bg3 border border-cyber-border rounded-xl flex items-center justify-between shadow-sm";
      row.innerHTML = `
        <div>
          <div class="font-mono text-xs font-bold text-cyber-text">${s.target}</div>
          <div class="text-[10px] text-cyber-textMuted mt-0.5">
            Type: <span class="text-cyber-accent font-semibold">${s.scan_type}</span> &middot; Interval: <span class="text-cyber-success font-semibold">${s.frequency}</span>
          </div>
        </div>
        <button onclick="deleteSchedule(${s.id})" class="text-cyber-textDim hover:text-cyber-danger p-1 text-base transition-colors" title="Delete Schedule">
          <i class="ti ti-trash"></i>
        </button>
      `;
      container.appendChild(row);
    });
  } catch (e) {
    console.error("Failed to load schedules:", e);
  }
}

async function createSchedule() {
  const target = document.getElementById('sched-target').value.trim();
  const scanType = document.getElementById('sched-type').value;
  const freq = document.getElementById('sched-freq').value;
  
  if (!target) {
    alert("Please enter a valid target domain or IP.");
    return;
  }
  
  try {
    const resp = await fetch(`${API}/api/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: target, scan_type: scanType, frequency: freq })
    });
    
    if (resp.ok) {
      document.getElementById('sched-target').value = '';
      loadSchedulesList();
    } else {
      const err = await resp.json();
      alert(`Schedule configuration failed: ${err.detail || 'Generic API Error'}`);
    }
  } catch (e) {
    alert(`Connection error: ${e.message}`);
  }
}

async function deleteSchedule(id) {
  if (!confirm("Are you sure you want to stop and delete this scheduled task?")) return;
  try {
    const resp = await fetch(`${API}/api/schedule/${id}`, { method: 'DELETE' });
    if (resp.ok) {
      loadSchedulesList();
    }
  } catch (e) {
    console.error(e);
  }
}

async function loadReportsList() {
  try {
    const resp = await fetch(`${API}/api/recon/history`);
    if (!resp.ok) return;
    const data = await resp.json();
    const container = document.getElementById('reports-list-container');
    container.innerHTML = '';
    
    const completedScans = (data.scans || []).filter(s => s.status === 'done');
    
    if (completedScans.length === 0) {
      container.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-cyber-textDim">No completed scanning sessions available.</td></tr>`;
      return;
    }
    
    completedScans.forEach(s => {
      const tr = document.createElement('tr');
      tr.className = "border-b border-cyber-border hover:bg-cyber-bg3/30 transition-colors";
      
      const timeStr = new Date(s.started_at).toLocaleString();
      
      tr.innerHTML = `
        <td class="py-3 px-4 font-mono font-semibold text-cyber-text">${s.target}</td>
        <td class="py-3 px-4 text-cyber-textMuted font-mono text-[11px]">${timeStr}</td>
        <td class="py-3 px-4 text-cyber-accent uppercase font-mono text-[10px]">${s.scan_type}</td>
        <td class="py-3 px-4"><span class="px-1.5 py-0.5 bg-cyber-success/15 border border-cyber-success/30 text-cyber-success rounded text-[10px] uppercase font-mono">DONE</span></td>
        <td class="py-3 px-4 text-right">
          <div class="inline-flex gap-2">
            <a href="${API}/api/export/markdown/${s.scan_id}" class="text-[11px] border border-cyber-success text-cyber-success hover:bg-cyber-success/10 px-2 py-1 rounded font-semibold flex items-center gap-1 transition-colors" download>
              <i class="ti ti-download"></i> Report
            </a>
            <button onclick="triggerAINarrative(${s.scan_id})" class="text-[11px] border border-cyber-accent text-cyber-accent hover:bg-cyber-accent/10 px-2 py-1 rounded font-semibold flex items-center gap-1 transition-colors">
              <i class="ti ti-sparkles"></i> AI Narrative
            </button>
          </div>
        </td>
      `;
      container.appendChild(tr);
    });
  } catch (e) {
    console.error("Error loading reports list:", e);
  }
}

async function triggerAINarrative(scanId) {
  addTyping();
  switchTab('chat');
  
  try {
    const resp = await fetch(`${API}/api/export/narrative/${scanId}`);
    removeTyping();
    if (resp.ok) {
      const data = await resp.json();
      addMsg('ai', `
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs font-semibold text-cyber-accent tracking-wider uppercase font-mono flex items-center gap-1.5">
            <i class="ti ti-sparkles"></i> AI Narrative Report
          </span>
          <button class="speak-msg-btn text-cyber-textDim hover:text-cyber-accent transition-colors" title="Read Aloud"><i class="ti ti-volume"></i></button>
        </div>
        ${fmt(data.narrative)}
      `);
      speakText(data.narrative);
    } else {
      addMsg('ai', `<div class="tag bg-cyber-danger/20 text-red-300 px-2 py-0.5 rounded text-[10px] mb-2 uppercase font-mono">Error</div>Failed to compile narrative details.`);
    }
  } catch (e) {
    removeTyping();
    addMsg('ai', `<div class="tag bg-cyber-danger/20 text-red-300 px-2 py-0.5 rounded text-[10px] mb-2 uppercase font-mono">Error</div>Exception occurred: ${e.message}`);
  }
}

// ── Voice Command Log History ──────────────────────────────────────────────────
function loadVoiceHistory() {
  try {
    const saved = localStorage.getItem('cybersec_voice_history');
    voiceHistory = saved ? JSON.parse(saved) : [];
  } catch (e) {
    voiceHistory = [];
  }
  renderVoiceHistory();
}

function addToVoiceHistory(cmd) {
  const cleanCmd = cmd.trim();
  if (!cleanCmd) return;
  
  voiceHistory = voiceHistory.filter(c => c.toLowerCase() !== cleanCmd.toLowerCase());
  voiceHistory.unshift(cleanCmd);
  
  if (voiceHistory.length > 8) {
    voiceHistory.pop();
  }
  
  localStorage.setItem('cybersec_voice_history', JSON.stringify(voiceHistory));
  renderVoiceHistory();
}

function renderVoiceHistory() {
  const list = document.getElementById('voice-history-list');
  if (!list) return;
  list.innerHTML = '';
  
  if (voiceHistory.length === 0) {
    list.innerHTML = `<div class="p-2 bg-cyber-bg3/30 rounded border border-cyber-border/40 text-[11px]">No voice commands logs.</div>`;
    return;
  }
  
  voiceHistory.forEach(cmd => {
    const d = document.createElement('div');
    d.className = "flex items-center justify-between gap-1 p-1 bg-cyber-bg3/40 border border-cyber-border/30 rounded text-[10px] hover:border-cyber-accent/40 group transition-all";
    d.innerHTML = `
      <span class="truncate cursor-pointer hover:text-cyber-accent select-none" title="Click to fill command" onclick="fillInput('${cmd.replace(/'/g, "\\'")}')">
        <i class="ti ti-microphone text-[10px] text-cyber-textMuted mr-1.5"></i>${cmd}
      </span>
      <button onclick="qi('${cmd.replace(/'/g, "\\'")}')" class="text-cyber-textDim hover:text-cyber-accent opacity-0 group-hover:opacity-100 transition-opacity p-0.5" title="Run Command">
        <i class="ti ti-player-play text-[9px]"></i>
      </button>
    `;
    list.appendChild(d);
  });
}

function fillInput(cmd) {
  const msgInput = document.getElementById('msg-input');
  msgInput.value = cmd;
  autoResize(msgInput);
  msgInput.focus();
}

// ── Global Event Bindings & Listeners ──────────────────────────────────────────
// Click delegation for manual speech bubbles trigger
document.addEventListener('click', (e) => {
  const speakBtn = e.target.closest('.speak-msg-btn');
  if (speakBtn) {
    const bubble = speakBtn.closest('.bubble, .glass-card, .bg-cyber-bg3');
    const contentEl = bubble.querySelector('#stream-out') || bubble.querySelector('#greeting-text') || bubble;
    const textToSpeak = contentEl.innerText || contentEl.textContent;
    speakTextForce(textToSpeak, speakBtn);
  }
});

// Push-to-Talk spacebar handlers
window.addEventListener('keydown', (e) => {
  if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') {
    return;
  }
  if (e.code === 'Space' || e.key === ' ') {
    e.preventDefault();
    if (!isSpacePressed && recognition && !isListening) {
      isSpacePressed = true;
      try {
        recognition.start();
      } catch (err) {
        console.error("PTT Start fail:", err);
      }
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.key === ' ') {
    if (isSpacePressed) {
      isSpacePressed = false;
      stopListen();
    }
  }
});

// Sidebar targets list updater
async function loadTargetsList() {
  loadTargetsPage();
}

// ── Bug Bounty Triage Workspace Logic ─────────────────────────────────────────

async function loadBountyPage() {
  loadSubmissionsLedger();
  populateTriageVulnerabilities();
  loadRiskPrioritization();
  loadApiKeys();
}

async function populateTriageVulnerabilities() {
  try {
    const resp = await fetch(`${API}/api/targets`);
    if (!resp.ok) return;
    const data = await resp.json();
    const select = document.getElementById('triage-vuln-select');
    select.innerHTML = '<option value="">-- Select Discovered Vulnerability --</option>';
    
    let count = 0;
    (data.targets || []).forEach(t => {
      (t.vulnerabilities || []).forEach(v => {
        count++;
        const option = document.createElement('option');
        // Store vulnerability data as stringified JSON in value
        const vulnObj = {
          target: t.target,
          type: v.type,
          severity: v.severity,
          details: v.details,
          source: v.source
        };
        option.value = JSON.stringify(vulnObj);
        option.textContent = `[${v.severity.toUpperCase()}] ${t.target} - ${v.type}`;
        select.appendChild(option);
      });
    });
  } catch (e) {
    console.error("Failed to populate vulnerabilities dropdown:", e);
  }
}

async function checkTargetScope() {
  const inputEl = document.getElementById('scope-target-input');
  const display = document.getElementById('scope-result-display');
  const target = inputEl.value.trim();
  
  if (!target) {
    alert("Please enter a target domain/IP to validate.");
    return;
  }
  
  display.classList.remove('hidden');
  display.className = "p-3.5 rounded-xl border font-mono text-xs flex flex-col gap-1 text-cyber-textMuted bg-cyber-bg3 border-cyber-border";
  display.innerHTML = `<span><i class="ti ti-loader animate-spin mr-1"></i> Running scope boundary check...</span>`;
  
  try {
    const resp = await fetch(`${API}/api/bounty/scope-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: target })
    });
    
    if (resp.ok) {
      const data = await resp.json();
      if (data.is_in_scope) {
        display.className = "p-3.5 rounded-xl border border-cyber-success/40 bg-cyber-success/10 text-cyber-success shadow-neonGreen flex flex-col gap-1 font-mono text-xs";
        display.innerHTML = `
          <div class="font-bold flex items-center gap-1.5"><i class="ti ti-shield-check text-sm animate-pulse"></i> IN SCOPE BOUNDARY</div>
          <div class="text-[10px] text-green-300/80 mt-1">Matched Pattern: <code>${data.matching_pattern}</code></div>
          <div class="text-[10px] text-green-300/80">Program: <strong>${data.program_name}</strong></div>
          <div class="text-[10px] text-green-300/60 mt-1">${data.details || ''}</div>
        `;
      } else if (data.is_out_scope) {
        display.className = "p-3.5 rounded-xl border border-cyber-danger/40 bg-cyber-danger/10 text-cyber-danger shadow-neonRed flex flex-col gap-1 font-mono text-xs";
        display.innerHTML = `
          <div class="font-bold flex items-center gap-1.5"><i class="ti ti-shield-x text-sm"></i> OUT OF SCOPE / EXCLUDED</div>
          <div class="text-[10px] text-red-300/80 mt-1">Matched Exclude Rule: <code>${data.matching_pattern}</code></div>
          <div class="text-[10px] text-red-300/80">Program: <strong>${data.program_name}</strong></div>
          <div class="text-[10px] text-red-300/60 mt-1">${data.details || ''}</div>
        `;
      } else {
        display.className = "p-3.5 rounded-xl border border-cyber-border bg-cyber-bg3 text-cyber-textMuted flex flex-col gap-1 font-mono text-xs";
        display.innerHTML = `
          <div class="font-bold flex items-center gap-1.5"><i class="ti ti-help text-sm"></i> UNKNOWN TARGET</div>
          <div class="text-[10px] text-cyber-textDim mt-1">Details: ${data.details}</div>
        `;
      }
    } else {
      display.innerHTML = `<span class="text-cyber-danger">Scope checker returned HTTP error code: ${resp.status}</span>`;
    }
  } catch (e) {
    display.innerHTML = `<span class="text-cyber-danger">Check failed: ${e.message}</span>`;
  }
}

async function calculateSubScore() {
  const vectorInput = document.getElementById('sub-vector');
  const scoreInput = document.getElementById('sub-score');
  const severitySelect = document.getElementById('sub-severity');
  const vector = vectorInput.value.trim();
  
  if (vector.length < 12) return;
  
  try {
    const resp = await fetch(`${API}/api/bounty/cvss-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vector: vector })
    });
    
    if (resp.ok) {
      const data = await resp.json();
      scoreInput.value = data.score.toFixed(1);
      severitySelect.value = data.severity.toLowerCase();
    }
  } catch (e) {
    console.error("Failed to calculate CVSS score dynamically:", e);
  }
}

async function logBugSubmission() {
  const program = document.getElementById('sub-program').value.trim();
  const target = document.getElementById('sub-target').value.trim();
  const title = document.getElementById('sub-title').value.trim();
  const severity = document.getElementById('sub-severity').value;
  const vector = document.getElementById('sub-vector').value.trim();
  const score = document.getElementById('sub-score').value.trim();
  const bounty = document.getElementById('sub-bounty').value.trim();
  const reportText = document.getElementById('bounty-report-textarea').value;

  if (!program || !target || !title) {
    alert("Please fill in the Program Name, Target Asset, and Vulnerability Title.");
    return;
  }

  try {
    const resp = await fetch(`${API}/api/bounty/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        program_name: program,
        target: target,
        title: title,
        severity: severity,
        cvss_score: score || null,
        cvss_vector: vector || null,
        report_markdown: reportText || null,
        bounty_amount: parseInt(bounty) || 0
      })
    });

    if (resp.ok) {
      // Clear inputs
      document.getElementById('sub-program').value = '';
      document.getElementById('sub-target').value = '';
      document.getElementById('sub-title').value = '';
      document.getElementById('sub-vector').value = '';
      document.getElementById('sub-score').value = '';
      document.getElementById('sub-bounty').value = '';
      
      loadSubmissionsLedger();
    } else {
      const err = await resp.json();
      alert(`Failed to save: ${err.detail || 'API Error'}`);
    }
  } catch (e) {
    alert(`Request error: ${e.message}`);
  }
}

async function loadSubmissionsLedger() {
  try {
    const resp = await fetch(`${API}/api/bounty/submissions`);
    if (!resp.ok) return;
    const data = await resp.json();
    const ledger = document.getElementById('bounty-submissions-ledger');
    ledger.innerHTML = '';
    
    const subs = data.submissions || [];
    if (subs.length === 0) {
      ledger.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-cyber-textDim">No submissions logged yet.</td></tr>`;
      return;
    }
    
    subs.forEach(s => {
      const tr = document.createElement('tr');
      tr.className = "border-b border-cyber-border hover:bg-cyber-bg3/30 transition-colors";
      
      const sevClass = s.severity === 'critical' ? 'bg-red-500/20 text-red-400' :
                        s.severity === 'high' ? 'bg-orange-500/20 text-orange-400' :
                        s.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                        'bg-blue-500/20 text-blue-400';
                        
      const statusClass = s.status === 'draft' ? 'border-cyber-textDim text-cyber-textDim bg-cyber-bg/20' :
                          s.status === 'submitted' ? 'border-cyber-info text-cyber-info bg-cyber-info/10' :
                          s.status === 'triaged' ? 'border-cyber-warn text-cyber-warn bg-cyber-warn/10' :
                          s.status === 'bounty_paid' ? 'border-cyber-success text-cyber-success bg-cyber-success/15 font-semibold' :
                          'border-red-500/50 text-red-400 bg-red-950/20';

      tr.innerHTML = `
        <td class="py-3 px-4 font-mono font-semibold text-cyber-accent">${s.program_name}</td>
        <td class="py-3 px-4 font-mono">${s.target}</td>
        <td class="py-3 px-4 font-semibold truncate max-w-xs" title="${s.title}">${s.title}</td>
        <td class="py-3 px-4 font-mono text-cyber-textMuted">${s.cvss_score || 'N/A'}</td>
        <td class="py-3 px-4">
          <select onchange="updateSubmissionStatus(${s.id}, this.value)" class="bg-cyber-bg border border-cyber-border rounded px-1.5 py-0.5 text-[10px] outline-none">
            <option value="draft" ${s.status === 'draft' ? 'selected' : ''}>DRAFT</option>
            <option value="submitted" ${s.status === 'submitted' ? 'selected' : ''}>SUBMITTED</option>
            <option value="triaged" ${s.status === 'triaged' ? 'selected' : ''}>TRIAGED</option>
            <option value="bounty_paid" ${s.status === 'bounty_paid' ? 'selected' : ''}>PAID</option>
            <option value="resolved" ${s.status === 'resolved' ? 'selected' : ''}>RESOLVED</option>
            <option value="duplicate" ${s.status === 'duplicate' ? 'selected' : ''}>DUPLICATE</option>
            <option value="informative" ${s.status === 'informative' ? 'selected' : ''}>INFO</option>
            <option value="na" ${s.status === 'na' ? 'selected' : ''}>N/A</option>
          </select>
        </td>
        <td class="py-3 px-4 font-mono font-semibold text-cyber-success">$${s.bounty_amount}</td>
        <td class="py-3 px-4 text-right">
          <div class="inline-flex gap-2">
            <button onclick="promptBountyPayout(${s.id}, ${s.bounty_amount})" class="text-[10px] text-cyber-success border border-cyber-success hover:bg-cyber-success/10 px-1.5 py-0.5 rounded transition-all">Reward</button>
            <button onclick="deleteSubmissionRecord(${s.id})" class="text-cyber-textDim hover:text-cyber-danger p-0.5" title="Delete Log"><i class="ti ti-trash"></i></button>
          </div>
        </td>
      `;
      ledger.appendChild(tr);
    });
  } catch (e) {
    console.error("Error loading submissions: ", e);
  }
}

async function updateSubmissionStatus(id, newStatus) {
  try {
    const resp = await fetch(`${API}/api/bounty/submissions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    if (resp.ok) {
      loadSubmissionsLedger();
    }
  } catch (e) {
    console.error(e);
  }
}

async function promptBountyPayout(id, currentBounty) {
  const bountyVal = prompt("Enter bounty amount awarded ($):", currentBounty);
  if (bountyVal === null) return; // cancel
  
  const amount = parseInt(bountyVal) || 0;
  try {
    const resp = await fetch(`${API}/api/bounty/submissions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'bounty_paid', bounty_amount: amount })
    });
    if (resp.ok) {
      loadSubmissionsLedger();
    }
  } catch (e) {
    console.error(e);
  }
}

async function deleteSubmissionRecord(id) {
  if (!confirm("Are you sure you want to delete this bug submission record?")) return;
  try {
    const resp = await fetch(`${API}/api/bounty/submissions/${id}`, {
      method: 'DELETE'
    });
    if (resp.ok) {
      loadSubmissionsLedger();
    }
  } catch (e) {
    console.error(e);
  }
}

async function compileH1Report() {
  const select = document.getElementById('triage-vuln-select');
  const textarea = document.getElementById('bounty-report-textarea');
  const val = select.value;
  
  if (!val) {
    alert("Please select a vulnerability from the dropdown first.");
    return;
  }
  
  const vuln = JSON.parse(val);
  textarea.value = "🤖 Compiling submission details using Cerebras LLM. This takes a moment...";
  
  try {
    // Check scope first to determine the matching program name
    const scopeResp = await fetch(`${API}/api/bounty/scope-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: vuln.target })
    });
    
    let programName = "Private VRP";
    if (scopeResp.ok) {
      const scopeData = await scopeResp.json();
      if (scopeData.program_name) {
        programName = scopeData.program_name;
      }
    }

    const reportResp = await fetch(`${API}/api/bounty/write-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: vuln.target,
        program_name: programName,
        finding_type: vuln.type,
        severity: vuln.severity,
        details: vuln.details
      })
    });
    
    if (reportResp.ok) {
      const reportData = await reportResp.json();
      textarea.value = reportData.report_markdown;
    } else {
      textarea.value = `❌ Failed to generate report. API Status Code: ${reportResp.status}`;
    }
  } catch (e) {
    textarea.value = `❌ Error dispatching request: ${e.message}`;
  }
}

function copyBountyReport() {
  const textarea = document.getElementById('bounty-report-textarea');
  if (!textarea.value) return;
  textarea.select();
  document.execCommand('copy');
  
  const banner = document.createElement('div');
  banner.className = "fixed bottom-5 right-5 px-4 py-2.5 bg-cyber-success text-white text-xs font-semibold rounded-lg shadow-neonGreen z-50 transition-all";
  banner.textContent = "Report copied to clipboard!";
  document.body.appendChild(banner);
  setTimeout(() => banner.remove(), 2500);
}

function autofillSubmissionForm() {
  const select = document.getElementById('triage-vuln-select');
  const val = select.value;
  
  if (!val) {
    alert("Please select a vulnerability from the dropdown first.");
    return;
  }
  
  const vuln = JSON.parse(val);
  
  document.getElementById('sub-target').value = vuln.target;
  document.getElementById('sub-title').value = `${vuln.type} on ${vuln.target}`;
  document.getElementById('sub-severity').value = vuln.severity.toLowerCase();
  
  // Try checking scope to prefill program name
  fetch(`${API}/api/bounty/scope-check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target: vuln.target })
  }).then(resp => {
    if (resp.ok) {
      return resp.json();
    }
  }).then(data => {
    if (data && data.program_name) {
      document.getElementById('sub-program').value = data.program_name;
    } else {
      document.getElementById('sub-program').value = 'Private VRP';
    }
  }).catch(() => {
    document.getElementById('sub-program').value = 'Private VRP';
  });
}

// --- Custom Script Generation & Structured Risk Prioritization ---

async function generateCustomScript() {
  const taskInput = document.getElementById('script-task-input');
  const langSelect = document.getElementById('script-lang-select');
  const container = document.getElementById('script-result-container');
  const textarea = document.getElementById('script-output-textarea');
  
  const task = taskInput.value.trim();
  const language = langSelect.value;
  
  if (!task) {
    alert("Please enter a script task description.");
    return;
  }
  
  container.classList.remove('hidden');
  textarea.value = "🤖 Contacting Cerebras AI and compiling custom code templates... Please stand by.";
  
  // Extract target if there's any active target selected or input
  let target = '';
  const scopeInput = document.getElementById('scope-target-input');
  if (scopeInput && scopeInput.value) {
    target = scopeInput.value.trim();
  }
  
  try {
    const resp = await fetch(`${API}/api/bounty/generate-script`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: task, language: language, target: target || null })
    });
    
    if (resp.ok) {
      const data = await resp.json();
      textarea.value = data.script_content;
      textarea.dataset.filename = data.filename;
    } else {
      const err = await resp.json();
      textarea.value = `❌ Failed to generate script. API Error: ${err.detail || resp.statusText}`;
    }
  } catch (e) {
    textarea.value = `❌ Exception occurred: ${e.message}`;
  }
}

function copyGeneratedScript() {
  const textarea = document.getElementById('script-output-textarea');
  textarea.select();
  document.execCommand('copy');
  alert("Code successfully copied to clipboard!");
}

function downloadGeneratedScript() {
  const textarea = document.getElementById('script-output-textarea');
  const code = textarea.value;
  let filename = textarea.dataset.filename || 'cybersec_script.py';
  
  if (!code || code.startsWith("🤖") || code.startsWith("❌")) {
    alert("No valid code available to download.");
    return;
  }
  
  const blob = new Blob([code], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function loadRiskPrioritization() {
  const tbody = document.getElementById('risk-matrix-tbody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-cyber-textMuted font-mono"><i class="ti ti-loader animate-spin mr-1"></i> Recalculating scores and sorting priority matrix...</td></tr>`;
  
  try {
    const resp = await fetch(`${API}/api/bounty/prioritize`);
    if (!resp.ok) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-cyber-danger font-mono">Failed to load priority calculations (Status: ${resp.status})</td></tr>`;
      return;
    }
    
    const data = await resp.json();
    const findings = data.findings || [];
    tbody.innerHTML = '';
    
    if (findings.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-cyber-textDim font-mono">No prioritized findings detected. Run scanner recon tools to map vulnerabilities.</td></tr>`;
      return;
    }
    
    findings.forEach((f, idx) => {
      const tr = document.createElement('tr');
      tr.className = "border-b border-cyber-border hover:bg-cyber-bg3/30 transition-colors font-mono text-[11px]";
      
      const pClass = f.priority.startsWith("P1") ? "bg-red-500/20 text-red-400 font-bold border border-red-500/40 px-2 py-0.5 rounded" :
                     f.priority.startsWith("P2") ? "bg-orange-500/20 text-orange-400 font-bold border border-orange-500/40 px-2 py-0.5 rounded" :
                     f.priority.startsWith("P3") ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 px-2 py-0.5 rounded" :
                     "bg-blue-500/20 text-blue-400 border border-blue-500/40 px-2 py-0.5 rounded";
                     
      const scopeClass = f.multiplier > 1.0 ? "text-cyber-success font-semibold" :
                         f.multiplier < 1.0 ? "text-cyber-danger font-semibold" : "text-cyber-textMuted";
      
      tr.innerHTML = `
        <td class="py-3 px-4"><span class="${pClass}">${f.priority}</span></td>
        <td class="py-3 px-4">
          <div class="font-bold text-cyber-text text-xs">${f.target}</div>
          <div class="text-[10px] text-cyber-textDim mt-0.5">${f.type} - <span class="text-cyan-400">${f.details}</span></div>
        </td>
        <td class="py-3 px-4 text-center font-semibold text-cyber-text">${f.exploitability.toFixed(1)}</td>
        <td class="py-3 px-4 text-center font-semibold text-cyber-text">${f.impact.toFixed(1)}</td>
        <td class="py-3 px-4">
          <div class="font-semibold text-cyber-accent">${f.program}</div>
          <div class="text-[10px] ${scopeClass}">${f.scope_status} (${f.multiplier.toFixed(1)}x)</div>
        </td>
        <td class="py-3 px-4 font-bold text-center text-xs text-cyber-warn">${f.score.toFixed(1)}</td>
        <td class="py-3 px-4 text-cyber-textMuted max-w-xs leading-relaxed whitespace-pre-wrap">${f.remediation}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-cyber-danger font-mono">Error querying prioritization data: ${e.message}</td></tr>`;
  }
}

// Startup Initialization
window.addEventListener('DOMContentLoaded', () => {
  updateTTSButton();
  loadVoiceHistory();
  initAuthenticatedSession();
});

