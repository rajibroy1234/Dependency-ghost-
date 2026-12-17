(() => {
  const lastShop = localStorage.getItem('pd_last_shop');
  const pill = document.getElementById('lastShopPill');
  const name = document.getElementById('lastShopName');
  if (!lastShop || !pill || !name) return;
  name.textContent = lastShop;
  pill.hidden = false;
})();
