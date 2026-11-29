// PR01 only: short scene-object previews, not gameplay or expandable menus.
const props = [...document.querySelectorAll('[data-preview]')];
let active = null;
function closePreview() {
  if (active) active.removeAttribute('data-active');
  active = null;
}
for (const prop of props) {
  prop.addEventListener('click', () => {
    const wasOpen = active === prop;
    closePreview();
    if (!wasOpen) {
      active = prop;
      prop.dataset.active = 'true';
    }
  });
}
document.addEventListener('pointerdown', event => {
  if (active && !active.contains(event.target)) closePreview();
});
document.addEventListener('focusin', event => {
  if (active && !active.contains(event.target)) closePreview();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closePreview();
});
