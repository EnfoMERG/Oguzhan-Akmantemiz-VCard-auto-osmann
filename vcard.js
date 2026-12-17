const wallet = document.querySelector(".wallet-cover");
const walletBackground = document.querySelector(".wallet-background");
const cardPage = document.querySelector(".vcard-content");
const cardTitle = document.querySelector("#kartentitel");
const cardBadge = cardPage.querySelector(".digital-card-shimmer");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const requiredDragDistance = 180;

let walletState = "closed";
let drag = null;
let suppressTap = false;
let openingAnimations = [];

function showWallet() {
  cardPage.setAttribute("inert", "");
  document.body.classList.add("wallet-active");
  walletBackground.hidden = false;
  wallet.hidden = false;
}

async function openWallet(lift = 0) {
  if (walletState !== "closed") {
    return;
  }

  walletState = "opening";
  wallet.classList.add("is-opening");
  cardPage.classList.add("visible");

  // Start the upward slide and card expansion together, as in the original wallet.
  if (!reducedMotion.matches && typeof cardPage.animate === "function") {
    openingAnimations = [
      wallet.animate(
        [
          { transform: "translate3d(0, -" + lift + "px, 0)" },
          { transform: "translate3d(0, -110%, 0)" },
        ],
        { duration: 800, easing: "cubic-bezier(0.76, 0, 0.24, 1)", fill: "forwards" },
      ),
      cardPage.animate(
        [
          { transform: "translateY(80px) scale(0.28)" },
          { transform: "none" },
        ],
        { duration: 1400, easing: "cubic-bezier(0.42, 0, 0.35, 1)", fill: "forwards" },
      ),
      cardPage.animate(
        [{ opacity: 0.65 }, { opacity: 1 }],
        { duration: 800, easing: "ease", fill: "forwards" },
      ),
      walletBackground.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: 600, delay: 700, easing: "ease", fill: "forwards" },
      ),
    ];
    await Promise.allSettled(openingAnimations.map((animation) => animation.finished));
  }

  wallet.hidden = true;
  walletBackground.hidden = true;
  document.body.classList.remove("wallet-active");
  cardPage.removeAttribute("inert");
  for (const animation of openingAnimations) {
    animation.cancel();
  }
  openingAnimations = [];
  walletState = "open";
  cardTitle.focus({ preventScroll: true });

  window.requestAnimationFrame(() => {
    if (reducedMotion.matches ||
        !window.getComputedStyle(cardBadge, "::after").animationName.split(",").some((name) => name.trim() === "shimmer")) {
      showInitialBubble();
    }
  });
}

wallet.addEventListener("pointerdown", (event) => {
  if (walletState !== "closed" || !event.isPrimary || event.button !== 0) {
    return;
  }

  suppressTap = false;
  drag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    maximumDistance: wallet.getBoundingClientRect().height / 2,
    moved: false,
  };
  wallet.classList.add("is-dragging");
  wallet.setPointerCapture(event.pointerId);
});

wallet.addEventListener("pointermove", (event) => {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }

  const rise = drag.startY - event.clientY;
  drag.moved ||= Math.hypot(event.clientX - drag.startX, rise) > 10;
  if (!reducedMotion.matches) {
    const lift = Math.min(drag.maximumDistance, Math.max(0, rise));
    wallet.style.setProperty("--wallet-lift", lift + "px");
  }
});

function finishDrag(event) {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }

  const { startX, startY, maximumDistance, moved } = drag;
  drag = null;
  const rise = startY - event.clientY;
  suppressTap = moved || event.type !== "pointerup" ||
    Math.hypot(event.clientX - startX, rise) > 10;
  wallet.classList.remove("is-dragging");

  const lift = Math.min(maximumDistance, Math.max(0, rise));
  const threshold = Math.min(requiredDragDistance, maximumDistance);
  if (event.type === "pointerup" && lift >= threshold) {
    void openWallet(lift);
  } else {
    wallet.style.removeProperty("--wallet-lift");
  }
}

wallet.addEventListener("pointerup", finishDrag);
wallet.addEventListener("pointercancel", finishDrag);
wallet.addEventListener("lostpointercapture", finishDrag);
wallet.addEventListener("click", (event) => {
  if (!suppressTap || event.detail === 0) {
    void openWallet();
  }
});

const profile = document.querySelector(".profile");
const avatar = profile.querySelector(".avatar");
const bubble = profile.querySelector(".availability-bubble");
const statusText = bubble.querySelector(".opening-status");
const statusDot = avatar.querySelector(".status-dot");
const lightLayer = profile.querySelector(".light-layer");
const headlightSource = profile.querySelector(".headlight-source");
const profileLogo = profile.querySelector(".profile-logo");
const availabilityTriggers = [avatar, profileLogo];
const beam = lightLayer.querySelector(".headlight-beam");
let bubbleTimeout;
let initialBubbleDuration = 2000;

const berlinClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function minutesSinceMidnight(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

const openingHours = new Map();
for (const row of bubble.querySelectorAll("[data-days]")) {
  const times = Array.from(row.querySelectorAll("time"), (time) =>
    minutesSinceMidnight(time.dateTime),
  );
  const intervals = [];
  for (let index = 0; index < times.length; index += 2) {
    intervals.push([times[index], times[index + 1]]);
  }
  for (const day of row.dataset.days.split(" ")) {
    openingHours.set(day, intervals);
  }
}

function updateOpeningStatus() {
  const parts = Object.fromEntries(
    berlinClock.formatToParts().map(({ type, value }) => [type, value]),
  );
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  const intervals = openingHours.get(parts.weekday) ?? [];
  const isOpen = intervals.some(([start, end]) => minute >= start && minute < end);
  const label = isOpen ? "Ich bin erreichbar!" : "Leider außerhalb meiner Öffnungszeiten.";

  profile.dataset.state = isOpen ? "open" : "closed";
  if (statusText.textContent !== label) {
    statusText.textContent = label;
  }
  statusDot.hidden = false;
}

updateOpeningStatus();
window.setInterval(updateOpeningStatus, 30_000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    updateOpeningStatus();
  }
});

function setBubbleOpen(open, duration = 0) {
  window.clearTimeout(bubbleTimeout);
  if (open) {
    updateOpeningStatus();
    alignHeadlight();
  }

  // The same attribute controls the speech bubble, beam and portrait illumination.
  profile.toggleAttribute("data-bubble-open", open);
  for (const trigger of availabilityTriggers) {
    trigger.setAttribute("aria-expanded", String(open));
  }
  avatar.setAttribute("aria-label", open ? "Öffnungszeiten schließen" : "Öffnungszeiten anzeigen");
  bubble.setAttribute("aria-hidden", String(!open));

  if (open && duration > 0) {
    bubbleTimeout = window.setTimeout(() => setBubbleOpen(false), duration);
  }
}

function showInitialBubble() {
  if (walletState !== "open" || initialBubbleDuration === null) {
    return;
  }

  const duration = initialBubbleDuration;
  initialBubbleDuration = null;
  setBubbleOpen(true, duration);
}

for (const type of ["animationend", "animationcancel"]) {
  cardBadge.addEventListener(type, (event) => {
    if (event.target === cardBadge && event.animationName === "shimmer") {
      showInitialBubble();
    }
  });
}

for (const trigger of availabilityTriggers) {
  trigger.addEventListener("click", () => {
    if (initialBubbleDuration !== null) {
      // A tap during the shine keeps the bubble open once it appears.
      initialBubbleDuration = 0;
      return;
    }

    setBubbleOpen(!profile.hasAttribute("data-bubble-open"));
  });
}
document.addEventListener("pointerdown", (event) => {
  if (profile.hasAttribute("data-bubble-open") &&
      !availabilityTriggers.some((trigger) => trigger.contains(event.target)) &&
      !bubble.contains(event.target)) {
    setBubbleOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && profile.hasAttribute("data-bubble-open")) {
    setBubbleOpen(false);
  }
});

function alignHeadlight() {
  if (walletState !== "open") {
    return;
  }

  const layer = lightLayer.getBoundingClientRect();
  const headlight = headlightSource.getBoundingClientRect();
  const portrait = avatar.getBoundingClientRect();
  const startX = headlight.left - layer.left;
  const startY = headlight.top - layer.top;
  const deltaX = portrait.left + portrait.width / 2 - headlight.left;
  const deltaY = portrait.top + portrait.height / 2 - headlight.top;

  beam.style.setProperty("--beam-x", startX + "px");
  beam.style.setProperty("--beam-y", startY + "px");
  beam.style.setProperty("--beam-length", Math.hypot(deltaX, deltaY) + "px");
  beam.style.setProperty("--beam-width", portrait.width * 1.8 + "px");
  beam.style.setProperty("--beam-angle", Math.atan2(deltaY, deltaX) + "rad");
}

reducedMotion.addEventListener?.("change", () => {
  if (reducedMotion.matches) {
    for (const animation of openingAnimations) {
      animation.cancel();
    }
    wallet.style.removeProperty("--wallet-lift");
    showInitialBubble();
  }
});

if ("ResizeObserver" in window) {
  const resizeObserver = new ResizeObserver(alignHeadlight);
  for (const element of [lightLayer, profileLogo, avatar]) {
    resizeObserver.observe(element);
  }
} else {
  window.addEventListener("resize", alignHeadlight);
}

showWallet();
