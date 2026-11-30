for (const section of document.querySelectorAll('[data-challenge-rows]')) {
  const rows = section.querySelector('[data-rows]');
  const template = section.querySelector('template');
  const addButton = section.querySelector('[data-add-row]');
  const minimum = Number(section.dataset.minRows);

  function updateButtons() {
    addButton.disabled = rows.children.length >= 10;
    for (const row of rows.children) {
      const removeButton = row.querySelector('[data-remove-row]');
      removeButton.hidden = false;
      removeButton.disabled = rows.children.length <= minimum;
    }
  }

  // Clone empty fields so the whole challenge still submits as one HTML form.
  addButton.hidden = false;
  addButton.addEventListener('click', () => {
    if (rows.children.length >= 10) return;
    rows.append(template.content.cloneNode(true));
    updateButtons();
    const newRow = rows.lastElementChild;
    newRow.querySelector('input:not([type="hidden"])').focus();
  });

  rows.addEventListener('click', event => {
    if (!event.target.matches('[data-remove-row]') || rows.children.length <= minimum) return;
    const row = event.target.closest('.challenge-row');
    const nextRow = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    updateButtons();
    (nextRow?.querySelector('input:not([type="hidden"])') || addButton).focus();
  });

  updateButtons();
}
