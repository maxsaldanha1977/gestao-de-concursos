import { Injectable } from "@angular/core";
import Swal from "sweetalert2";

@Injectable({ providedIn: "root" })
export class FeedbackService {
  success(title: string, text: string): void {
    void Swal.fire({
      icon: "success",
      title,
      text,
      toast: true,
      position: "top-end",
      showConfirmButton: false,
      showCloseButton: true,
      closeButtonAriaLabel: "Fechar confirmação",
      timer: 5500,
      timerProgressBar: true,
    });
  }

  error(title: string, text: string): void {
    void Swal.fire({
      icon: "error",
      title,
      text,
      confirmButtonText: "Entendi",
    });
  }
}
