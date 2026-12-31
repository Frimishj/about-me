const form = document.querySelector('#contact-form');
const status = document.querySelector('#form-status');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  status.className = '';
  status.textContent = '正在发送…';

  const payload = Object.fromEntries(new FormData(form));
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      const firstFieldError = result.fields && Object.values(result.fields)[0];
      throw new Error(firstFieldError || result.error || '发送失败，请稍后重试。');
    }
    form.reset();
    status.className = 'success';
    status.textContent = result.message;
  } catch (error) {
    status.className = 'error';
    status.textContent = error.message || '网络暂时不可用，请稍后重试。';
  } finally {
    button.disabled = false;
  }
});
