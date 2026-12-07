import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { FaLockOpen } from "react-icons/fa6";
import { useDesbloquearCuenta } from "../../../../api/apiContencion";
import { porcentaje } from "../../formato";
import { useDialogoModal } from "../../useDialogoModal";
import styles from "./modalDesbloqueo.module.css";

const MIN_JUSTIFICACION = 10;

export default function ModalDesbloqueo({ bloqueo, onClose, disparador, focoAlternativo }) {
  const id = useId();
  const dialogoRef = useRef(null);
  const cancelarRef = useRef(null);
  const [justificacion, setJustificacion] = useState("");
  const desbloquear = useDesbloquearCuenta();
  const valida = justificacion.trim().length >= MIN_JUSTIFICACION;

  useDialogoModal(dialogoRef, cancelarRef, disparador, focoAlternativo);

  const confirmar = (e) => {
    e.preventDefault();
    if (!valida || desbloquear.isPending) return;
    desbloquear.mutate({ idUser: bloqueo.id_user, justificacion: justificacion.trim() }, {
      onSuccess: () => { toast.success(`Cuenta de ${bloqueo.nombre_usuario} desbloqueada`); onClose(true); },
    });
  };

  return createPortal(
    <dialog ref={dialogoRef} className={styles.modal} data-modal-contencion aria-labelledby={id + "-titulo"}
      onClick={(e) => {
        if (e.target === e.currentTarget && !desbloquear.isPending) onClose(false);
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!desbloquear.isPending) onClose(false);
      }}>
      <form className={styles.formulario} onSubmit={confirmar}>
        <h3 id={id + "-titulo"}><FaLockOpen aria-hidden="true" /> Desbloquear cuenta</h3>
        <p>
          Se restablecerá el acceso de <strong>{bloqueo.nombre_usuario ?? bloqueo.reporte?.usuario?.nombre ?? bloqueo.id_user}</strong> (ID {bloqueo.id_user}).
          Reporte {bloqueo.codigo}, riesgo {porcentaje(bloqueo.score_final ?? bloqueo.reporte?.evaluacion_modelos?.score_final)}.
          El sistema registrará quién confirmó el desbloqueo y su justificación.
        </p>
        <label htmlFor={id + "-justificacion"}>Justificación del desbloqueo</label>
        <textarea id={id + "-justificacion"} rows={4} value={justificacion} maxLength={2000}
          aria-describedby={id + "-ayuda"} disabled={desbloquear.isPending}
          placeholder="Indica qué verificaste y por qué corresponde restablecer el acceso."
          onChange={(e) => setJustificacion(e.target.value)} />
        <small id={id + "-ayuda"}>{valida ? "Listo para confirmar." : `Mínimo ${MIN_JUSTIFICACION} caracteres (${justificacion.trim().length}).`}</small>
        {desbloquear.isError && <p role="alert" className={styles.error}>
          {desbloquear.error?.response?.data?.detail ?? "No se pudo desbloquear la cuenta."}
        </p>}
        <div className={styles.acciones}>
          <button ref={cancelarRef} type="button" onClick={() => onClose(false)} disabled={desbloquear.isPending}>Cancelar</button>
          <button type="submit" className={styles.confirmar} disabled={!valida || desbloquear.isPending}>
            {desbloquear.isPending ? "Desbloqueando…" : "Confirmar desbloqueo"}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
