import { useId, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Link } from "react-router";
import { FaArrowRight, FaDownload, FaFileShield, FaLockOpen, FaTriangleExclamation, FaXmark } from "react-icons/fa6";
import { useReporteBloqueo } from "../../../../api/apiContencion";
import { exportarElementoPDF } from "../../../../tools/exportarPDF";
import { fechaHora } from "../../formato";
import { useDialogoModal } from "../../useDialogoModal";
import ModalDesbloqueo from "../modal_desbloqueo/ModalDesbloqueo";
import { ContenidoForense, DocumentoForense, EstadoForense } from "./ContenidoReporteForense";
import styles from "./reporteForense.module.css";

export default function ReporteForense({
  idBloqueo, informeConsulta, onClose, enlaceHistorial = true, disparador, focoAlternativo, idEventoSeleccionado,
}) {
  const { data: reporteBloqueo, isLoading, isError, refetch } = useReporteBloqueo(informeConsulta ? null : idBloqueo);
  const data = informeConsulta ?? reporteBloqueo;
  const reporte = data?.reporte;
  const esConsulta = Boolean(informeConsulta) || reporte?.metadata?.tipo_reporte === "consulta";
  const codigo = data?.codigo ?? reporte?.metadata?.codigo;
  const idUsuario = reporte?.usuario?.id_user ?? data?.id_user;
  const activo = !esConsulta && data?.activo === true;
  const idEventoDetonante = reporte?.evento_detonante?.id_evento;
  const bloqueoPrevio = !esConsulta && idEventoSeleccionado != null && idEventoDetonante != null
    && String(idEventoSeleccionado) !== String(idEventoDetonante);

  const id = useId();
  const dialogoRef = useRef(null);
  const tituloRef = useRef(null);
  const [generando, setGenerando] = useState(false);
  const [errorPDF, setErrorPDF] = useState(false);
  const [disparadorDesbloqueo, setDisparadorDesbloqueo] = useState(null);

  useDialogoModal(dialogoRef, tituloRef, disparador, focoAlternativo);

  const descargar = async () => {
    if (!reporte || generando) return;
    const contenedorPDF = document.createElement("div");
    contenedorPDF.className = styles.exportacion;
    contenedorPDF.setAttribute("aria-hidden", "true");
    document.body.appendChild(contenedorPDF);
    const raizPDF = createRoot(contenedorPDF);
    setGenerando(true);
    setErrorPDF(false);
    try {
      flushSync(() => raizPDF.render(
        <article className={styles.documento}><DocumentoForense data={data} esConsulta={esConsulta} /></article>
      ));
      const titulo = esConsulta ? "Consulta de actividad" : "Reporte forense";
      await exportarElementoPDF(contenedorPDF.firstElementChild, "Reporte-forense-" + (codigo ?? "sin-codigo"), {
        titulo: [titulo, codigo].filter(Boolean).join(" "),
      });
    } catch (error) {
      console.error("No se pudo generar el PDF del reporte forense.", error);
      setErrorPDF(true);
    } finally {
      raizPDF.unmount();
      contenedorPDF.remove();
      setGenerando(false);
    }
  };

  const cerrarConfirmacion = (confirmado) => {
    setDisparadorDesbloqueo(null);
    if (confirmado) requestAnimationFrame(() => tituloRef.current?.focus({ preventScroll: true }));
  };

  return createPortal(
    <>
      <dialog
        ref={dialogoRef}
        className={styles.modal}
        data-modal-contencion
        aria-labelledby={id + "-titulo"}
        onCancel={(event) => {
          event.preventDefault();
          if (!disparadorDesbloqueo) onClose();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !disparadorDesbloqueo) onClose();
        }}
      >
        <div className={styles.contenedor}>
          <header className={styles.encabezado}>
            <div className={styles.cabecera}>
              <div className={styles.identidad}>
                <span className={styles.iconoReporte} aria-hidden="true"><FaFileShield /></span>
                <div className={styles.tituloReporte}>
                  {reporte?.metadata?.clasificacion_reporte && (
                    <p className={styles.clasificacion}>{reporte.metadata.clasificacion_reporte}</p>
                  )}
                  <h2 id={id + "-titulo"} ref={tituloRef} tabIndex={-1}>
                    {esConsulta ? "Consulta de actividad" : "Reporte forense"}
                    {codigo && <span className={styles.codigo}>{codigo}</span>}
                  </h2>
                </div>
              </div>
              <div className={styles.acciones}>
                <button type="button" className={styles.botonPDF} onClick={descargar} disabled={!reporte || generando}
                  aria-label={generando ? "Generando PDF" : "Descargar PDF"} aria-busy={generando}>
                  <FaDownload aria-hidden="true" />
                  <span className={styles.textoPDF}>{generando ? "Generando…" : "Descargar PDF"}</span>
                  <span className={styles.textoPDFCorto} aria-hidden="true">{generando ? "…" : "PDF"}</span>
                </button>
                <button type="button" className={styles.botonCerrar} onClick={onClose} aria-label="Cerrar reporte">
                  <FaXmark aria-hidden="true" />
                </button>
              </div>
            </div>
            {reporte && !esConsulta && (
              <div className={styles.estadoCabecera} aria-live="polite">
                <EstadoForense data={data} esConsulta={esConsulta} />
                {data.fecha_bloqueo && <span>
                  {activo ? "Desde el " : "Bloqueo del "}{fechaHora(data.fecha_bloqueo)}
                </span>}
              </div>
            )}
            {bloqueoPrevio && (
              <p className={styles.aclaracion}>
                El bloqueo se originó en el evento #{idEventoDetonante}. Seleccionaste el evento #{idEventoSeleccionado} en el monitor.
              </p>
            )}
            {reporte && !esConsulta && data.integridad_verificada === false && (
              <p className={styles.alerta} role="alert">
                <FaTriangleExclamation aria-hidden="true" /> El contenido del reporte difiere de la huella registrada.
              </p>
            )}
            {errorPDF && <p className={styles.alerta} role="alert">No se pudo generar el PDF. Vuelve a descargarlo para reintentar.</p>}
          </header>

          <div className={styles.cuerpo} role="region" aria-label="Contenido del reporte" tabIndex={0}>
            {isLoading && <p className={styles.mensaje} role="status">Cargando reporte…</p>}
            {!reporte && !isLoading && (
              <div className={styles.mensaje}>
                <p role={isError ? "alert" : "status"}>{isError ? "No se pudo cargar el reporte forense." : "No hay un reporte disponible."}</p>
                {isError && <button className={styles.boton} type="button" onClick={() => refetch()}>Reintentar</button>}
              </div>
            )}
            {reporte && (
              <article className={styles.panel}>
                <ContenidoForense data={data} esConsulta={esConsulta} />
              </article>
            )}
          </div>

          {reporte && ((enlaceHistorial && idUsuario != null) || activo) && (
            <footer className={styles.pie}>
              {enlaceHistorial && idUsuario != null && (
                <Link to={"/auditoria/usuarios/" + idUsuario} className={styles.enlaceHistorial}>
                  <span>Historial completo de la cuenta</span> <FaArrowRight aria-hidden="true" />
                </Link>
              )}
              {activo && (
                <button type="button" className={styles.revisar} onClick={(event) => setDisparadorDesbloqueo(event.currentTarget)}>
                  <FaLockOpen aria-hidden="true" /> Revisar desbloqueo
                </button>
              )}
            </footer>
          )}
        </div>
      </dialog>
      {disparadorDesbloqueo && (
        <ModalDesbloqueo bloqueo={data} onClose={cerrarConfirmacion} disparador={disparadorDesbloqueo} focoAlternativo={tituloRef} />
      )}
    </>,
    document.body,
  );
}
