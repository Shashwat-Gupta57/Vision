// Starts downloads the page asks for. Only Google's photo hosts are accepted.
const isPhotoUrl = (text) => {
  try {
    const { protocol, hostname } = new URL(text);
    return protocol === 'https:' && /(^|\.)(googleusercontent\.com|usercontent\.google\.com)$/.test(hostname);
  } catch {
    return false;
  }
};

async function startDownloads(urls) {
  if (!chrome.downloads) return { started: 0, error: 'this browser does not let extensions download files' };
  let started = 0;
  let error = '';
  for (const url of urls) {
    try {
      if (!isPhotoUrl(url)) throw new Error('not a Google photo address');
      await chrome.downloads.download({ url });
      started++;
    } catch (e) {
      error = e.message;
    }
  }
  return { started, error };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'download' || !Array.isArray(message.urls)) return false;
  startDownloads(message.urls).then(reply);
  return true; // reply later
});
