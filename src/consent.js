/* Вікно згоди перед оплатою. Без JS кнопки ведуть на оплату напряму. */
(function () {
  var root = document.documentElement;
  var deadline = Date.parse(CONFIG.deadline);
  function isExpired() { return root.classList.contains('is-expired') || Date.now() > deadline; }

  if (isExpired()) {
    document.querySelectorAll('[data-cta]').forEach(function (a) { a.href = CONFIG.fallbackUrl; });
  }

  var dialog = document.getElementById('consent');
  if (!CONFIG.gate || !dialog || typeof dialog.showModal !== 'function') return;
  var box = document.getElementById('consentBox');
  var error = document.getElementById('consentError');
  var opener = null;

  function clearError() {
    error.textContent = '';
    box.removeAttribute('aria-invalid');
  }

  /* window у фазі захоплення: спрацьовує раніше за Umami, який інакше сам перейшов би за href */
  function intercept(event) {
    var link = event.target.closest && event.target.closest('[data-cta]');
    if (!link || isExpired() || (event.type === 'auxclick' && event.button !== 1)) return;
    event.preventDefault();
    event.stopPropagation();
    if (window.umami) window.umami.track(link.getAttribute('data-umami-event'));
    opener = link;
    box.checked = false;
    clearError();
    var block = link.closest('[data-tone]');
    if (block) dialog.setAttribute('data-tone', block.getAttribute('data-tone'));
    else dialog.removeAttribute('data-tone');
    dialog.showModal();
  }
  window.addEventListener('click', intercept, true);
  window.addEventListener('auxclick', intercept, true);

  box.addEventListener('change', clearError);
  document.getElementById('consentCancel').addEventListener('click', function () { dialog.close(); });
  document.getElementById('consentPay').addEventListener('click', function () {
    if (!box.checked) {
      error.textContent = 'Щоб перейти до оплати, поставте позначку.';
      box.setAttribute('aria-invalid', 'true');
      box.focus();
      return;
    }
    dialog.close();
    window.location.assign(isExpired() ? CONFIG.fallbackUrl : CONFIG.payUrl);
  });
  dialog.addEventListener('close', function () {
    if (opener) opener.focus({ preventScroll: true });
  });
})();
