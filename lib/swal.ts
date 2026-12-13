"use client";

import Swal from "sweetalert2";

export function showSwalToast(
  type: "success" | "error",
  text: string,
  timerMs = 3500,
): void {
  const Toast = Swal.mixin({
    toast: true,
    position: "top",
    showConfirmButton: false,
    showCloseButton: true,
    timer: timerMs > 0 ? timerMs : 3500,
    timerProgressBar: true,
    background: "#FFFFFF",
    color: "#111827",
    iconColor: type === "error" ? "#DC2626" : "#15803D",
    didOpen: (toastEl) => {
      toastEl.addEventListener("mouseenter", Swal.stopTimer);
      toastEl.addEventListener("mouseleave", Swal.resumeTimer);
    },
  });

  void Toast.fire({
    icon: type,
    title: text,
  });
}
