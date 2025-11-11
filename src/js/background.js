// 后台脚本 - 处理插件图标点击事件
chrome.action.onClicked.addListener((tab) => {
  // 向内容脚本发送消息，显示/隐藏表单填写器
  chrome.tabs.sendMessage(tab.id, {
    action: 'toggleFiller'
  }).catch(error => {
    console.log('Error sending message to content script:', error);
  });
});