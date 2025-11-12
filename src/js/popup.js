class PopupController {
  constructor() {
    this.currentTab = null;
    this.forms = [];
    this.selectedForm = null;
    this.isProcessing = false;

    this.init();
  }

  init() {
    this.bindEvents();
    this.loadCurrentTab();
    this.checkAPIStatus();
  }

  bindEvents() {
    const elements = {
      userText: document.getElementById('userText'),
      startFilling: document.getElementById('startFilling'),
      findForms: document.getElementById('findForms'),
      formsList: document.getElementById('formsList'),
      messageSection: document.getElementById('messageSection'),
      message: document.getElementById('message'),
      optionsLink: document.getElementById('optionsLink'),
      helpLink: document.getElementById('helpLink'),
      currentDomain: document.getElementById('currentDomain'),
      apiStatus: document.getElementById('apiStatus')
    };

    this.elements = elements;

    // 绑定事件
    elements.userText.addEventListener('input', () => this.validateInput());
    elements.startFilling.addEventListener('click', () => this.startFilling());
    elements.findForms.addEventListener('click', () => this.findForms());
    elements.optionsLink.addEventListener('click', (e) => {
      e.preventDefault();
      this.openOptions();
    });
    elements.helpLink.addEventListener('click', (e) => {
      e.preventDefault();
      this.openHelp();
    });

    // 监听来自content script的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleContentMessage(request, sendResponse);
    });
  }

  async loadCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentTab = tab;

      if (tab && tab.url) {
        try {
          const url = new URL(tab.url);
          this.elements.currentDomain.textContent = `当前页面：${url.hostname}`;
        } catch (e) {
          this.elements.currentDomain.textContent = `当前页面：${tab.title || '未知'}`;
        }
      }
    } catch (error) {
      console.error('获取当前标签页失败:', error);
      this.elements.currentDomain.textContent = '当前页面：获取失败';
    }
  }

  async checkAPIStatus() {
    try {
      const { apiKey } = await this.getStorageData(['apiKey']);
      const statusDot = this.elements.apiStatus.querySelector('.status-dot');
      const statusText = this.elements.apiStatus.querySelector('.status-text');

      if (!apiKey) {
        statusDot.className = 'status-dot error';
        statusText.textContent = '请配置API密钥';
      } else {
        statusDot.className = 'status-dot';
        statusText.textContent = 'API已配置';
      }
    } catch (error) {
      console.error('检查API状态失败:', error);
      const statusText = this.elements.apiStatus.querySelector('.status-text');
      statusText.textContent = '状态检查失败';
    }
  }

  validateInput() {
    const text = this.elements.userText.value.trim();
    const button = this.elements.startFilling;
    button.disabled = !text || this.isProcessing;
  }

  async findForms() {
    if (!this.currentTab) {
      this.showMessage('无法获取当前页面信息', 'error');
      return;
    }

    this.showMessage('正在查找页面表单...', 'info');

    try {
      // 向content script发送查找表单的请求
      const response = await this.sendMessageToContent({
        action: 'findForms'
      });

      if (response && response.success) {
        this.forms = response.forms;
        this.displayForms();
        if (response.forms.length === 0) {
          this.showMessage('当前页面没有找到表单', 'warning');
        } else {
          this.showMessage(`找到 ${response.forms.length} 个表单`, 'success');
        }
      } else {
        const errorMsg = response?.error || '未知错误';
        this.showMessage(`查找表单失败: ${errorMsg}`, 'error');
        this.displayForms([]);
      }
    } catch (error) {
      console.error('查找表单失败:', error);
      let errorMsg = error.message;

      // 提供更具体的错误提示
      if (errorMsg.includes('请刷新页面后重试')) {
        this.showMessage('⚠️ 请刷新页面后重试', 'warning');
      } else if (errorMsg.includes('无法访问当前页面')) {
        this.showMessage('❌ 无法在当前页面使用此插件', 'error');
      } else if (errorMsg.includes('请求超时')) {
        this.showMessage('⏰ 请求超时，请重试', 'error');
      } else {
        this.showMessage(`查找表单时出现错误: ${errorMsg}`, 'error');
      }
      this.displayForms([]);
    }
  }

  displayForms(forms = this.forms) {
    const formsSection = document.getElementById('formsSection');
    const formsList = this.elements.formsList;

    if (!forms || forms.length === 0) {
      formsSection.style.display = 'block';
      formsList.innerHTML = `
        <div class="no-forms">
          <p>😕 当前页面没有找到可填写的表单</p>
          <p style="margin-top: 8px; font-size: 12px; color: #999;">
            请确保页面包含标准的HTML表单元素
          </p>
        </div>
      `;
      return;
    }

    formsSection.style.display = 'block';
    formsList.innerHTML = forms.map((form, index) => `
      <div class="form-item" data-index="${index}">
        <div class="form-item-header">
          <span class="form-item-title">表单 ${index + 1}</span>
          <span class="form-item-count">${form.fieldCount} 个字段</span>
        </div>
        <div class="form-item-details">
          ${form.action || ''}
        </div>
      </div>
    `).join('');

    // 绑定表单选择事件
    formsList.querySelectorAll('.form-item').forEach(item => {
      item.addEventListener('click', async () => {
        const index = parseInt(item.dataset.index);

        // 检查是否点击了已选中的表单
        if (this.selectedForm && this.forms[index] === this.selectedForm) {
          // 取消选择
          await this.sendMessageToContent({ action: 'stopHighlight' });
          this.deselectForm();
        } else {
          // 先清除之前的高亮
          await this.sendMessageToContent({ action: 'stopHighlight' });

          // 高亮当前选中的表单
          await this.sendMessageToContent({ action: 'highlightForm', formIndex: index });

          // 选择表单
          this.selectForm(index);
        }
      });
    });
  }

  selectForm(index) {
    // 移除之前的选择
    document.querySelectorAll('.form-item').forEach(item => {
      item.classList.remove('selected');
    });

    // 添加当前选择
    const selectedItem = document.querySelector(`.form-item[data-index="${index}"]`);
    if (selectedItem) {
      selectedItem.classList.add('selected');
      this.selectedForm = this.forms[index];
    }

    // 启用填写按钮
    this.validateInput();
  }

  deselectForm() {
    // 移除所有选择状态
    document.querySelectorAll('.form-item').forEach(item => {
      item.classList.remove('selected');
    });

    // 清空选中的表单
    this.selectedForm = null;

    // 更新按钮状态
    this.validateInput();
  }

  async startFilling() {
    if (!this.selectedForm) {
      this.showMessage('请先选择一个表单', 'warning');
      return;
    }

    if (!this.currentTab) {
      this.showMessage('无法获取当前页面信息', 'error');
      return;
    }

    const userText = this.elements.userText.value.trim();
    if (!userText) {
      this.showMessage('请输入要填写的文本信息', 'warning');
      return;
    }

    this.isProcessing = true;
    this.updateButtonState('processing');
    this.showMessage('正在使用AI分析表单和文本...', 'info');

    try {
      // 发送填写请求到content script
      const response = await this.sendMessageToContent({
        action: 'fillForm',
        formIndex: this.forms.indexOf(this.selectedForm),
        userText: userText
      });

      if (response && response.success) {
        this.showMessage(`✅ 表单填写完成！成功填写 ${response.filledFields.length} 个字段`, 'success');

        // 3秒后关闭弹窗
        setTimeout(() => {
          window.close();
        }, 3000);
      } else {
        this.showMessage(`❌ 表单填写失败：${response?.error || '未知错误'}`, 'error');
      }
    } catch (error) {
      console.error('表单填写失败:', error);
      this.showMessage('表单填写时出现网络错误', 'error');
    } finally {
      this.isProcessing = false;
      this.updateButtonState('normal');
    }
  }

  updateButtonState(state) {
    const button = this.elements.startFilling;
    const btnText = button.querySelector('.btn-text');
    const btnLoading = button.querySelector('.btn-loading');

    switch (state) {
      case 'processing':
        button.disabled = true;
        btnText.style.display = 'none';
        btnLoading.style.display = 'flex';
        break;
      case 'normal':
        button.disabled = !this.elements.userText.value.trim() || !this.selectedForm;
        btnText.style.display = 'flex';
        btnLoading.style.display = 'none';
        break;
    }
  }

  showMessage(text, type = 'info') {
    this.elements.messageSection.style.display = 'block';
    this.elements.message.className = `message ${type}`;
    this.elements.message.textContent = text;

    // 自动隐藏消息（除了成功消息，成功消息会在关闭窗口时隐藏）
    if (type !== 'success') {
      setTimeout(() => {
        this.elements.messageSection.style.display = 'none';
      }, 5000);
    }
  }

  handleContentMessage(request, sendResponse) {
    // 处理来自content script的消息
    switch (request.action) {
      case 'formsUpdated':
        this.forms = request.forms;
        if (this.forms.length > 0) {
          this.displayForms();
        }
        break;
    }
  }

  async sendMessageToContent(message) {
    if (!this.currentTab || !this.currentTab.id) {
      throw new Error('当前标签页无效');
    }

    try {
      // 检查是否在Chrome内部页面
      const tab = await chrome.tabs.get(this.currentTab.id);
      if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
        throw new Error('无法在Chrome内部页面使用此插件');
      }

      return new Promise((resolve, reject) => {
        // 设置超时时间
        const timeout = setTimeout(() => {
          reject(new Error('请求超时，请刷新页面后重试'));
        }, 5000); // 5秒超时

        chrome.tabs.sendMessage(this.currentTab.id, message, (response) => {
          clearTimeout(timeout);

          if (chrome.runtime.lastError) {
            console.log('Chrome Runtime Error:', chrome.runtime.lastError);
            const error = chrome.runtime.lastError.message;

            // 常见错误处理
            if (error.includes('Receiving end does not exist') ||
                error.includes('Could not establish connection') ||
                error.includes('The message port closed')) {
              reject(new Error('请刷新页面后重试'));
            } else {
              reject(new Error(error));
            }
          } else {
            resolve(response);
          }
        });
      });
    } catch (error) {
      console.log('Send message error:', error);
      throw new Error(`无法访问当前页面: ${error.message}`);
    }
  }

  async getStorageData(keys) {
    return new Promise((resolve) => {
      chrome.storage.sync.get(keys, (result) => resolve(result));
    });
  }

  openOptions() {
    chrome.runtime.openOptionsPage();
  }

  openHelp() {
    chrome.tabs.create({
      url: 'https://github.com/your-username/ai-form-filler#readme'
    });
  }
}

// 初始化弹出框
document.addEventListener('DOMContentLoaded', () => {
  new PopupController();
});