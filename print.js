// Заглушка. Сюди перенесемо ваш код друку етикеток (Bluefy + принтер).
// Контракт: HubPrint.mount(елемент) малює екран друку,
// HubPrint.onStatus = (текст, підключено) => ... повідомляє шапку про стан принтера.
window.HubPrint = {
  onStatus: null,
  mount(el) {
    el.innerHTML = '<div class="empty">Тут буде друк етикеток.<br>Надішліть мені ваш код друку, і я підключу його сюди.</div>';
    if (this.onStatus) this.onStatus("Принтер: не підключено", false);
  }
};
