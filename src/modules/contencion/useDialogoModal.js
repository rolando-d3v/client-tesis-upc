import { useLayoutEffect } from "react";
import "./dialogoModal.css";

export function useDialogoModal(dialogoRef, focoRef, disparador, focoAlternativo) {
  useLayoutEffect(() => {
    const dialogo = dialogoRef.current;
    const focoAnterior = disparador ?? document.activeElement;
    const alternativa = focoAlternativo?.current;
    dialogo.showModal();
    focoRef.current?.focus({ preventScroll: true });

    return () => {
      dialogo.close();
      const regreso = focoAnterior?.isConnected ? focoAnterior : alternativa;
      if (regreso?.isConnected) regreso.focus({ preventScroll: true });
    };
  }, [dialogoRef, focoRef, disparador, focoAlternativo]);
}
