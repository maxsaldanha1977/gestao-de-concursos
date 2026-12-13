import { LoadRetry } from "./load-retry";
import { Injectable } from "@angular/core";
import Swal from "sweetalert2";

@Injectable({ providedIn: "root" })
export class FeedbackService {
  readonly loads = new LoadRetry(
    (retry) => {
      void Swal.fire({
        icon: "error",
        title: "Não foi possível carregar os dados",
        text: "Verifique sua conexão e tente novamente.",
        confirmButtonText: "Tente novamente",
        allowOutsideClick: false,
        allowEscapeKey: false,
        showCloseButton: false,
        showLoaderOnConfirm: true,
        preConfirm: async () => {
          const success = await retry();
          if (!success) Swal.showValidationMessage("Os dados ainda estão indisponíveis. Tente novamente.");
          return success;
        },
      });
    },
    () => Swal.close(),
  );

  success(title: string, text: string): void {
    if (this.loads.visible) return;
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
    if (this.loads.visible) return;
    void Swal.fire({
      icon: "error",
      title,
      text,
      confirmButtonText: "Entendi",
    });
  }
}
