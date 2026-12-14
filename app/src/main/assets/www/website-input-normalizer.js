(function () {
  "use strict";

  window.DependencyGhostNormalizeWebsiteInput = function (rawValue) {
    var value = String(rawValue || "").trim();
    if (!value) return "";

    var address = /^https?:\/\//i.test(value) ? value : "https://" + value;
    try {
      var parsed = new URL(address);
      var hostname = parsed.hostname;
      if (!hostname.includes(".") && hostname.toLowerCase() !== "localhost" && /^[a-z0-9-]+$/i.test(hostname)) {
        parsed.hostname = hostname + ".com";
      }
      return parsed.href;
    } catch (error) {
      return address;
    }
  };
})();
