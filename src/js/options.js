// DOM 元素引用
let apiKeyInput, apiModelSelect, timeoutSecondsInput;
let autoDetectFormsCheckbox, enableAnimationsCheckbox;
let toggleApiKeyBtn, saveBtn, resetBtn, statusDiv;

// 默认配置
const defaultSettings = {
    apiKey: '',
    apiModel: 'deepseek-chat',
    timeoutSeconds: 30,
    autoDetectForms: true,
    enableAnimations: true
};

// 初始化
document.addEventListener('DOMContentLoaded', function() {
    initializeElements();
    loadSettings();
    bindEvents();
});

function initializeElements() {
    apiKeyInput = document.getElementById('apiKey');
    apiModelSelect = document.getElementById('apiModel');
    timeoutSecondsInput = document.getElementById('timeoutSeconds');
    autoDetectFormsCheckbox = document.getElementById('autoDetectForms');
    enableAnimationsCheckbox = document.getElementById('enableAnimations');
    toggleApiKeyBtn = document.getElementById('toggleApiKey');
    saveBtn = document.getElementById('saveBtn');
    resetBtn = document.getElementById('resetBtn');
    statusDiv = document.getElementById('status');
}

function bindEvents() {
    // 保存按钮
    saveBtn.addEventListener('click', saveSettings);

    // 重置按钮
    resetBtn.addEventListener('click', resetSettings);

    // API密钥显示/隐藏切换
    toggleApiKeyBtn.addEventListener('click', toggleApiKeyVisibility);

    // 输入验证
    timeoutSecondsInput.addEventListener('input', validateTimeoutSeconds);

    // 按钮状态管理
    [apiKeyInput, apiModelSelect, timeoutSecondsInput, autoDetectFormsCheckbox, enableAnimationsCheckbox]
        .forEach(element => {
            element.addEventListener('change', enableSaveButton);
            element.addEventListener('input', enableSaveButton);
        });

    // 键盘快捷键
    document.addEventListener('keydown', function(e) {
        if (e.ctrlKey && e.key === 's') {
            e.preventDefault();
            saveSettings();
        }
    });
}

function loadSettings() {
    chrome.storage.sync.get(Object.keys(defaultSettings), function(items) {
        // 合并默认设置和用户设置
        const settings = { ...defaultSettings, ...items };

        // 填充表单
        apiKeyInput.value = settings.apiKey || '';
        apiModelSelect.value = settings.apiModel || defaultSettings.apiModel;
        timeoutSecondsInput.value = settings.timeoutSeconds || defaultSettings.timeoutSeconds;
        autoDetectFormsCheckbox.checked = settings.autoDetectForms !== undefined ? settings.autoDetectForms : defaultSettings.autoDetectForms;
        enableAnimationsCheckbox.checked = settings.enableAnimations !== undefined ? settings.enableAnimations : defaultSettings.enableAnimations;

        // 初始状态下禁用保存按钮
        saveBtn.disabled = true;
    });
}

function saveSettings() {
    // 获取表单数据
    const settings = {
        apiKey: apiKeyInput.value.trim(),
        apiModel: apiModelSelect.value,
        timeoutSeconds: parseInt(timeoutSecondsInput.value) || defaultSettings.timeoutSeconds,
        autoDetectForms: autoDetectFormsCheckbox.checked,
        enableAnimations: enableAnimationsCheckbox.checked
    };

    // 验证设置
    const validation = validateSettings(settings);
    if (!validation.valid) {
        showStatus(validation.message, 'error');
        return;
    }

    // 保存到 Chrome 存储
    chrome.storage.sync.set(settings, function() {
        if (chrome.runtime.lastError) {
            showStatus('保存设置失败：' + chrome.runtime.lastError.message, 'error');
        } else {
            showStatus('设置已成功保存！', 'success');
            saveBtn.disabled = true;

            // 通知内容脚本设置已更新
            chrome.tabs.query({}, function(tabs) {
                tabs.forEach(tab => {
                    chrome.tabs.sendMessage(tab.id, {
                        action: 'settingsUpdated',
                        settings: settings
                    }).catch(() => {
                        // 忽略无法发送消息的标签页
                    });
                });
            });
        }
    });
}

function validateSettings(settings) {
    // API 密钥验证（如果提供了）
    if (settings.apiKey && !isValidApiKey(settings.apiKey)) {
        return {
            valid: false,
            message: 'API 密钥格式不正确，请检查后重新输入'
        };
    }

    // 超时时间验证
    if (settings.timeoutSeconds < 5 || settings.timeoutSeconds > 60) {
        return {
            valid: false,
            message: 'API 超时时间必须在 5-60 秒之间'
        };
    }

    return { valid: true };
}

function isValidApiKey(apiKey) {
    return true;
    // 基本的 API 密钥格式验证
    // DeepSeek API 密钥通常是 sk- 开头的字符串
    //return /^sk-[a-zA-Z0-9]{48}$/.test(apiKey) ||
    //       /^[a-zA-Z0-9]{32}$/.test(apiKey); // 备用格式
}

function resetSettings() {
    if (confirm('确定要重置所有设置为默认值吗？这将清除您的 API 密钥。')) {
        chrome.storage.sync.set(defaultSettings, function() {
            if (chrome.runtime.lastError) {
                showStatus('重置设置失败：' + chrome.runtime.lastError.message, 'error');
            } else {
                showStatus('设置已重置为默认值', 'success');
                loadSettings(); // 重新加载默认设置到表单
            }
        });
    }
}

function toggleApiKeyVisibility() {
    const type = apiKeyInput.getAttribute('type');
    if (type === 'password') {
        apiKeyInput.setAttribute('type', 'text');
        toggleApiKeyBtn.textContent = '🙈';
    } else {
        apiKeyInput.setAttribute('type', 'password');
        toggleApiKeyBtn.textContent = '👁️';
    }
}

function validateTimeoutSeconds() {
    const value = parseInt(this.value);
    if (value < 5) {
        this.value = 5;
    } else if (value > 60) {
        this.value = 60;
    }
    enableSaveButton();
}

function enableSaveButton() {
    saveBtn.disabled = false;
}

function showStatus(message, type = 'success') {
    statusDiv.textContent = message;
    statusDiv.className = 'status ' + type;

    // 3秒后清除状态消息
    setTimeout(() => {
        statusDiv.textContent = '';
        statusDiv.className = 'status';
    }, 3000);
}

// 导出函数供测试使用
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        validateSettings,
        isValidApiKey
    };
}