// A side panel can't show the microphone prompt in Chrome; this page asks once for the extension.
const msg = document.getElementById('msg')
navigator.mediaDevices
  .getUserMedia({ audio: true })
  .then((stream) => {
    stream.getTracks().forEach((t) => t.stop())
    msg.textContent = 'Microphone allowed. You can close this tab and ask by voice in DocuMind’s panel.'
  })
  .catch(() => {
    msg.textContent = 'The microphone was blocked. Allow it in the address bar’s site settings for this extension, then reload this page.'
  })
