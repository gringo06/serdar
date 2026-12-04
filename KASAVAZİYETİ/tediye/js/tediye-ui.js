(function () {
  "use strict";

  function setModalState(element, action) {
    if (!element) {
      return;
    }
    const shouldShow = action === "show" || action === "toggle" && !element.classList.contains("show");
    element.classList.toggle("show", shouldShow);
    element.setAttribute("aria-hidden", shouldShow ? "false" : "true");
    document.body.classList.toggle("modal-open", shouldShow);
  }

  document.addEventListener("click", function (event) {
    const tediyeTab = event.target.closest("[data-tediye-tab]");
    if (tediyeTab) {
      document.querySelectorAll("[data-tediye-tab]").forEach(function (item) {
        item.setAttribute("aria-selected", item === tediyeTab ? "true" : "false");
      });
    }

    const dismiss = event.target.closest("[data-dismiss='modal']");
    if (dismiss) {
      setModalState(dismiss.closest(".modal"), "hide");
      return;
    }

    const toggle = event.target.closest("[data-toggle='dropdown']");
    if (toggle) {
      const menu = toggle.parentElement && toggle.parentElement.querySelector(".dropdown-menu");
      document.querySelectorAll(".dropdown-menu.show").forEach(function (item) {
        if (item !== menu) {
          item.classList.remove("show");
        }
      });
      if (menu) {
        menu.classList.toggle("show");
      }
      return;
    }

    if (!event.target.closest(".dropdown")) {
      document.querySelectorAll(".dropdown-menu.show").forEach(function (item) {
        item.classList.remove("show");
      });
    }
  });

  document.addEventListener("click", function (event) {
    const target = event.target.closest("[data-toggle='buttons'] label, [data-toggle='buttons'] button");
    if (!target) {
      return;
    }
    target.parentElement.querySelectorAll(".active").forEach(function (item) {
      item.classList.remove("active");
    });
    target.classList.add("active");
  });

  if (window.jQuery) {
    const $ = window.jQuery;
    $.fn.tooltip = function () {
      return this;
    };

    $.fn.modal = function (action) {
      return this.each(function () {
        setModalState(this, action || "show");
      });
    };
  }
}());
