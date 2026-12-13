(function () {
  var container = document.getElementById('donation-hub');
  if (!container) return;

  var scriptEl = document.currentScript;
  var origin = scriptEl && scriptEl.src ? new URL(scriptEl.src).origin : window.location.origin;

  var project = container.getAttribute('data-project') || 'default-project';
  var name = container.getAttribute('data-name') || '';
  var title = container.getAttribute('data-title') || '';

  var userName = container.getAttribute('data-user-name') || '';
  var userUsername = container.getAttribute('data-user-username') || '';
  var userEmail = container.getAttribute('data-user-email') || '';
  var userPhone = container.getAttribute('data-user-phone') || '';

  var params = new URLSearchParams({ project: project });
  if (name) params.set('name', name);
  if (title) params.set('title', title);
  if (userName) params.set('user_name', userName);
  if (userUsername) params.set('user_username', userUsername);
  if (userEmail) params.set('user_email', userEmail);
  if (userPhone) params.set('user_phone', userPhone);

  var iframe = document.createElement('iframe');
  iframe.src = origin + '/embed?' + params.toString();
  iframe.style.width = '100%';
  iframe.style.border = 'none';
  iframe.style.minHeight = '700px';
  iframe.style.background = 'transparent';
  iframe.setAttribute('loading', 'lazy');
  iframe.setAttribute('title', 'Donation Panel');

  container.innerHTML = '';
  container.appendChild(iframe);

  window.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'donation-hub-resize' && event.data.projectId === project) {
      iframe.style.height = Math.max(520, Number(event.data.height) + 12) + 'px';
    }
  });
})();
