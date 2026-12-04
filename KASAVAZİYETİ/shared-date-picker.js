(function () {
  function today() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  function inputIso(input) {
    return input.dataset.iso || '';
  }
  function displayValue(input) {
    return input.value || input.textContent.trim() || '—';
  }

  function init(root) {
    const start = root.querySelector('[data-date-start]');
    const end = root.querySelector('[data-date-end]');
    if (!start) return;
    const singleDate = !end;

    const slicers = document.querySelector('[data-date-slicers]');
    const hostDocument = window.top.document;
    const drawer = hostDocument.createElement('section');
    drawer.className = 'shared-date-drawer';
    drawer.hidden = true;
    const endTargetMarkup = end ? `
          <button type="button" class="shared-date-drawer__target" data-date-drawer-target="end">
            <span>Bitiş</span>
            <strong data-date-drawer-end></strong>
            <i class="bi bi-calendar3 shared-date-drawer__calendar-icon" aria-hidden="true"></i>
          </button>` : '';
    drawer.innerHTML = `
      <div class="shared-date-drawer__backdrop" data-date-close></div>
      <div class="shared-date-drawer__panel" role="dialog" aria-modal="true" aria-label="Tarih seç">
        <div class="shared-date-drawer__heading">
          <span class="shared-date-drawer__eyebrow">TARİH FİLTRESİ</span>
          <h2 data-date-drawer-title>Tarih seçin</h2>
        </div>
        <div class="shared-date-drawer__summary">
          <span>Seçilecek tarih</span>
          <div class="shared-date-drawer__targets">
            <button type="button" class="shared-date-drawer__target" data-date-drawer-target="start">
              <span>${singleDate ? 'Tarih' : 'Başlangıç'}</span>
              <strong data-date-drawer-start></strong>
              <i class="bi bi-calendar3 shared-date-drawer__calendar-icon" aria-hidden="true"></i>
            </button>
            ${endTargetMarkup}
          </div>
        </div>
        <div class="shared-date-drawer__slicers"></div>
        <button class="shared-date-drawer__apply" type="button" data-date-apply>Göster</button>
      </div>`;
    if (!hostDocument.getElementById('shared-date-picker-style')) {
      const style = hostDocument.createElement('style');
      style.id = 'shared-date-picker-style';
      style.textContent = `
        .shared-date-drawer{position:fixed;inset:0;z-index:2147483647;visibility:hidden;pointer-events:none}
        .shared-date-drawer.is-open{visibility:visible;pointer-events:auto}
        body.shared-date-drawer-open{--shared-date-drawer-width:min(72vw,760px);padding-right:var(--shared-date-drawer-width);transition:padding-right .22s ease}
        body:not(.shared-date-drawer-open){transition:padding-right .22s ease}
        .shared-date-drawer__backdrop{position:absolute;inset:0;opacity:0;background:#20384930;transition:opacity .22s ease}
        .shared-date-drawer.is-open .shared-date-drawer__backdrop{opacity:1}
        .shared-date-drawer__panel{position:absolute;top:0;right:0;bottom:0;width:min(72vw,760px);min-width:420px;max-width:none;height:100%;overflow:auto;display:grid;align-content:start;gap:14px;padding:15px 20px 38px;border:1px solid #cbd5e5;border-radius:0 0 10px 10px;border-right:0;background:#fff;box-shadow:-10px 0 28px #2038492b;transform:translateX(100%);transition:transform .22s ease;font:14px/1.5 "Open Sans",Arial,sans-serif;color:#28343d}
        .shared-date-drawer.is-open .shared-date-drawer__panel{transform:translateX(0)}
        .shared-date-drawer__heading{display:none}
        .shared-date-drawer__summary{display:grid;gap:5px;padding:6px 0 8px;border-bottom:1px solid #dce2e6;color:#697780;font-size:11px;font-weight:600}
        .shared-date-drawer__targets{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
        .shared-date-drawer__target{position:relative;display:block;width:170px;height:40px;min-height:40px;padding:17px 38px 6px 10px;border:1px solid #aebdca;border-radius:5px;color:#203849;background:#fff;text-align:left;cursor:pointer;font:600 12px/1.1 "Open Sans",Arial,sans-serif;transition:border-color .15s ease,box-shadow .15s ease}
        .shared-date-drawer__calendar-icon{position:absolute;top:-1px;right:-1px;bottom:-1px;display:grid;width:34px;place-items:center;border-radius:0 5px 5px 0;color:#fff;background:#d50032;font-size:15px;line-height:1}
        .shared-date-drawer__target span{position:absolute;top:5px;left:10px;color:#42515c;font-size:9px;font-weight:700;line-height:1}
        .shared-date-drawer__target strong{display:block;color:#203849;font-size:12px;font-weight:600;line-height:1.1}
        .shared-date-drawer__target.is-active{border-color:#d50032;box-shadow:0 0 0 1px #d50032}
        .shared-date-drawer__slicers{display:grid;gap:12px}
        .shared-date-drawer__slicers .slicer-group{display:grid;gap:0;padding:0;border:0;border-radius:0;background:#fff}
        .shared-date-drawer__slicers .slicer-group:first-child{position:relative}
        .shared-date-drawer__slicers .slicer-label{display:none}
        .shared-date-drawer__slicers .slicer-row{display:flex;flex-wrap:nowrap;gap:2px}
        .shared-date-drawer__slicers .slicer-group:nth-child(1) .slicer-row{margin-bottom:6px}
        .shared-date-drawer__slicers .slicer-group.date-year-range .slicer-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:2px;margin-bottom:6px}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-row{display:grid;grid-template-columns:repeat(13,minmax(0,1fr));gap:0}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-row{overflow:hidden;border:1px solid #d5deea;border-radius:8px}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-row::before{content:'Ay';display:flex;align-items:center;justify-content:center;min-height:68px;border-right:1px solid #d5deea;color:#203849;background:#fff;font-size:18px}
        .shared-date-drawer__slicers .slicer-button{min-width:0;min-height:54px;padding:8px 10px;border:0;border-right:1px solid #d5deea;border-radius:0;color:#203849;background:#fff;font:400 18px/1 "Open Sans",Arial,sans-serif;cursor:pointer}
        .shared-date-drawer__slicers .slicer-group:nth-child(1) .slicer-button{min-width:72px;border-radius:10px 10px 0 0;background:#e8eef7}
        .shared-date-drawer__slicers .slicer-group.date-year-range .slicer-button{width:100%;min-width:0;padding:8px 4px}
        .shared-date-drawer__slicers .slicer-group:nth-child(1) .slicer-button.selected{color:#fff;background:#d50032}
        .shared-date-drawer__slicers .slicer-group:nth-child(1) .slicer-button.selected::before{position:absolute;top:-7px;left:50%;width:14px;height:14px;border-radius:50%;background:#fff;content:"";transform:translateX(-50%)}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-button{min-height:68px}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-button:last-child{border-right:0;border-radius:0 7px 7px 0}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-button{display:grid;align-content:center;justify-items:center;gap:3px}
        .shared-date-drawer__slicers .month-number{font-size:20px;line-height:1}
        .shared-date-drawer__slicers .month-name{font-size:11px;line-height:1}
        .shared-date-drawer__slicers .slicer-group:nth-child(2) .slicer-button:hover{color:#fff;background:#a49a3a}
        .shared-date-drawer__slicers .slicer-button.weekend{border-color:#d50032;color:#d50032;background:#fff4f5}
        .shared-date-drawer__slicers .slicer-row.calendar-days .slicer-button:hover{border-color:#a49a3a;color:#fff;background:#a49a3a}
        .shared-date-drawer__slicers .slicer-button.today{border-color:#203849;color:#fff;background:#203849}
        .shared-date-drawer__slicers .slicer-button.today.selected{border-color:#203849;color:#fff;background:#203849}
        .shared-date-drawer__slicers .calendar-weekday{color:#d50032}
        .shared-date-drawer__slicers .slicer-row.calendar-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:0;margin-top:10px}
        .shared-date-drawer__slicers .calendar-weekday{color:#203849;background:#e8eef7;text-shadow:none;font-size:18px;font-weight:700;text-align:center}
        .shared-date-drawer__slicers .slicer-row.calendar-days .slicer-button{min-width:0;width:100%;min-height:49px;border:1px solid #cbd5e5;border-radius:0;font-size:16px}
        .shared-date-drawer__slicers .slicer-button.selected{position:relative;z-index:1;border-color:#d50032;color:#fff;background:#d50032}
        .shared-date-drawer__slicers .action-row,.shared-date-drawer__slicers #load{display:none!important}
        .shared-date-drawer__apply{width:240px;margin-top:14px;padding:14px;border:0;border-radius:6px;color:#fff;background:#d50032;cursor:pointer;font:700 18px "Open Sans",Arial,sans-serif}
        @media(max-width:600px){body.shared-date-drawer-open{--shared-date-drawer-width:100vw}.shared-date-drawer__panel{width:100vw;min-width:0;padding:12px 8px 28px}.shared-date-drawer__target{width:calc((100vw - 36px) / 2)}.shared-date-drawer__slicers .slicer-button{font-size:14px;padding:7px 4px}.shared-date-drawer__slicers .slicer-group:nth-child(1) .slicer-button{min-width:0}.shared-date-drawer__slicers .calendar-weekday{font-size:14px}.shared-date-drawer__slicers .slicer-row.calendar-days .slicer-button{font-size:13px}.shared-date-drawer__apply{width:100%}}
      `;
      hostDocument.head.appendChild(style);
    }
    if (!hostDocument.getElementById('shared-date-picker-slicers-style')) {
      const style = hostDocument.createElement('style');
      style.id = 'shared-date-picker-slicers-style';
      style.textContent = '.shared-date-drawer__slicers [data-date-slicers]{display:contents}';
      hostDocument.head.appendChild(style);
    }
    hostDocument.body.appendChild(drawer);
    const slicerHost = drawer.querySelector('.shared-date-drawer__slicers');
    const drawerTitle = drawer.querySelector('[data-date-drawer-title]');
    const drawerStart = drawer.querySelector('[data-date-drawer-start]');
    const drawerEnd = drawer.querySelector('[data-date-drawer-end]');
    const drawerTargets = [...drawer.querySelectorAll('[data-date-drawer-target]')];
    let activeTarget = singleDate ? 'start' : 'range';
    function updateSummary() {
      drawerStart.textContent = displayValue(start);
      if (drawerEnd && end) drawerEnd.textContent = displayValue(end);
      drawerTargets.forEach((target) => target.classList.toggle('is-active', target.dataset.dateDrawerTarget === activeTarget));
    }
    function updateTitle() {
      drawerTitle.textContent = singleDate
        ? 'Tarih seçin'
        : activeTarget === 'end'
        ? 'Bitiş tarihi seçin'
        : activeTarget === 'start'
          ? 'Başlangıç tarihi seçin'
          : 'Tarih aralığı seçin';
    }
    root.addEventListener('date-range-change', updateSummary);
    root.addEventListener('date-selection-change', updateSummary);
    drawerTargets.forEach((target) => target.addEventListener('click', () => {
      activeTarget = target.dataset.dateDrawerTarget;
      root.dataset.dateTarget = activeTarget;
      updateTitle();
      updateSummary();
      root.dispatchEvent(new CustomEvent('date-selection-mode-change', {
        bubbles: true,
        detail: { target: activeTarget },
      }));
    }));
    drawer.addEventListener('dblclick', closeDrawer);

    function openDrawer(target = 'range') {
      activeTarget = singleDate
        ? 'start'
        : ['start', 'end', 'range'].includes(target) ? target : 'range';
      root.dataset.dateTarget = activeTarget;
      root.dispatchEvent(new CustomEvent('date-selection-mode-change', {
        bubbles: true,
        detail: { target: activeTarget },
      }));
      if (slicers && slicers.parentElement !== slicerHost) slicerHost.appendChild(slicers);
      updateSummary();
      updateTitle();
      drawer.hidden = false;
      hostDocument.body.classList.add('shared-date-drawer-open');
      requestAnimationFrame(() => drawer.classList.add('is-open'));
    }

    function closeDrawer() {
      drawer.classList.remove('is-open');
      window.setTimeout(() => {
        if (!drawer.classList.contains('is-open')) {
          drawer.hidden = true;
          hostDocument.body.classList.remove('shared-date-drawer-open');
        }
      }, 220);
    }

    start.addEventListener('click', () => openDrawer('start'));
    if (end) end.addEventListener('click', () => openDrawer('end'));
    drawer.querySelectorAll('[data-date-close]').forEach((element) => element.addEventListener('click', closeDrawer));
    drawer.querySelector('[data-date-apply]').addEventListener('click', () => {
      const startDate = inputIso(start);
      root.dispatchEvent(new CustomEvent('date-range-change', {
        bubbles: true,
        detail: { target: activeTarget, startDate, endDate: end ? inputIso(end) : startDate },
      }));
      updateSummary();
      closeDrawer();
    });
    updateSummary();
  }

  document.querySelectorAll('[data-date-picker]').forEach(init);
})();
