// 后台脚本 - 插件生命周期管理

// 插件安装时的处理
chrome.runtime.onInstalled.addListener(() => {
  console.log('AI Form Filler 插件已安装');
});

// 插件启动时的处理
chrome.runtime.onStartup.addListener(() => {
  console.log('AI Form Filler 插件已启动');
});

// 处理来自content script或其他页面脚本的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background收到消息:', request.action);

  // 这里可以添加需要background处理的逻辑
  // 比如跨标签页通信、API调用限制等

  return true; // 保持消息通道开放
});