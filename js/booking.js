(() => {
  'use strict';

  const STORAGE_KEY = 'noir_bookings_v1';
  const OPEN_MIN = 8 * 60 + 30;  // 08:30
  const CLOSE_MIN = 16 * 60;     // 16:00

  const SERVICES = [
    { id: 'balayage', category: 'Barvení & melír', name: 'Balayage', durationLabel: '3 – 3,5 hod', durationMin: 180, priceLabel: 'od 2 900 Kč' },
    { id: 'balayage-refresh', category: 'Barvení & melír', name: 'Balayage refresh', durationLabel: 'cca 2,5 hod', durationMin: 150, priceLabel: 'od 2 200 Kč' },
    { id: 'mikromelir', category: 'Barvení & melír', name: 'Mikromelír / Babylights', durationLabel: 'cca 2,5 hod', durationMin: 150, priceLabel: 'od 1 900 Kč' },
    { id: 'barveni', category: 'Barvení & melír', name: 'Barvení / Tónování', durationLabel: 'cca 2 hod', durationMin: 120, priceLabel: 'od 1 400 Kč' },
    { id: 'damsky-strih', category: 'Střihy', name: 'Dámský střih', durationLabel: 'cca 60 min', durationMin: 60, priceLabel: 'od 650 Kč' },
    { id: 'strih-foukana', category: 'Střihy', name: 'Střih & foukaná', durationLabel: 'cca 60 min', durationMin: 60, priceLabel: 'od 850 Kč' },
    { id: 'pixie-promena', category: 'Střihy', name: 'Proměna / Pixie střih', durationLabel: 'cca 90 min', durationMin: 90, priceLabel: 'od 950 Kč' },
    { id: 'svatebni-uces', category: 'Účesy & svatby', name: 'Svatební účes vč. zkoušky', durationLabel: 'cca 2,5 hod', durationMin: 150, priceLabel: 'od 2 500 Kč' },
    { id: 'spolecensky-uces', category: 'Účesy & svatby', name: 'Společenský účes', durationLabel: 'cca 60 min', durationMin: 60, priceLabel: 'od 900 Kč' },
    { id: 'pleteni', category: 'Účesy & svatby', name: 'Pletení & copánky', durationLabel: 'cca 45 min', durationMin: 45, priceLabel: 'od 400 Kč' },
    { id: 'liceni', category: 'Líčení', name: 'Společenské & glamour líčení', durationLabel: 'cca 60 min', durationMin: 60, priceLabel: 'od 800 Kč' }
  ];

  const MONTHS_CS = [
    'leden', 'únor', 'březen', 'duben', 'květen', 'červen',
    'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'
  ];

  const state = {
    step: 1,
    service: null,
    dateStr: null, // YYYY-MM-DD
    timeMin: null, // minutes from midnight
    viewYear: new Date().getFullYear(),
    viewMonth: new Date().getMonth(),
    lastConfirmed: null
  };

  // DOM elements
  const servicesGrid = document.getElementById('booking-services-grid');
  const selectionBar = document.getElementById('booking-selection-bar');
  const sumService = document.getElementById('summary-service');
  const sumDate = document.getElementById('summary-date');
  const sumTime = document.getElementById('summary-time');

  const calPrev = document.getElementById('cal-prev');
  const calNext = document.getElementById('cal-next');
  const calMonthLabel = document.getElementById('cal-month-label');
  const calendarGrid = document.getElementById('calendar-grid');

  const slotsIntro = document.getElementById('slots-intro');
  const slotsGrid = document.getElementById('slots-grid');

  const bookingForm = document.getElementById('booking-form');
  const confirmSummary = document.getElementById('confirm-summary');
  const downloadIcsBtn = document.getElementById('download-ics-btn');
  const newBookingBtn = document.getElementById('new-booking-btn');

  if (!servicesGrid) return;

  // Helpers
  const pad2 = (n) => String(n).padStart(2, '0');
  const toDateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const fmtTime = (min) => `${Math.floor(min / 60)}:${pad2(min % 60)}`;
  const fmtDateCs = (dateStr) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const weekdays = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
    return `${weekdays[dt.getDay()]} ${d}. ${m}. ${y}`;
  };

  const loadBookings = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const saveBooking = (record) => {
    const list = loadBookings();
    list.push(record);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors in restricted modes
    }
  };

  // Deterministic pseudo-random seeded busy blocks per date (leaves room for long services)
  const getSeededBusyBlocks = (dateStr) => {
    let hash = 2166136261;
    for (let i = 0; i < dateStr.length; i++) {
      hash ^= dateStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const candidates = [
      [{ startMin: OPEN_MIN, endMin: OPEN_MIN + 90 }],               // 08:30-10:00 (leaves 10:00-16:00 open)
      [{ startMin: OPEN_MIN + 210, endMin: OPEN_MIN + 300 }],        // 12:00-13:30 (leaves 08:30-12:00 open)
      [{ startMin: OPEN_MIN + 330, endMin: OPEN_MIN + 420 }],        // 14:00-15:30 (leaves 08:30-14:00 open)
      [
        { startMin: OPEN_MIN, endMin: OPEN_MIN + 60 },               // 08:30-09:30
        { startMin: OPEN_MIN + 270, endMin: OPEN_MIN + 330 }         // 13:00-14:00 (leaves 09:30-13:00 open)
      ]
    ];
    return candidates[Math.abs(hash) % candidates.length];
  };

  const isSlotBlocked = (dateStr, startMin, durationMin) => {
    const endMin = startMin + durationMin;
    if (endMin > CLOSE_MIN) return true;

    // Past time check if dateStr is today
    const now = new Date();
    if (dateStr === toDateStr(now)) {
      const nowMin = now.getHours() * 60 + now.getMinutes() + 30;
      if (startMin < nowMin) return true;
    }

    const userBookings = loadBookings().filter((b) => b.dateStr === dateStr);
    const seeded = getSeededBusyBlocks(dateStr);
    const allBusy = userBookings.concat(seeded);

    return allBusy.some((b) => startMin < b.endMin && endMin > b.startMin);
  };

  const updateSelectionBar = () => {
    if (state.step === 5 || (!state.service && !state.dateStr)) {
      selectionBar.hidden = true;
      return;
    }
    selectionBar.hidden = false;
    sumService.textContent = state.service
      ? `Služba: ${state.service.name} (${state.service.durationLabel}, ${state.service.priceLabel})`
      : '';
    sumDate.textContent = state.dateStr ? `Datum: ${fmtDateCs(state.dateStr)}` : '';
    sumTime.textContent = state.timeMin !== null ? `Čas: ${fmtTime(state.timeMin)}` : '';
  };

  const goToStep = (stepNum) => {
    state.step = stepNum;
    document.querySelectorAll('.booking-pane').forEach((pane) => {
      const match = Number(pane.dataset.step) === stepNum;
      pane.classList.toggle('is-active', match);
      pane.hidden = !match;
    });
    document.querySelectorAll('.booking-step-ind').forEach((ind) => {
      const n = Number(ind.dataset.stepInd);
      ind.classList.toggle('is-active', n === stepNum);
      ind.classList.toggle('is-done', n < stepNum);
    });
    updateSelectionBar();
  };

  // Step 1: Services
  const renderServices = () => {
    servicesGrid.innerHTML = '';
    SERVICES.forEach((srv) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bk-service-card';
      if (state.service && state.service.id === srv.id) {
        btn.classList.add('is-selected');
      }
      btn.innerHTML = `
        <div>
          <div class="bk-card-cat">${srv.category}</div>
          <div class="bk-card-name">${srv.name}</div>
        </div>
        <div class="bk-card-foot">
          <span>${srv.durationLabel}</span>
          <strong>${srv.priceLabel}</strong>
        </div>
      `;
      btn.addEventListener('click', () => {
        state.service = srv;
        state.timeMin = null;
        renderServices();
        renderCalendar();
        goToStep(2);
      });
      servicesGrid.appendChild(btn);
    });
  };

  // Step 2: Custom Calendar
  const renderCalendar = () => {
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const minMonthIdx = now.getFullYear() * 12 + now.getMonth();
    const maxMonthIdx = minMonthIdx + 4;
    const curMonthIdx = state.viewYear * 12 + state.viewMonth;

    calPrev.disabled = curMonthIdx <= minMonthIdx;
    calNext.disabled = curMonthIdx >= maxMonthIdx;
    calMonthLabel.textContent = `${MONTHS_CS[state.viewMonth]} ${state.viewYear}`;

    calendarGrid.innerHTML = '';

    const firstDay = new Date(state.viewYear, state.viewMonth, 1);
    const offset = (firstDay.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();

    for (let i = 0; i < offset; i++) {
      const empty = document.createElement('span');
      empty.className = 'cal-empty';
      calendarGrid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(state.viewYear, state.viewMonth, day);
      const dow = dt.getDay(); // 0=Sun, 6=Sat
      const isWeekend = dow === 0 || dow === 6;
      const isPast = dt < todayMidnight;
      const dStr = toDateStr(dt);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      btn.textContent = String(day);
      btn.setAttribute('aria-label', fmtDateCs(dStr));

      if (dStr === toDateStr(todayMidnight)) btn.classList.add('is-today');
      if (state.dateStr === dStr) btn.classList.add('is-selected');

      if (isWeekend || isPast) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', () => {
          state.dateStr = dStr;
          state.timeMin = null;
          renderCalendar();
          renderSlots();
          goToStep(3);
        });
      }
      calendarGrid.appendChild(btn);
    }
  };

  calPrev.addEventListener('click', () => {
    state.viewMonth -= 1;
    if (state.viewMonth < 0) {
      state.viewMonth = 11;
      state.viewYear -= 1;
    }
    renderCalendar();
  });

  calNext.addEventListener('click', () => {
    state.viewMonth += 1;
    if (state.viewMonth > 11) {
      state.viewMonth = 0;
      state.viewYear += 1;
    }
    renderCalendar();
  });

  // Step 3: Time slots
  const renderSlots = () => {
    if (!state.service || !state.dateStr) return;
    slotsIntro.textContent = `${fmtDateCs(state.dateStr)} · délka úkonu ${state.service.durationLabel} (otevřeno 8:30 – 16:00).`;
    slotsGrid.innerHTML = '';

    let offeredCount = 0;
    for (let min = OPEN_MIN; min < CLOSE_MIN; min += 30) {
      if (min + state.service.durationMin > CLOSE_MIN) continue;
      offeredCount++;

      const blocked = isSlotBlocked(state.dateStr, min, state.service.durationMin);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slot-btn';
      if (state.timeMin === min) btn.classList.add('is-selected');
      btn.disabled = blocked;
      btn.innerHTML = `
        <span>${fmtTime(min)}</span>
        <span class="slot-sub">${blocked ? 'Obsazeno' : 'Volný'}</span>
      `;
      if (!blocked) {
        btn.addEventListener('click', () => {
          state.timeMin = min;
          renderSlots();
          goToStep(4);
        });
      }
      slotsGrid.appendChild(btn);
    }

    if (offeredCount === 0) {
      slotsGrid.innerHTML = '<p>Pro tuto službu již v daném dni není dostatečné časové okno.</p>';
    }
  };

  // Back buttons
  document.querySelectorAll('.btn-back').forEach((btn) => {
    btn.addEventListener('click', () => {
      goToStep(Number(btn.dataset.goto));
    });
  });

  // Step 4: Form validation & submit
  const setErr = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
  };

  bookingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.service || !state.dateStr || state.timeMin === null) return;

    const name = document.getElementById('bk-name').value.trim();
    const phone = document.getElementById('bk-phone').value.trim();
    const email = document.getElementById('bk-email').value.trim();
    const note = document.getElementById('bk-note').value.trim();
    const stornoOk = document.getElementById('bk-storno').checked;

    let valid = true;
    setErr('err-name', '');
    setErr('err-phone', '');
    setErr('err-email', '');
    setErr('err-storno', '');

    if (name.length < 2) {
      setErr('err-name', 'Zadejte prosím své jméno a příjmení.');
      valid = false;
    }
    if (phone.replace(/\D/g, '').length < 9) {
      setErr('err-phone', 'Zadejte prosím platné telefonní číslo (min. 9 číslic).');
      valid = false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErr('err-email', 'Zadejte prosím platnou e-mailovou adresu.');
      valid = false;
    }
    if (!stornoOk) {
      setErr('err-storno', 'Pro odeslání rezervace je potřeba souhlasit se storno podmínkami.');
      valid = false;
    }

    if (!valid) return;

    const bookingRecord = {
      id: `noir-${Date.now()}`,
      serviceId: state.service.id,
      serviceName: state.service.name,
      priceLabel: state.service.priceLabel,
      durationLabel: state.service.durationLabel,
      durationMin: state.service.durationMin,
      dateStr: state.dateStr,
      startMin: state.timeMin,
      endMin: state.timeMin + state.service.durationMin,
      name,
      phone,
      email,
      note
    };

    saveBooking(bookingRecord);
    state.lastConfirmed = bookingRecord;

    const rows = [
      ['Služba', `${bookingRecord.serviceName} (${bookingRecord.durationLabel})`],
      ['Orientační cena', bookingRecord.priceLabel],
      ['Datum', fmtDateCs(bookingRecord.dateStr)],
      ['Čas', `${fmtTime(bookingRecord.startMin)} – ${fmtTime(bookingRecord.endMin)}`],
      ['Jméno', bookingRecord.name],
      ['Telefon', bookingRecord.phone],
      ['E-mail', bookingRecord.email]
    ];
    if (bookingRecord.note) rows.push(['Poznámka', bookingRecord.note]);

    confirmSummary.innerHTML = rows
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`)
      .join('');

    goToStep(5);
  });

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  // Step 5: ICS calendar export
  const toIcsDateTime = (dateStr, totalMin) => {
    const compact = dateStr.replace(/-/g, '');
    const hh = pad2(Math.floor(totalMin / 60));
    const mm = pad2(totalMin % 60);
    return `${compact}T${hh}${mm}00`;
  };

  downloadIcsBtn.addEventListener('click', () => {
    const b = state.lastConfirmed;
    if (!b) return;
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Kadernicky salon Noir//Rezervace//CS',
      'BEGIN:VEVENT',
      `UID:${b.id}@salonnoir-nymburk.cz`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${toIcsDateTime(b.dateStr, b.startMin)}`,
      `DTEND:${toIcsDateTime(b.dateStr, b.endMin)}`,
      `SUMMARY:Kadeřnický salon Noir – ${b.serviceName}`,
      'LOCATION:Dlouhá třída 1714\\, 288 02 Nymburk',
      `DESCRIPTION:Klientka: ${b.name}\\nTel: ${b.phone}\\nPoznámka: ${b.note || 'bez poznámky'}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rezervace-salon-noir-${b.dateStr}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  newBookingBtn.addEventListener('click', () => {
    state.service = null;
    state.dateStr = null;
    state.timeMin = null;
    bookingForm.reset();
    renderServices();
    goToStep(1);
  });

  // Public helper for Service rows "Rezervovat" buttons
  window.noirSelectService = (serviceId) => {
    const found = SERVICES.find((s) => s.id === serviceId);
    if (!found) return;
    state.service = found;
    state.timeMin = null;
    renderServices();
    renderCalendar();
    goToStep(2);
  };

  // Init
  renderServices();
  renderCalendar();
})();
