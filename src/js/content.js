class AIFormFiller {
  constructor() {
    this.modal = null;
    this.overlay = null;
    this.selectHint = null;
    this.isDragging = false;
    this.currentX = 0;
    this.currentY = 0;
    this.initialX = 0;
    this.initialY = 0;
    this.xOffset = 0;
    this.yOffset = 0;
    this.isSelectingForm = false;
    this.selectedForm = null;
    this.userText = '';

    this.init();
  }

  init() {
    this.createModal();
    this.bindEvents();
  }

  createModal() {
    // 创建遮罩层
    this.overlay = document.createElement('div');
    this.overlay.className = 'ai-form-filler-overlay';
    document.body.appendChild(this.overlay);

    // 创建主弹窗
    this.modal = document.createElement('div');
    this.modal.className = 'ai-form-filler-modal';
    this.modal.innerHTML = `
      <div class="ai-form-filler-header">
        <h3 class="ai-form-filler-title">AI 智能表单填写</h3>
        <button class="ai-form-filler-close" title="关闭">×</button>
      </div>
      <div class="ai-form-filler-body">
        <textarea
          class="ai-form-filler-textarea"
          placeholder="请粘贴或输入包含表单信息的文本，例如：
姓名：张三
电话：13800138000
邮箱：zhangsan@example.com
地址：北京市朝阳区..."
        ></textarea>
        <div class="ai-form-filler-actions">
          <button class="ai-form-filler-btn ai-form-filler-btn-secondary" id="ai-form-cancel">
            取消
          </button>
          <button class="ai-form-filler-btn ai-form-filler-btn-primary" id="ai-form-select">
            选择表单
          </button>
        </div>
        <div id="ai-form-message"></div>
      </div>
    `;
    document.body.appendChild(this.modal);

    // 创建选择模式提示
    this.selectHint = document.createElement('div');
    this.selectHint.className = 'ai-form-select-hint';
    this.selectHint.textContent = '请点击要填写的表单';
    document.body.appendChild(this.selectHint);

    // 获取DOM元素引用
    this.textarea = this.modal.querySelector('.ai-form-filler-textarea');
    this.closeBtn = this.modal.querySelector('.ai-form-filler-close');
    this.cancelBtn = this.modal.querySelector('#ai-form-cancel');
    this.selectBtn = this.modal.querySelector('#ai-form-select');
    this.messageDiv = this.modal.querySelector('#ai-form-message');
    this.header = this.modal.querySelector('.ai-form-filler-header');
  }

  bindEvents() {
    // 弹窗事件
    this.closeBtn.addEventListener('click', () => this.hide());
    this.cancelBtn.addEventListener('click', () => this.hide());
    this.overlay.addEventListener('click', () => this.hide());

    // 选择表单按钮事件
    this.selectBtn.addEventListener('click', () => this.startFormSelection());

    // 拖拽功能
    this.header.addEventListener('mousedown', (e) => this.dragStart(e));
    document.addEventListener('mousemove', (e) => this.drag(e));
    document.addEventListener('mouseup', () => this.dragEnd());

    // 键盘事件
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.isSelectingForm) {
          this.stopFormSelection();
        } else if (this.modal.classList.contains('active')) {
          this.hide();
        }
      }
    });

    // 监听来自background的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'toggleFiller') {
        this.toggle();
      }
    });
  }

  dragStart(e) {
    this.initialX = e.clientX - this.xOffset;
    this.initialY = e.clientY - this.yOffset;

    if (e.target === this.header) {
      this.isDragging = true;
    }
  }

  drag(e) {
    if (this.isDragging) {
      e.preventDefault();
      this.currentX = e.clientX - this.initialX;
      this.currentY = e.clientY - this.initialY;

      this.xOffset = this.currentX;
      this.yOffset = this.currentY;

      this.modal.style.transform = `translate(calc(-50% + ${this.currentX}px), calc(-50% + ${this.currentY}px))`;
    }
  }

  dragEnd() {
    this.initialX = this.currentX;
    this.initialY = this.currentY;
    this.isDragging = false;
  }

  show() {
    this.overlay.classList.add('active');
    this.modal.classList.add('active');
    this.textarea.focus();
  }

  hide() {
    this.overlay.classList.remove('active');
    this.modal.classList.remove('active');
    this.stopFormSelection();
    this.clearMessage();
    // 重置拖拽位置
    this.xOffset = 0;
    this.yOffset = 0;
    this.modal.style.transform = 'translate(-50%, -50%)';
  }

  toggle() {
    if (this.modal.classList.contains('active')) {
      this.hide();
    } else {
      this.show();
    }
  }

  startFormSelection() {
    const text = this.textarea.value.trim();
    if (!text) {
      this.showMessage('请先输入要处理的文本内容', 'error');
      return;
    }

    this.userText = text;
    this.isSelectingForm = true;

    // 高亮所有表单
    this.highlightForms();

    // 显示选择提示
    this.selectHint.classList.add('active');
    this.showMessage('请点击要填写的表单', 'info');

    // 添加表单点击事件监听
    document.addEventListener('click', this.handleFormClick, true);
  }

  stopFormSelection() {
    this.isSelectingForm = false;
    this.selectHint.classList.remove('active');
    this.removeFormHighlight();
    document.removeEventListener('click', this.handleFormClick, true);
  }

  highlightForms() {
    const forms = document.querySelectorAll('form');
    forms.forEach(form => {
      if (this.isFormVisible(form)) {
        form.classList.add('ai-form-highlight');
      }
    });
  }

  removeFormHighlight() {
    const highlighted = document.querySelectorAll('.ai-form-highlight');
    highlighted.forEach(element => {
      element.classList.remove('ai-form-highlight');
    });
  }

  isFormVisible(form) {
    const style = window.getComputedStyle(form);
    const rect = form.getBoundingClientRect();

    return style.display !== 'none' &&
           style.visibility !== 'hidden' &&
           rect.width > 0 &&
           rect.height > 0;
  }

  handleFormClick = (e) => {
    if (!this.isSelectingForm) return;

    let target = e.target;
    // 查找最近的表单元素
    while (target && target !== document) {
      if (target.tagName === 'FORM') {
        e.preventDefault();
        e.stopPropagation();

        this.selectedForm = target;
        this.stopFormSelection();

        // 开始处理表单
        this.processForm();
        return;
      }
      target = target.parentElement;
    }
  }

  async processForm() {
    try {
      this.showMessage('正在分析表单结构...', 'info');

      // 获取表单HTML结构
      const formHTML = this.selectedForm.outerHTML;

      // 调用AI API处理
      const result = await this.callAIAPI(this.userText, formHTML);

      if (result.success) {
        this.showMessage('正在填写表单...', 'info');
        await this.fillForm(result.data);
        this.showMessage('表单填写完成！', 'success');

        // 3秒后自动关闭
        setTimeout(() => {
          this.hide();
        }, 3000);
      } else {
        this.showMessage(`处理失败：${result.error}`, 'error');
      }
    } catch (error) {
      console.error('处理表单时出错:', error);
      this.showMessage('处理表单时出现错误，请稍后重试', 'error');
    }
  }

  async callAIAPI(userText, formHTML) {
    try {
      // 首先从存储中获取API密钥
      const { apiKey } = await this.getStorageData(['apiKey']);

      if (!apiKey) {
        throw new Error('未配置API密钥，请在插件设置中添加DeepSeek API密钥');
      }

      // 构建API请求
      const prompt = this.buildPrompt(userText, formHTML);

      const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            {
              role: 'system',
              content: '你是一个智能表单填写助手。请从用户提供的文本中提取信息，并根据表单结构返回字段名和值的对应关系。严格按照JSON格式返回，不要包含任何其他文字。'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.1,
          max_tokens: 2000
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`API请求失败: ${errorData.error?.message || response.statusText}`);
      }

      const data = await response.json();
      const content = data.choices[0].message.content;

      // 尝试解析JSON响应
      const fieldData = this.parseAIResponse(content);

      return {
        success: true,
        data: fieldData
      };

    } catch (error) {
      console.error('AI API调用失败:', error);
      return {
        success: false,
        error: error.message || 'API调用失败'
      };
    }
  }

  buildPrompt(userText, formHTML) {
    return `请从以下用户文本中提取信息，并根据表单结构返回字段名和值的对应关系。

用户文本：
${userText}

表单HTML结构：
${formHTML}

请返回一个JSON对象，格式如下：
{
  "字段名1": "值1",
  "字段名2": "值2",
  ...
}

注意：
1. 字段名应该与表单中的label、name、placeholder或其他标识符匹配
2. 值应该是从用户文本中提取的相应信息
3. 如果某个字段在文本中没有找到对应信息，不要包含该字段
4. 只返回JSON，不要包含其他文字或解释
5. 处理日期、电话、邮箱等格式时要标准化
6. 对于单选框和复选框，返回对应的value值
7. 对于下拉框，返回对应的option值`;
  }

  parseAIResponse(content) {
    try {
      // 尝试直接解析JSON
      return JSON.parse(content);
    } catch (error) {
      // 如果直接解析失败，尝试提取JSON部分
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          return JSON.parse(jsonMatch[0]);
        } catch (e) {
          throw new Error('AI返回的格式不正确，无法解析为JSON');
        }
      }
      throw new Error('AI返回的内容中没有找到有效的JSON');
    }
  }

  async getStorageData(keys) {
    return new Promise((resolve) => {
      chrome.storage.sync.get(keys, (result) => resolve(result));
    });
  }

  async fillForm(fieldData) {
    if (!this.selectedForm || !fieldData) {
      throw new Error('表单或数据为空');
    }

    const form = this.selectedForm;
    const filledFields = [];
    const errors = [];

    try {
      // 获取表单中所有的输入字段
      const inputs = form.querySelectorAll('input, textarea, select');

      for (const input of inputs) {
        const fieldName = this.getFieldIdentifier(input);
        const value = this.findMatchingValue(fieldName, fieldData);

        if (value !== null) {
          try {
            await this.fillInput(input, value);
            filledFields.push(fieldName);
          } catch (error) {
            errors.push(`字段 ${fieldName} 填写失败: ${error.message}`);
          }
        }
      }

      // 触发change事件，确保表单验证和框架能够检测到变化
      this.dispatchFormEvents(form);

      return {
        success: true,
        filledFields,
        errors: errors.length > 0 ? errors : null
      };

    } catch (error) {
      throw new Error(`表单填写失败: ${error.message}`);
    }
  }

  getFieldIdentifier(input) {
    // 尝试多种方式获取字段标识符
    const candidates = [
      input.name,
      input.id,
      input.getAttribute('data-name'),
      input.getAttribute('data-field'),
      input.placeholder,
      input.getAttribute('aria-label'),
      input.getAttribute('title')
    ];

    // 查找相关的label文本
    const label = this.findLabelForInput(input);
    if (label) {
      candidates.push(label.textContent.trim());
    }

    // 返回第一个非空值
    for (const candidate of candidates) {
      if (candidate && candidate.trim()) {
        return candidate.trim();
      }
    }

    // 如果都没有，返回type作为后备
    return input.type || 'unknown';
  }

  findLabelForInput(input) {
    // 通过for属性查找label
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label;
    }

    // 查找包含该输入框的label
    let parent = input.parentElement;
    while (parent) {
      if (parent.tagName === 'LABEL') {
        return parent;
      }
      parent = parent.parentElement;
    }

    // 查找前面或后面的兄弟label元素
    const prevSibling = input.previousElementSibling;
    if (prevSibling && prevSibling.tagName === 'LABEL') {
      return prevSibling;
    }

    const nextSibling = input.nextElementSibling;
    if (nextSibling && nextSibling.tagName === 'LABEL') {
      return nextSibling;
    }

    return null;
  }

  findMatchingValue(fieldName, fieldData) {
    // 直接匹配
    if (fieldData[fieldName] !== undefined) {
      return fieldData[fieldName];
    }

    // 模糊匹配（忽略大小写和空格）
    const normalizedField = fieldName.toLowerCase().replace(/\s+/g, '');

    for (const [key, value] of Object.entries(fieldData)) {
      const normalizedKey = key.toLowerCase().replace(/\s+/g, '');

      if (normalizedKey === normalizedField) {
        return value;
      }

      // 模糊匹配（包含关系）
      if (normalizedKey.includes(normalizedField) || normalizedField.includes(normalizedKey)) {
        return value;
      }

      // 常见字段名映射
      const mappings = {
        'name': ['姓名', '名字', '名称'],
        'email': ['邮箱', '电子邮件', 'email地址'],
        'phone': ['电话', '手机', '联系方式', 'tel'],
        'address': ['地址', '住址'],
        'city': ['城市', '市'],
        'province': ['省份', '省'],
        'zip': ['邮编', '邮政编码'],
        'company': ['公司', '单位'],
        'position': ['职位', '岗位']
      };

      for (const [standard, variations] of Object.entries(mappings)) {
        if (variations.includes(normalizedField) && variations.some(v => normalizedKey.includes(v))) {
          return value;
        }
        if (variations.includes(normalizedKey) && variations.some(v => v.includes(normalizedField))) {
          return value;
        }
      }
    }

    return null;
  }

  async fillInput(input, value) {
    if (input.tagName === 'SELECT') {
      // 处理下拉选择框
      const options = input.querySelectorAll('option');
      let optionFound = false;

      for (const option of options) {
        const optionText = option.textContent.trim();
        const optionValue = option.value;

        // 尝试匹配value或显示文本
        if (optionValue === value ||
            optionText === value ||
            optionValue.toLowerCase() === value.toLowerCase() ||
            optionText.toLowerCase() === value.toLowerCase()) {
          option.selected = true;
          this.triggerInputEvents(input);
          optionFound = true;
          break;
        }
      }

      // 如果没有找到精确匹配，尝试模糊匹配
      if (!optionFound) {
        const searchValue = value.toLowerCase();
        for (const option of options) {
          const optionText = option.textContent.toLowerCase();
          const optionValue = option.value.toLowerCase();

          if (optionText.includes(searchValue) || optionValue.includes(searchValue)) {
            option.selected = true;
            this.triggerInputEvents(input);
            break;
          }
        }
      }

      return;
    }

    if (input.tagName === 'TEXTAREA') {
      // 处理文本域
      input.value = value;
      this.triggerInputEvents(input);
      return;
    }

    switch (input.type) {
      case 'text':
      case 'email':
      case 'tel':
      case 'url':
      case 'search':
      case 'password':
      case 'number':
      case 'date':
      case 'datetime-local':
      case 'month':
      case 'time':
      case 'week':
        input.value = value;
        this.triggerInputEvents(input);
        break;

      case 'radio':
        // 对于单选框，尝试匹配value
        const radios = input.form?.querySelectorAll(`input[type="radio"][name="${input.name}"]`) ||
                      [input];
        let radioFound = false;

        for (const radio of radios) {
          if (radio.value === value || radio.value.toLowerCase() === value.toLowerCase()) {
            radio.checked = true;
            this.triggerInputEvents(radio);
            radioFound = true;
            break;
          }
        }

        // 如果没有找到匹配的value，尝试匹配显示文本
        if (!radioFound) {
          for (const radio of radios) {
            const label = this.findLabelForInput(radio);
            if (label && label.textContent.trim() === value) {
              radio.checked = true;
              this.triggerInputEvents(radio);
              break;
            }
          }
        }
        break;

      case 'checkbox':
        // 对于复选框，如果值是布尔值或"是/否"
        const boolValue = this.parseBooleanValue(value);
        if (boolValue !== null) {
          input.checked = boolValue;
          this.triggerInputEvents(input);
        } else {
          // 如果是多个值的数组，处理多选复选框
          if (Array.isArray(value)) {
            const checkboxes = input.form?.querySelectorAll(`input[type="checkbox"][name="${input.name}"]`) ||
                               [input];

            for (const checkbox of checkboxes) {
              if (value.includes(checkbox.value) ||
                  value.some(v => v.toLowerCase() === checkbox.value.toLowerCase())) {
                checkbox.checked = true;
                this.triggerInputEvents(checkbox);
              }
            }
          }
        }
        break;

      case 'file':
        // 文件类型无法自动填充
        console.warn('文件输入框无法自动填充');
        break;

      case 'hidden':
      case 'submit':
      case 'button':
      case 'reset':
      case 'image':
        // 这些类型不需要填充
        break;

      default:
        // 未知类型，尝试设置value
        if (input.value !== undefined) {
          input.value = value;
          this.triggerInputEvents(input);
        }
    }
  }

  parseBooleanValue(value) {
    if (typeof value === 'boolean') return value;

    const stringValue = String(value).toLowerCase().trim();
    const trueValues = ['true', '1', 'yes', 'y', '是', 'true', 't', 'on', '✓'];
    const falseValues = ['false', '0', 'no', 'n', '否', 'false', 'f', 'off', '✗'];

    if (trueValues.includes(stringValue)) return true;
    if (falseValues.includes(stringValue)) return false;

    return null;
  }

  triggerInputEvents(input) {
    // 触发常用的事件，确保各种框架和验证都能检测到变化
    const events = ['input', 'change', 'blur'];
    events.forEach(eventType => {
      input.dispatchEvent(new Event(eventType, { bubbles: true, cancelable: true }));
    });
  }

  dispatchFormEvents(form) {
    // 触发表单级别的事件
    form.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true, cancelable: false }));

    // 延迟触发，确保所有字段更新完成
    setTimeout(() => {
      form.dispatchEvent(new CustomEvent('formFilled', {
        bubbles: true,
        detail: { timestamp: Date.now() }
      }));
    }, 100);
  }

  showMessage(text, type = 'info') {
    this.messageDiv.className = '';

    let className = '';
    switch (type) {
      case 'error':
        className = 'ai-form-filler-error';
        break;
      case 'success':
        className = 'ai-form-filler-success';
        break;
      default:
        className = 'ai-form-filler-info';
    }

    this.messageDiv.className = className;
    this.messageDiv.textContent = text;
  }

  clearMessage() {
    this.messageDiv.className = '';
    this.messageDiv.textContent = '';
  }
}

// 初始化插件
let aiFormFiller = null;

// 确保页面加载完成后再初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    aiFormFiller = new AIFormFiller();
  });
} else {
  aiFormFiller = new AIFormFiller();
}