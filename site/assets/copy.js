/* global document, window */
const copyButton = document.querySelector('#copy');
const commands = document.querySelector('#commands');
const status = document.querySelector('#copy-status');

if (navigator.clipboard) {
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(commands.textContent);
      copyButton.textContent = 'Copied';
      status.textContent = 'Quickstart commands copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(commands);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyButton.textContent = 'Copy selection';
      status.textContent = 'Commands selected. Use your browser’s copy command.';
    }
  });
}
