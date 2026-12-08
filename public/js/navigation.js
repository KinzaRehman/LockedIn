const header = document.querySelector('.site-header');
const navigation = header.querySelector('.header-navigation');
const mobileToggle = header.querySelector('.nav-mobile-toggle');
const backdrop = header.querySelector('.nav-backdrop');
const mobile = window.matchMedia('(max-width: 760px)');
let openTrigger = null;

function panelFor(trigger) {
  return document.getElementById(trigger.getAttribute('aria-controls'));
}

function updateBackdrop() {
  backdrop.hidden = !openTrigger && !header.hasAttribute('data-mobile-open');
}

function closeDropdown(restoreFocus = false) {
  if (!openTrigger) return;
  const trigger = openTrigger;
  openTrigger = null;
  trigger.setAttribute('aria-expanded', 'false');
  panelFor(trigger).hidden = true;
  updateBackdrop();
  if (restoreFocus) trigger.focus();
}

function closeMobile(restoreFocus = false) {
  if (!header.hasAttribute('data-mobile-open')) return;
  if (navigation.contains(openTrigger)) closeDropdown();
  header.removeAttribute('data-mobile-open');
  mobileToggle.setAttribute('aria-expanded', 'false');
  updateBackdrop();
  if (restoreFocus) mobileToggle.focus();
}

header.addEventListener('click', event => {
  const trigger = event.target.closest('.nav-trigger[aria-controls]');
  if (!trigger) return;
  if (trigger === mobileToggle) {
    if (header.hasAttribute('data-mobile-open')) return closeMobile(true);
    closeDropdown();
    header.setAttribute('data-mobile-open', '');
    mobileToggle.setAttribute('aria-expanded', 'true');
  } else {
    const wasOpen = openTrigger === trigger;
    closeDropdown();
    if (wasOpen) return;
    if (!navigation.contains(trigger)) closeMobile();
    openTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    panelFor(trigger).hidden = false;
  }
  updateBackdrop();
});

document.addEventListener('click', event => {
  if (!event.target.closest('.nav-dropdown')) closeDropdown();
  if (!navigation.contains(event.target) && !mobileToggle.contains(event.target)) closeMobile();
});

// Tabbing past a disclosure closes it without moving focus back.
document.addEventListener('focusin', event => {
  if (openTrigger && !openTrigger.parentElement.contains(event.target)) closeDropdown();
  if (!navigation.contains(event.target) && event.target !== mobileToggle) closeMobile();
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (openTrigger) {
    event.preventDefault();
    closeDropdown(true);
  } else if (header.hasAttribute('data-mobile-open')) {
    event.preventDefault();
    closeMobile(true);
  }
});

mobile.addEventListener('change', event => {
  const focus = document.activeElement;
  const mobileWasOpen = header.hasAttribute('data-mobile-open');
  const restoreDropdown = openTrigger && panelFor(openTrigger).contains(focus);
  closeDropdown(Boolean(restoreDropdown));
  closeMobile();
  if (event.matches && navigation.contains(focus)) mobileToggle.focus();
  if (!event.matches && mobileWasOpen && focus === mobileToggle) navigation.querySelector('a').focus();
});
