// Use the browser's desktop platform when it is available. The radio group
// works independently of this hint and keeps the browser's native key behavior.
const browserPlatform = navigator.userAgentData?.platform || navigator.platform || '';
const isMobile = navigator.userAgentData?.mobile
  || /Android|iPhone|iPad|iPod/.test(navigator.userAgent)
  || (browserPlatform === 'MacIntel' && navigator.maxTouchPoints > 1);
const desktopPlatform = /^(win)/i.test(browserPlatform) ? 'windows'
  : /^(mac)/i.test(browserPlatform) ? 'macos'
  : /^linux/i.test(browserPlatform) ? 'linux'
  : '';

if (!isMobile && desktopPlatform) {
  const radio = document.getElementById(`platform-${desktopPlatform}`);
  radio.checked = true;
}
