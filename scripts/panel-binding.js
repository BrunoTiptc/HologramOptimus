// Non-module fallback to ensure panel toggle works even if module binding fails
(function(){
  function bind() {
    const panelBtn = document.getElementById('panel-btn');
    const closeBtn = document.getElementById('panel-close-btn');
    const backdrop = document.getElementById('panel-backdrop');
    const drawer   = document.getElementById('panel-drawer');
    function toggle() {
      if (!drawer || !backdrop) return;
      const open = drawer.classList.toggle('open');
      backdrop.classList.toggle('open', open);
    }
    if (panelBtn) panelBtn.addEventListener('click', toggle);
    if (closeBtn) closeBtn.addEventListener('click', toggle);
    if (backdrop) backdrop.addEventListener('click', toggle);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
