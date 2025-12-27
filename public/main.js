// Конфигурация
const CONFIG = {
    SERVER_URL: window.location.origin,
    SCREEN_INTERVAL: 500, // 2 FPS
    REFRESH_INTERVAL: 5000,
    HEARTBEAT_INTERVAL: 15000
};

// Глобальные переменные
let currentTarget = null;
let screenInterval = null;
let targetsInterval = null;
let isStreaming = false;
let lastScreenTime = 0;
let frameTimes = [];
let canvasContext = null;
let mouseDown = false;
let pendingCommand = null;

// Инициализация
document.addEventListener('DOMContentLoaded', function() {
    initCanvas();
    initEventListeners();
    loadTargets();
    startAutoRefresh();
});

// Инициализация canvas
function initCanvas() {
    const canvas = document.getElementById('screenCanvas');
    canvasContext = canvas.getContext('2d');
    
    // Обработка событий мыши
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Обработчики событий мыши
function handleMouseDown(e) {
    if (!currentTarget || !isStreaming) return;
    
    const canvas = document.getElementById('screenCanvas');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    
    mouseDown = true;
    const button = e.button === 2 ? 'right' : 'left';
    sendMouseCommand('mousedown', button, x, y);
}

function handleMouseUp(e) {
    if (!currentTarget || !isStreaming) return;
    
    const canvas = document.getElementById('screenCanvas');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    
    mouseDown = false;
    const button = e.button === 2 ? 'right' : 'left';
    sendMouseCommand('mouseup', button, x, y);
    sendMouseCommand('click', button, x, y);
}

function handleMouseMove(e) {
    if (!currentTarget || !isStreaming || !mouseDown) return;
    
    const canvas = document.getElementById('screenCanvas');
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    
    sendMouseCommand('move', null, x, y);
}

// Инициализация обработчиков событий
function initEventListeners() {
    // Обновление целей
    document.getElementById('refreshTargets').addEventListener('click', loadTargets);
    document.getElementById('autoRefresh').addEventListener('click', toggleAutoRefresh);
    
    // Управление потоком
    document.getElementById('startStream').addEventListener('click', startScreenStream);
    document.getElementById('stopStream').addEventListener('click', stopScreenStream);
    document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
    document.getElementById('screenshotBtn').addEventListener('click', captureScreenshot);
    
    // Качество
    document.getElementById('qualitySelect').addEventListener('change', function() {
        if (isStreaming) {
            stopScreenStream();
            setTimeout(startScreenStream, 100);
        }
    });
    
    // Вкладки
    document.querySelectorAll('.tab-btn').forEach(tab => {
        tab.addEventListener('click', function() {
            switchTab(this.dataset.tab);
        });
    });
    
    // Управление мышью
    document.querySelectorAll('.mouse-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            if (!currentTarget) return;
            const action = this.dataset.action;
            const button = this.dataset.button;
            sendMouseCommand(action, button);
        });
    });
    
    document.querySelectorAll('.scroll-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            if (!currentTarget) return;
            sendMouseCommand('scroll', null, null, null, this.dataset.direction);
        });
    });
    
    // Клавиатура
    document.getElementById('sendTextBtn').addEventListener('click', sendTextCommand);
    document.getElementById('keyboardInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') sendTextCommand();
    });
    
    document.querySelectorAll('.key-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            if (!currentTarget) return;
            sendKeyCommand(this.dataset.key);
        });
    });
    
    // Системные команды
    document.querySelectorAll('.sys-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            if (!currentTarget) return;
            const command = this.dataset.command;
            if (['shutdown', 'restart', 'logoff'].includes(command)) {
                showConfirmation(
                    `Confirm ${command}`,
                    `Are you sure you want to ${command} the target?`,
                    () => sendSystemCommand(command)
                );
            } else {
                sendSystemCommand(command);
            }
        });
    });
    
    // Файлы
    document.getElementById('browseFiles').addEventListener('click', browseFiles);
    document.getElementById('uploadFile').addEventListener('click', () => {
        document.getElementById('fileInput').click();
    });
    document.getElementById('fileInput').addEventListener('change', handleFileUpload);
    document.getElementById('goPath').addEventListener('click', browseFiles);
    
    // Модальное окно
    document.getElementById('modalConfirm').addEventListener('click', confirmAction);
    document.getElementById('modalCancel').addEventListener('click', hideModal);
}

