(function () {
  const SELIX_EVENTS = [
    {
      id: "grand-opening",
      title: "Grand Opening Sale",
      badge: "Dec 25 – Jan 10",
      subtitle: "Early-bird deals, gadgets & featured SELIX.LK picks.",
      ctaText: "Explore Grand Opening",
      startAt: "2026-12-25T00:00:00+05:30",
      endAt: "2027-01-10T23:59:59+05:30",
      accent: "#1d4ed8",
      surface: "linear-gradient(135deg, #0f2137 0%, #1d4ed8 100%)"
    },
    {
      id: "0101-sale",
      title: "01.01 Sale",
      badge: "Jan 01 – Jan 05",
      subtitle: "New Year flash offers & limited-window drops.",
      ctaText: "Shop 01.01 Sale",
      startAt: "2027-01-01T00:00:00+05:30",
      endAt: "2027-01-05T23:59:59+05:30",
      accent: "#0f766e",
      surface: "linear-gradient(135deg, #0f172a 0%, #0f766e 100%)"
    }
  ];

  function getSelixEventState(ev, nowMs = Date.now()) {
    const startMs = new Date(ev.startAt).getTime();
    const endMs = new Date(ev.endAt).getTime();
    if (nowMs < startMs) {
      return { phase: "upcoming", targetMs: startMs, label: "Starts in" };
    }
    if (nowMs <= endMs) {
      return { phase: "live", targetMs: endMs, label: "Ends in" };
    }
    return { phase: "ended", targetMs: endMs, label: "Ended" };
  }

  function formatCountdownParts(diffMs) {
    const safe = Math.max(0, Number(diffMs) || 0);
    const totalSec = Math.floor(safe / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return { d: pad(d), h: pad(h), m: pad(m), s: pad(s) };
  }

  function getProductEventPrice(product, eventId, nowMs = Date.now()) {
    const regular = Math.max(0, Number(product?.price ?? product?.regularPrice ?? 0) || 0);
    const ev = SELIX_EVENTS.find((e) => e.id === eventId);
    if (!ev) return { price: regular, isDiscounted: false };

    const state = getSelixEventState(ev, nowMs);
    if (state.phase !== "live") return { price: regular, isDiscounted: false };

    const mapPrice = Number(product?.eventPrices?.[eventId]);
    const fallbackSale = Number(product?.salePrice);
    const candidate = Number.isFinite(mapPrice) && mapPrice > 0
      ? mapPrice
      : (Number.isFinite(fallbackSale) && fallbackSale > 0 ? fallbackSale : regular);

    return {
      price: Math.min(regular || candidate, candidate),
      isDiscounted: candidate > 0 && candidate < regular
    };
  }

  function productMatchesEvent(product, eventId) {
    if (!product || !eventId) return false;
    const tags = Array.isArray(product.events)
      ? product.events
      : (Array.isArray(product.eventTags) ? product.eventTags : []);
    if (tags.includes(eventId)) return true;
    if (product.eventId === eventId) return true;
    return product.eventPrices && Object.prototype.hasOwnProperty.call(product.eventPrices, eventId);
  }

  function mountHomeEventStrip(containerId = "selixEventStrip") {
    const host = document.getElementById(containerId);
    if (!host) return;

    const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));

    host.innerHTML = `
      <style>
        .slx-ev-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 16px 0 22px; }
        @media (max-width: 720px) { .slx-ev-grid { grid-template-columns: 1fr; } }
        .slx-ev-card { border-radius: 14px; padding: 18px 20px; color: #fff; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; box-shadow: 0 10px 24px rgba(15, 33, 55, 0.12); }
        .slx-ev-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
        .slx-ev-pill { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.28); padding: 4px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
        .slx-ev-title { margin: 8px 0 4px; font-size: 1.25rem; font-weight: 900; }
        .slx-ev-sub { margin: 0; font-size: 0.88rem; color: rgba(255,255,255,0.88); }
        .slx-ev-cd { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 0.8rem; }
        .slx-ev-cd span.box { background: rgba(15, 23, 42, 0.45); padding: 5px 8px; border-radius: 8px; font-weight: 800; min-width: 52px; text-align: center; }
        .slx-ev-btn { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; background: #fff; color: #0f172a; font-weight: 800; font-size: 0.88rem; padding: 9px 14px; border-radius: 9px; align-self: flex-start; }
      </style>
      <div class="slx-ev-grid">
        ${SELIX_EVENTS.map((ev) => `
          <div class="slx-ev-card" style="background:${ev.surface};" data-ev-id="${esc(ev.id)}">
            <div>
              <div class="slx-ev-top">
                <span class="slx-ev-pill">${esc(ev.badge)}</span>
                <span class="slx-ev-pill" data-ev-phase>Loading</span>
              </div>
              <h3 class="slx-ev-title">${esc(ev.title)}</h3>
              <p class="slx-ev-sub">${esc(ev.subtitle)}</p>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
              <div class="slx-ev-cd" data-ev-timer></div>
              <a class="slx-ev-btn" href="event.html?event=${encodeURIComponent(ev.id)}">${esc(ev.ctaText)} &rarr;</a>
            </div>
          </div>
        `).join("")}
      </div>
    `;

    const tick = () => {
      const now = Date.now();
      SELIX_EVENTS.forEach((ev) => {
        const card = host.querySelector(`[data-ev-id="${ev.id}"]`);
        if (!card) return;
        const st = getSelixEventState(ev, now);
        const phaseEl = card.querySelector("[data-ev-phase]");
        const timerEl = card.querySelector("[data-ev-timer]");
        if (st.phase === "ended") {
          phaseEl.textContent = "Ended";
          timerEl.innerHTML = `<span class="box">Sale Closed</span>`;
          return;
        }
        const p = formatCountdownParts(st.targetMs - now);
        phaseEl.textContent = st.phase === "live" ? "Live Now" : "Upcoming";
        timerEl.innerHTML = `
          <span style="opacity:0.9; font-weight:700;">${st.label}:</span>
          <span class="box">${p.d}d</span>
          <span class="box">${p.h}h</span>
          <span class="box">${p.m}m</span>
          <span class="box">${p.s}s</span>
        `;
      });
    };

    tick();
    setInterval(tick, 1000);
  }

  window.SELIX_EVENTS = SELIX_EVENTS;
  window.getSelixEventState = getSelixEventState;
  window.formatCountdownParts = formatCountdownParts;
  window.getProductEventPrice = getProductEventPrice;
  window.productMatchesEvent = productMatchesEvent;
  window.mountHomeEventStrip = mountHomeEventStrip;
})();
