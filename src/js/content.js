// AI Form Filler Content Script
class AIFormFiller {
  constructor() {
    this.forms = [];
    this.highlightedForms = [];
    console.log('AI Form Filler Content Script 初始化');
    this.init();
  }

  init() {
    try {
      this.scanForms();
      this.bindEvents();
      console.log('AI Form Filler Content Script 初始化完成，找到表单:', this.forms.length);
    } catch (error) {
      console.error('AI Form Filler Content Script 初始化失败:', error);
    }
  }

  bindEvents() {
    // 监听来自popup的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Content Script 收到消息:', request.action);
      this.handleMessage(request, sender, sendResponse);
      return true; // 保持消息通道开放
    });

    // 监听页面变化，动态更新表单列表
    const observer = new MutationObserver(() => {
      this.scanForms();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    console.log('消息监听器已绑定');
  }

  handleMessage(request, _sender, sendResponse) {
    try {
      console.log('处理消息:', request.action);

      switch (request.action) {
        case 'findForms':
          this.findForms()
            .then(forms => {
              console.log('找到表单:', forms.length);
              sendResponse({ success: true, forms });
            })
            .catch(error => {
              console.error('查找表单失败:', error);
              sendResponse({ success: false, error: error.message });
            });
          break;

        case 'fillForm':
          this.fillForm(request.formIndex, request.userText)
            .then(result => {
              console.log('表单填写完成:', result);
              sendResponse(result);
            })
            .catch(error => {
              console.error('填写表单失败:', error);
              sendResponse({ success: false, error: error.message });
            });
          break;

        case 'highlightForm':
          this.highlightForm(request.formIndex);
          sendResponse({ success: true });
          break;

        case 'stopHighlight':
          this.stopHighlight();
          sendResponse({ success: true });
          break;

        default:
          console.warn('未知操作:', request.action);
          sendResponse({ success: false, error: '未知操作: ' + request.action });
      }
    } catch (error) {
      console.error('处理消息时出错:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  scanForms() {
    const forms = document.querySelectorAll('form');
    this.forms = Array.from(forms).map(form => this.analyzeForm(form));
  }

  analyzeForm(form) {
    const inputs = form.querySelectorAll('input, textarea, select');
    const visibleInputs = Array.from(inputs).filter(input => this.isInputVisible(input));

    // 提取表单字段名称，逗号分隔
    const fieldNames = visibleInputs.map(input => {
      // 优先使用更友好的字段名
      const label = this.getFieldLabel(input);
      if (label && label.trim()) {
        return label.trim();
      }

      // 然后使用name或id
      if (input.name && input.name.trim()) {
        return input.name.trim();
      }

      if (input.id && input.id.trim()) {
        return input.id.trim();
      }

      // 使用data属性
      const dataName = input.getAttribute('data-name') || input.getAttribute('data-field');
      if (dataName && dataName.trim()) {
        return dataName.trim();
      }

      // 最后使用placeholder或type
      if (input.placeholder && input.placeholder.trim()) {
        return input.placeholder.trim();
      }

      return input.type || 'unknown';
    }).filter(name => name && name.trim() && name !== 'hidden' && name !== 'submit')
      .slice(0, 5) // 限制显示前5个字段，避免过长
      .join(',');

    return {
      element: form,
      action: fieldNames || '无字段',
      method: form.method || 'GET',
      fieldCount: visibleInputs.length,
      fields: visibleInputs.map(input => this.analyzeField(input)),
      isVisible: this.isFormVisible(form)
    };
  }

  analyzeField(input) {
    return {
      element: input,
      name: input.name || input.id || '',
      type: input.type || input.tagName.toLowerCase(),
      label: this.getFieldLabel(input),
      placeholder: input.placeholder || '',
      required: input.required || false,
      visible: this.isInputVisible(input)
    };
  }

  getFieldLabel(input) {
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label.textContent.trim();
    }

    let parent = input.parentElement;
    while (parent) {
      if (parent.tagName === 'LABEL') {
        return parent.textContent.trim();
      }
      parent = parent.parentElement;
    }

    const prevSibling = input.previousElementSibling;
    if (prevSibling && prevSibling.tagName === 'LABEL') {
      return prevSibling.textContent.trim();
    }

    const nextSibling = input.nextElementSibling;
    if (nextSibling && nextSibling.tagName === 'LABEL') {
      return nextSibling.textContent.trim();
    }

    return '';
  }

  isFormVisible(form) {
    const style = window.getComputedStyle(form);
    const rect = form.getBoundingClientRect();

    return style.display !== 'none' &&
           style.visibility !== 'hidden' &&
           rect.width > 0 &&
           rect.height > 0;
  }

  isInputVisible(input) {
    const style = window.getComputedStyle(input);
    const rect = input.getBoundingClientRect();

    return style.display !== 'none' &&
           style.visibility !== 'hidden' &&
           rect.width > 0 &&
           rect.height > 0 &&
           input.type !== 'hidden';
  }

  async findForms() {
    this.scanForms();
    return this.forms.filter(form => form.isVisible && form.fieldCount > 0);
  }

  highlightForm(index) {
    this.stopHighlight();

    if (index >= 0 && index < this.forms.length) {
      const form = this.forms[index];
      if (form.isVisible) {
        form.element.classList.add('ai-form-highlight');
        this.highlightedForms.push(form.element);

        form.element.scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });
      }
    }
  }

  stopHighlight() {
    this.highlightedForms.forEach(form => {
      form.classList.remove('ai-form-highlight');
    });
    this.highlightedForms = [];
  }

  async fillForm(formIndex, userText) {
    try {
      if (formIndex < 0 || formIndex >= this.forms.length) {
        throw new Error('无效的表单索引');
      }

      const formData = this.forms[formIndex];
      if (!formData.isVisible) {
        throw new Error('选择的表单不可见');
      }

      this.highlightForm(formIndex);

      const formHTML = formData.element.outerHTML;
      const aiResult = await this.callAIAPI(userText, formHTML);

      if (!aiResult.success) {
        throw new Error(aiResult.error);
      }

      const fillResult = await this.fillFormData(formData.element, aiResult.data);

      setTimeout(() => {
        this.stopHighlight();
      }, 3000);

      return {
        success: true,
        filledFields: fillResult.filledFields,
        errors: fillResult.errors,
        totalFields: formData.fieldCount
      };

    } catch (error) {
      console.error('填写表单失败:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async callAIAPI(userText, formHTML) {
    try {
      const { apiKey } = await this.getStorageData(['apiKey']);

      if (!apiKey) {
        throw new Error('未配置API密钥，请在插件设置中添加DeepSeek API密钥');
      }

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
  "字段名2": "值2"
}

注意：
1. 字段名应该与表单中的label、name、placeholder或其他标识符匹配
2. 值应该是从用户文本中提取的相应信息
3. 如果某个字段在文本中没有找到对应信息，不要包含该字段
4. 只返回JSON，不要包含其他文字或解释`;
  }

  parseAIResponse(content) {
    try {
      return JSON.parse(content);
    } catch (error) {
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

  async fillFormData(form, fieldData) {
    const filledFields = [];
    const errors = [];

    try {
      const inputs = form.querySelectorAll('input, textarea, select');

      for (const input of inputs) {
        if (!this.isInputVisible(input)) continue;

        try {
          const fieldName = this.getFieldIdentifier(input);
          const value = this.findMatchingValue(fieldName, fieldData);

          if (value !== null) {
            await this.fillInput(input, value);
            filledFields.push(fieldName);
          }
        } catch (error) {
          const fieldName = this.getFieldIdentifier(input);
          errors.push(`字段 ${fieldName} 填写失败: ${error.message}`);
        }
      }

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
    const candidates = [
      input.name,
      input.id,
      input.getAttribute('data-name'),
      input.getAttribute('data-field'),
      input.placeholder,
      input.getAttribute('aria-label'),
      input.getAttribute('title')
    ];

    const label = this.getFieldLabel(input);
    if (label) {
      candidates.push(label.trim());
    }

    for (const candidate of candidates) {
      if (candidate && candidate.trim()) {
        return candidate.trim();
      }
    }

    return input.type || 'unknown';
  }

  findMatchingValue(fieldName, fieldData) {
    if (fieldData[fieldName] !== undefined) {
      return fieldData[fieldName];
    }

    const normalizedField = fieldName.toLowerCase().replace(/\s+/g, '');

    for (const [key, value] of Object.entries(fieldData)) {
      const normalizedKey = key.toLowerCase().replace(/\s+/g, '');

      if (normalizedKey === normalizedField) {
        return value;
      }

      if (normalizedKey.includes(normalizedField) || normalizedField.includes(normalizedKey)) {
        return value;
      }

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

      for (const [_standard, variations] of Object.entries(mappings)) {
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
      this.fillSelect(input, value);
    } else if (input.tagName === 'TEXTAREA') {
      input.value = value;
      this.triggerInputEvents(input);
    } else {
      this.fillInputElement(input, value);
    }
  }

  fillSelect(select, value) {
    const options = select.querySelectorAll('option');
    let optionFound = false;

    for (const option of options) {
      const optionText = option.textContent.trim();
      const optionValue = option.value;

      if (optionValue === value ||
          optionText === value ||
          optionValue.toLowerCase() === value.toLowerCase() ||
          optionText.toLowerCase() === value.toLowerCase()) {
        option.selected = true;
        this.triggerInputEvents(select);
        optionFound = true;
        break;
      }
    }

    if (!optionFound) {
      const searchValue = value.toLowerCase();
      for (const option of options) {
        const optionText = option.textContent.toLowerCase();
        const optionValue = option.value.toLowerCase();

        if (optionText.includes(searchValue) || optionValue.includes(searchValue)) {
          option.selected = true;
          this.triggerInputEvents(select);
          break;
        }
      }
    }
  }

  fillInputElement(input, value) {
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
        this.fillRadio(input, value);
        break;

      case 'checkbox':
        this.fillCheckbox(input, value);
        break;

      case 'file':
      case 'hidden':
      case 'submit':
      case 'button':
      case 'reset':
      case 'image':
        break;

      default:
        if (input.value !== undefined) {
          input.value = value;
          this.triggerInputEvents(input);
        }
    }
  }

  fillRadio(input, value) {
    const radios = input.form?.querySelectorAll(`input[type="radio"][name="${input.name}"]`) || [input];
    let radioFound = false;

    for (const radio of radios) {
      if (radio.value === value || radio.value.toLowerCase() === value.toLowerCase()) {
        radio.checked = true;
        this.triggerInputEvents(radio);
        radioFound = true;
        break;
      }
    }

    if (!radioFound) {
      for (const radio of radios) {
        const label = this.getFieldLabel(radio);
        if (label && label.trim() === value) {
          radio.checked = true;
          this.triggerInputEvents(radio);
          break;
        }
      }
    }
  }

  fillCheckbox(input, value) {
    const boolValue = this.parseBooleanValue(value);
    if (boolValue !== null) {
      input.checked = boolValue;
      this.triggerInputEvents(input);
    } else if (Array.isArray(value)) {
      const checkboxes = input.form?.querySelectorAll(`input[type="checkbox"][name="${input.name}"]`) || [input];

      for (const checkbox of checkboxes) {
        if (value.includes(checkbox.value) ||
            value.some(v => v.toLowerCase() === checkbox.value.toLowerCase())) {
          checkbox.checked = true;
          this.triggerInputEvents(checkbox);
        }
      }
    }
  }

  parseBooleanValue(value) {
    if (typeof value === 'boolean') return value;

    const stringValue = String(value).toLowerCase().trim();
    const trueValues = ['true', '1', 'yes', 'y', '是', 't', 'on', '✓'];
    const falseValues = ['false', '0', 'no', 'n', '否', 'f', 'off', '✗'];

    if (trueValues.includes(stringValue)) return true;
    if (falseValues.includes(stringValue)) return false;

    return null;
  }

  triggerInputEvents(input) {
    const events = ['input', 'change', 'blur'];
    events.forEach(eventType => {
      input.dispatchEvent(new Event(eventType, { bubbles: true, cancelable: true }));
    });
  }

  dispatchFormEvents(form) {
    form.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

    setTimeout(() => {
      form.dispatchEvent(new CustomEvent('formFilled', {
        bubbles: true,
        detail: { timestamp: Date.now() }
      }));
    }, 100);
  }

  async getStorageData(keys) {
    return new Promise((resolve) => {
      chrome.storage.sync.get(keys, (result) => resolve(result));
    });
  }
}

// 添加CSS样式
const style = document.createElement('style');
style.textContent = `
.ai-form-highlight {
  outline: 3px solid #667eea !important;
  outline-offset: 2px !important;
  background-color: rgba(102, 126, 234, 0.1) !important;
  position: relative !important;
  animation: aiFormPulse 2s ease-in-out infinite !important;
}

@keyframes aiFormPulse {
  0%, 100% { outline-color: #667eea !important; }
  50% { outline-color: #764ba2 !important; }
}

.ai-form-highlight::before {
  content: '🤖 AI正在填写此表单';
  position: absolute;
  top: -35px;
  left: 50%;
  transform: translateX(-50%);
  background: #667eea;
  color: white;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 12px;
  white-space: nowrap;
  z-index: 10000;
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
}
`;
document.head.appendChild(style);

// 初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new AIFormFiller();
  });
} else {
  new AIFormFiller();
}