// Загрузка целей
async function loadTargets() {
    try {
        showNotification('Loading targets...', 'info');
        
        const response = await fetch(`${CONFIG.SERVER_URL}/api/targets`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        const data = await response.json();
        displayTargets(data.targets);
        updateStats(data.stats);
        
        // Автовыбор первой активной цели
        if (!currentTarget && data.targets.length > 0) {
            const activeTarget = data.targets.find(t => t.online);
            if (activeTarget) selectTarget(activeTarget);
        }
        
        showNotification('Targets loaded', 'success');
        
    } catch (error) {
        console.error('Failed to load targets:', error);
        showNotification('Failed to load targets', 'error');
    }
}

// Отображение целей
function displayTargets(targets) {
    const container = document.getElementById('targetsList');
    
    if (targets.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-desktop"></i>
                <p>No systems connected</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = '';
    
    targets.forEach(target => {
        const targetElement = document.createElement('div');
        targetElement.className = 'target-item';
        if (currentTarget && currentTarget.id === target.id) {
            targetElement.classList.add('active');
        }
        
        targetElement.innerHTML = `
            <div class="target-header">
                <div class="target-name">
                    <span class="status-dot ${target.online ? 'online' : 'offline'}"></span>
                    ${target.username}@${target.hostname}
                </div>
                <span class="target-id">${target.id.substring(0, 8)}...</span>
            </div>
            <div class="target-details">
                <div>OS: ${target.os}</div>
                <div>IP: ${target.ip}</div>
                <div>Last: ${formatTimeAgo(target.last_seen)}</div>
            </div>
        `;
        
        targetElement.addEventListener('click', () => selectTarget(target));
        container.appendChild(targetElement);
    });
}

// Выбор цели
function selectTarget(target) {
    currentTarget = target;
    
    // Обновление UI
    document.querySelectorAll('.target-item').forEach(item => {
        item.classList.remove('active');
    });
    
    const targetElement = Array.from(document.querySelectorAll('.target-item'))
        .find(el => el.querySelector('.target-id').textContent.includes(target.id.substring(0, 8)));
    
    if (targetElement) targetElement.classList.add('active');
    
    // Обновление информации
    updateTargetInfo();
    updateStatus();
    
    // Автозапуск потока
    if (target.online && !isStreaming) {
        setTimeout(startScreenStream, 500);
    } else if (!target.online && isStreaming) {
        stopScreenStream();
    }
    
    showNotification(`Selected: ${target.username}@${target.hostname}`, 'success');
}

// Обновление информации о цели
function updateTargetInfo() {
    if (!currentTarget) {
        document.getElementById('targetInfo').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-desktop"></i>
                <p>No target selected</p>
            </div>
        `;
        return;
    }
    
    const infoHTML = `
        <div class="info-item">
            <span class="info-label">OS:</span>
            <span class="info-value">${currentTarget.os || 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">Architecture:</span>
            <span class="info-value">${currentTarget.architecture || 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">CPU Cores:</span>
            <span class="info-value">${currentTarget.cpu_cores || 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">RAM:</span>
            <span class="info-value">${currentTarget.ram_gb ? currentTarget.ram_gb + ' GB' : 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">IP:</span>
            <span class="info-value">${currentTarget.ip || 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">Hostname:</span>
            <span class="info-value">${currentTarget.hostname || 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">User:</span>
            <span class="info-value">${currentTarget.username || 'Unknown'}</span>
        </div>
        <div class="info-item">
            <span class="info-label">Last Seen:</span>
            <span class="info-value">${formatTimeAgo(currentTarget.last_seen)}</span>
        </div>
    `;
    
    document.getElementById('targetInfo').innerHTML = infoHTML;
}

// Обновление статуса
function updateStatus() {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('connectionStatusText');
    
    if (!currentTarget) {
        statusDot.className = 'status-dot';
        statusText.textContent = 'Disconnected';
        return;
    }
    
    if (currentTarget.online) {
        statusDot.className = 'status-dot online';
        statusText.textContent = 'Connected';
    } else {
        statusDot.className = 'status-dot offline';
        statusText.textContent = 'Offline';
    }
    
    document.getElementById('currentTargetName').textContent = 
        `${currentTarget.username}@${currentTarget.hostname}`;
}

// Запуск потока
function startScreenStream() {
    if (!currentTarget || !currentTarget.online || isStreaming) return;
    
    isStreaming = true;
    document.getElementById('screenOverlay').style.display = 'none';
    document.getElementById('startStream').disabled = true;
    document.getElementById('stopStream').disabled = false;
    
    showNotification('Starting screen stream...', 'info');
    
    // Очистка canvas
    const canvas = document.getElementById('screenCanvas');
    canvasContext.clearRect(0, 0, canvas.width, canvas.height);
    
    // Запуск интервала
    screenInterval = setInterval(updateScreen, CONFIG.SCREEN_INTERVAL);
    updateScreen();
}

// Обновление экрана
async function updateScreen() {
    if (!currentTarget || !isStreaming) return;
    
    const startTime = performance.now();
    
    try {
        const quality = document.getElementById('qualitySelect').value;
        const response = await fetch(
            `${CONFIG.SERVER_URL}/api/screen/${currentTarget.id}?quality=${quality}`
        );
        
        if (response.status === 200) {
            const data = await response.json();
            
            if (data.screen) {
                // Отображение изображения
                await drawScreen(data.screen);
                
                // Обновление информации
                updateScreenInfo(data);
                
                // Расчет FPS
                updateFPS(startTime);
                
                document.getElementById('lastUpdate').textContent = 'Just now';
                return true;
            }
        }
    } catch (error) {
        console.error('Screen update failed:', error);
        stopScreenStream();
        showNotification('Stream connection lost', 'error');
    }
    
    return false;
}

// Отрисовка изображения
async function drawScreen(base64Data) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = function() {
            const canvas = document.getElementById('screenCanvas');
            canvas.width = img.width;
            canvas.height = img.height;
            canvasContext.drawImage(img, 0, 0);
            resolve();
        };
        img.onerror = reject;
        img.src = `data:image/jpeg;base64,${base64Data}`;
    });
}

// Остановка потока
function stopScreenStream() {
    isStreaming = false;
    
    if (screenInterval) {
        clearInterval(screenInterval);
        screenInterval = null;
    }
    
    document.getElementById('screenOverlay').style.display = 'flex';
    document.getElementById('startStream').disabled = false;
    document.getElementById('stopStream').disabled = true;
    
    showNotification('Screen stream stopped', 'warning');
}

// Утилиты
function formatTimeAgo(timestamp) {
    if (!timestamp) return 'Never';
    
    const now = Date.now();
    const diff = now - timestamp;
    
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
}

function updateStats(stats) {
    document.getElementById('onlineCount').textContent = stats.online;
    document.getElementById('totalCount').textContent = stats.total;
    document.getElementById('offlineCount').textContent = stats.offline;
    document.getElementById('onlineCount2').textContent = stats.online;
}

function updateScreenInfo(data) {
    if (data.timestamp) {
        const age = Date.now() - data.timestamp;
        document.getElementById('latencyValue').textContent = `${age}ms`;
    }
    document.getElementById('streamingStatus').textContent = 'Yes';
    document.getElementById('resolutionInfo').textContent = data.resolution || 'Unknown';
}

function updateFPS(startTime) {
    const now = performance.now();
    const frameTime = now - startTime;
    
    frameTimes.push(frameTime);
    if (frameTimes.length > 30) frameTimes.shift();
    
    const avgFrameTime = frameTimes.reduce((a, b) => a + b) / frameTimes.length;
    const fps = Math.round(1000 / avgFrameTime);
    document.getElementById('fpsValue').textContent = fps;
}

// Переключение вкладок
function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    document.querySelector(`.tab-btn[data-tab="${tabName}"]`).classList.add('active');
    
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });
    
    document.getElementById(`${tabName}-tab`).classList.add('active');
}

// Отправка команд
async function sendMouseCommand(action, button, x, y, direction) {
    const command = {
        type: 'mouse',
        data: { action, button, x, y, direction }
    };
    await sendCommand(command);
}

async function sendKeyCommand(key) {
    const command = {
        type: 'keyboard',
        data: { action: 'press', key }
    };
    await sendCommand(command);
}

async function sendTextCommand() {
    const input = document.getElementById('keyboardInput');
    const text = input.value.trim();
    if (!text) return;
    
    const command = {
        type: 'keyboard',
        data: { action: 'type', text }
    };
    await sendCommand(command);
    input.value = '';
    showNotification(`Text sent: ${text.substring(0, 50)}...`, 'success');
}

async function sendSystemCommand(cmd) {
    const command = {
        type: 'system',
        data: { command: cmd }
    };
    await sendCommand(command);
    showNotification(`System command sent: ${cmd}`, 'success');
}

async function sendCommand(command) {
    if (!currentTarget) {
        showNotification('No target selected', 'error');
        return null;
    }
    
    try {
        const response = await fetch(`${CONFIG.SERVER_URL}/api/commands`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                target_id: currentTarget.id,
                command: command
            })
        });
        
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
        
    } catch (error) {
        console.error('Command failed:', error);
        showNotification('Command failed to send', 'error');
        return null;
    }
}

// Работа с файлами
async function browseFiles() {
    if (!currentTarget) return;
    
    const path = document.getElementById('filePath').value;
    const command = {
        type: 'files',
        data: { action: 'list', path }
    };
    
    const result = await sendCommand(command);
    if (result) displayFileList(result.files || []);
}

function displayFileList(files) {
    const container = document.getElementById('fileList');
    
    if (files.length === 0) {
        container.innerHTML = '<div class="empty-state"><p>No files found</p></div>';
        return;
    }
    
    container.innerHTML = '';
    files.forEach(file => {
        const div = document.createElement('div');
        div.className = 'file-item';
        div.innerHTML = `
            <i class="fas ${file.type === 'directory' ? 'fa-folder' : 'fa-file'}"></i>
            <span>${file.name}</span>
            <span class="file-size">${file.size ? formatFileSize(file.size) : ''}</span>
        `;
        container.appendChild(div);
    });
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file || !currentTarget) return;
    
    const reader = new FileReader();
    reader.onload = async function(e) {
        const command = {
            type: 'files',
            data: {
                action: 'upload',
                filename: file.name,
                data: e.target.result.split(',')[1]
            }
        };
        
        await sendCommand(command);
        showNotification(`File uploaded: ${file.name}`, 'success');
    };
    
    reader.readAsDataURL(file);
    e.target.value = '';
}

// Управление автообновлением
function startAutoRefresh() {
    if (targetsInterval) clearInterval(targetsInterval);
    targetsInterval = setInterval(loadTargets, CONFIG.REFRESH_INTERVAL);
    document.getElementById('autoRefresh').textContent = 'Auto Refresh: ON';
    document.getElementById('autoRefresh').classList.add('active');
}

function stopAutoRefresh() {
    if (targetsInterval) {
        clearInterval(targetsInterval);
        targetsInterval = null;
    }
    document.getElementById('autoRefresh').textContent = 'Auto Refresh: OFF';
    document.getElementById('autoRefresh').classList.remove('active');
}

function toggleAutoRefresh() {
    if (targetsInterval) {
        stopAutoRefresh();
    } else {
        startAutoRefresh();
    }
}

// Уведомления
function showNotification(message, type = 'info') {
    const container = document.getElementById('notificationContainer');
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas ${getNotificationIcon(type)}"></i>
            <span>${message}</span>
        </div>
    `;
    
    container.appendChild(notification);
    
    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => notification.remove(), 300);
    }, 5000);
}

function getNotificationIcon(type) {
    switch(type) {
        case 'success': return 'fa-check-circle';
        case 'error': return 'fa-exclamation-circle';
        case 'warning': return 'fa-exclamation-triangle';
        default: return 'fa-info-circle';
    }
}

// Модальное окно
function showConfirmation(title, message, callback) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalMessage').textContent = message;
    document.getElementById('confirmModal').style.display = 'flex';
    pendingCommand = callback;
}

function confirmAction() {
    if (pendingCommand) {
        pendingCommand();
        pendingCommand = null;
    }
    hideModal();
}

function hideModal() {
    document.getElementById('confirmModal').style.display = 'none';
    pendingCommand = null;
}

// Полноэкранный режим
function toggleFullscreen() {
    const elem = document.querySelector('.screen-viewer');
    
    if (!document.fullscreenElement) {
        if (elem.requestFullscreen) elem.requestFullscreen();
        else if (elem.webkitRequestFullscreen) elem.webkitRequestFullscreen();
    } else {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
}

// Скриншот
function captureScreenshot() {
    if (!currentTarget) return;
    
    const canvas = document.getElementById('screenCanvas');
    if (canvas.width === 0) return;
    
    const link = document.createElement('a');
    link.download = `screenshot_${currentTarget.hostname}_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    
    showNotification('Screenshot saved', 'success');
}

// Форматирование времени
function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString();
}

// Экспорт для отладки
window.RC = {
    config: CONFIG,
    currentTarget,
    isStreaming,
    loadTargets,
    startScreenStream,
    stopScreenStream,
    sendCommand
};