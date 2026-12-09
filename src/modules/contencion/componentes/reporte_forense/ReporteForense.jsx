import { useId, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Link } from "react-router";
import { FaArrowRight, FaDownload, FaFilePdf, FaFileShield, FaLockOpen, FaTriangleExclamation, FaXmark } from "react-icons/fa6";
import { useReporteBloqueo } from "../../../../api/apiContencion";
import { useAbrirPdfOriginal, useCopiaCifradaEvento } from "../../../../api/apiDocumentos";
import { exportarElementoPDF } from "../../../../tools/exportarPDF";
import { fechaHora } from "../../formato";
import { useDialogoModal } from "../../useDialogoModal";
import ModalDesbloqueo from "../modal_desbloqueo/ModalDesbloqueo";
import { ContenidoForense, DocumentoForense, EstadoForense } from "./ContenidoReporteForense";
import styles from "./reporteForense.module.css";

const SECCIONES = [
  ["resumen", "Resumen"],
  ["motivos", "Motivos", "Señales"],
  ["acciones", "Contención", "Recomendaciones"],
  ["identificacion", "Identificación"],
  ["actividad", "Actividad de 24 h"],
  ["modelos", "Modelos y radar"],
  ["custodia", "Cadena de custodia", "Huella del informe"],
];

export default function ReporteForense({
  idBloqueo, informeConsulta, onClose, enlaceHistorial = true, disparador, focoAlternativo, idEventoSeleccionado,
}) {
  const { data: reporteBloqueo, isLoading, isError, refetch } = useReporteBloqueo(informeConsulta ? null : idBloqueo);
  const data = informeConsulta ?? reporteBloqueo;
  const reporte = data?.reporte;
  const esConsulta = Boolean(informeConsulta) || reporte?.metadata?.tipo_reporte === "consulta";
  const codigo = data?.codigo ?? reporte?.metadata?.codigo;
  const clasificacion = reporte?.metadata?.clasificacion_reporte;
  const idUsuario = reporte?.usuario?.id_user ?? data?.id_user;
  const activo = !esConsulta && data?.activo === true;
  const idEventoDetonante = reporte?.evento_detonante?.id_evento;
  const bloqueoPrevio = !esConsulta && idEventoSeleccionado != null && idEventoDetonante != null
    && String(idEventoSeleccionado) !== String(idEventoDetonante);

  // Copia cifrada (AES-256-GCM) del documento del evento que originó este informe
  const idRegistroEvento = reporte?.evento_detonante?.evento_registro_id ?? null;
  const { data: cifrados, isLoading: cargandoCopia } = useCopiaCifradaEvento(idRegistroEvento);
  const copiaCifrada = cifrados?.copias?.[0] ?? null;
  const puedeVerCopia = Boolean(cifrados?.puede_descifrar);
  const { abrir: abrirOriginal, abriendo: abriendoOriginal, error: errorOriginal } = useAbrirPdfOriginal();
  const tituloOriginal = !reporte ? undefined
    : cargandoCopia ? "Consultando la copia cifrada…"
    : !copiaCifrada ? "Sin copia cifrada: el servidor la crea solo cuando el evento es crítico"
    : !puedeVerCopia ? "Solo un administrador puede ver el documento original"
    : "Descifra la copia en el servidor y la abre; el acceso queda registrado";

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

  const irASeccion = (event, destino) => {
    event.preventDefault();
    const titulo = document.getElementById(destino);
    titulo?.focus({ preventScroll: true });
    titulo?.scrollIntoView({ block: "start" });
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
                  <h2 id={id + "-titulo"} ref={tituloRef} tabIndex={-1}>
                    {esConsulta ? "Consulta de actividad" : "Reporte forense"}
                  </h2>
                  {(codigo || clasificacion) && (
                    <div className={styles.metadatosCabecera}>
                      {codigo && <span className={styles.codigo}>{codigo}</span>}
                      {clasificacion && <span className={styles.clasificacion}>{clasificacion}</span>}
                    </div>
                  )}
                </div>
              </div>
              <div className={styles.acciones}>
                <button type="button" className={styles.botonPDF} onClick={() => abrirOriginal(copiaCifrada)}
                  disabled={!copiaCifrada || !puedeVerCopia || abriendoOriginal} title={tituloOriginal}
                  aria-label={abriendoOriginal ? "Descifrando el documento original" : "Ver PDF original"} aria-busy={abriendoOriginal}>
                  <FaFilePdf aria-hidden="true" />
                  <span className={styles.textoPDF}>{abriendoOriginal ? "Descifrando…" : "Ver PDF original"}</span>
                  <span className={styles.textoPDFCorto} aria-hidden="true">{abriendoOriginal ? "…" : "Orig."}</span>
                </button>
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
            {errorOriginal && <p className={styles.alerta} role="alert">{errorOriginal}</p>}
            {errorPDF && <p className={styles.alerta} role="alert">No se pudo generar el PDF. Vuelve a descargarlo para reintentar.</p>}
          </header>

          {reporte && (
            <nav className={styles.navegacion} aria-label="Secciones del reporte">
              <ul>
                {SECCIONES.map(([clave, bloqueo, consulta = bloqueo]) => {
                  const destino = `${id}-${clave}`;
                  return (
                    <li key={clave}>
                      <a href={`#${destino}`} onClick={(event) => irASeccion(event, destino)}>
                        {esConsulta ? consulta : bloqueo}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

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
                <ContenidoForense data={data} esConsulta={esConsulta} prefijoSecciones={id} />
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
