(function () {
  "use strict";

  var SCREEN_KEY = "__dependencyGhostScreen";
  var currentScreen = "";

  function buttonLabel(button) {
    return (button.innerText || button.textContent || "").replace(/\s+/g, " ").trim();
  }

  function activeNavigationButton() {
    return document.querySelector("button.nav-item.active");
  }

  function findNavigationButton(screen) {
    var buttons = document.querySelectorAll("button.nav-item");
    for (var i = 0; i < buttons.length; i += 1) {
      if (buttonLabel(buttons[i]) === screen) return buttons[i];
    }
    return null;
  }

  function saveCurrentScreenAsInitialEntry() {
    var activeButton = activeNavigationButton();
    if (!activeButton) {
      window.requestAnimationFrame(saveCurrentScreenAsInitialEntry);
      return;
    }

    currentScreen = buttonLabel(activeButton);
    var state = Object.assign({}, window.history.state || {});
    state[SCREEN_KEY] = currentScreen;
    window.history.replaceState(state, "", window.location.href);
  }

  document.addEventListener("click", function () {
    window.requestAnimationFrame(function () {
      var activeButton = activeNavigationButton();
      if (!activeButton) return;

      var nextScreen = buttonLabel(activeButton);
      if (!nextScreen || nextScreen === currentScreen) return;

      currentScreen = nextScreen;
      var state = Object.assign({}, window.history.state || {});
      state[SCREEN_KEY] = nextScreen;
      window.history.pushState(state, "", window.location.href);
    });
  }, true);

  window.addEventListener("popstate", function (event) {
    var previousScreen = event.state && event.state[SCREEN_KEY];
    if (!previousScreen) return;

    currentScreen = previousScreen;
    var button = findNavigationButton(previousScreen);
    if (button && !button.classList.contains("active")) button.click();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", saveCurrentScreenAsInitialEntry, { once: true });
  } else {
    saveCurrentScreenAsInitialEntry();
  }
})();
