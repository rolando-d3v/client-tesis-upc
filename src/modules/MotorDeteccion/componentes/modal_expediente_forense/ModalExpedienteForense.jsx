import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import styles from "./ModalExpedienteForense.module.css";
import dayjs from "dayjs";
import { FaXmark, FaArrowUpRightFromSquare, FaFilePdf } from "react-icons/fa6";
import RoleBadge from "../../../../components/RoleBadge";
import ScoreGauge from "../../../entrenamiento/componentes/score_gauge/ScoreGauge";
import MotivosDesglose from "../../../entrenamiento/componentes/motivos_desglose/MotivosDesglose";
import StorylineTimeline from "../../../entrenamiento/componentes/storyline_timeline/StorylineTimeline";
import AccionesContencion from "../../../entrenamiento/componentes/acciones_contencion/AccionesContencion";
import { useFichaForense, useIncidenteDetalle } from "../../../../api/apiCorrelacion";
import { useAbrirPdfOriginal, useDocumentosCifrados } from "../../../../api/apiDocumentos";
import { evaluarEstadoForense, UMBRAL_CRITICO } from "../../telemetria";

const TONO = {
  critico: styles.toneCritico,
  alto: styles.toneAlto,
  medio: styles.toneMedio,
  ok: styles.toneOk,
  accent: styles.toneAccent,
  neutral: styles.toneNeutral,
};

const NIVELES = {
  critico: { label: "Crítico", tono: "critico" },
  alto: { label: "Alto", tono: "alto" },
  medio: { label: "Medio", tono: "medio" },
  bajo: { label: "Bajo", tono: "ok" },
};

const ESTADOS = {
  abierto: { label: "Abierto", tono: "critico" },
  en_investigacion: { label: "En investigación", tono: "alto" },
  contenido: { label: "Contenido", tono: "accent" },
  mitigado: { label: "Mitigado", tono: "ok" },
  falso_positivo: { label: "Falso positivo", tono: "neutral" },
};

const TONO_CLASIFICACION = { SECRETO: "critico", RESERVADO: "alto" };

// Los identificadores numéricos se muestran como #123; los de sesión en vivo (STRM-12) tal cual.
const formatearId = (valor) => {
  if (valor === undefined || valor === null || valor === "") return "N/A";
  return /^\d+$/.test(String(valor)) ? `#${valor}` : String(valor);
};

const capitalizar = (texto) => {
  const limpio = String(texto || "").replace(/_/g, " ").trim();
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
};

// Dato ausente: se muestra explícitamente en vez de inventar un valor por defecto
const SIN_DATO = "No registrado";

const formatearFecha = (valor, formato = "DD/MM/YYYY HH:mm") => {
  const fecha = valor ? dayjs(valor) : null;
  return fecha?.isValid() ? fecha.format(formato) : SIN_DATO;
};

const formatearNumero = (valor, decimales = 2) =>
  valor == null || Number.isNaN(Number(valor)) ? SIN_DATO : Number(valor).toFixed(decimales);

// Los perfiles guardan proporciones 0–1
const formatearPorcentaje = (valor) =>
  valor == null || Number.isNaN(Number(valor)) ? "—" : `${(Number(valor) * 100).toFixed(1)}%`;

const formatearDuracion = (horas) => {
  if (horas < 1) return `${Math.round(horas * 60)} min en circulación`;
  if (horas < 48) return `${horas.toFixed(1)} h en circulación`;
  return `${(horas / 24).toFixed(1)} días en circulación`;
};

// Solo IDs numéricos sirven para consultar la ficha (los LIVE-… se derivan de ellos)
const idNumerico = (valor) => (/^\d+$/.test(String(valor ?? "")) ? Number(valor) : null);

function Marca({ tono = "neutral", children }) {
  return (
    <span className={`${styles.marca} ${TONO[tono]}`}>
      <span className={styles.punto} aria-hidden="true" />
      {children}
    </span>
  );
}

function Indicador({ etiqueta, detalle, title, children }) {
  return (
    <div className={styles.indicador} title={title}>
      <span className={styles.indicadorEtiqueta}>{etiqueta}</span>
      <span className={styles.indicadorValor}>{children}</span>
      {detalle && <span className={styles.indicadorDetalle}>{detalle}</span>}
    </div>
  );
}

function Subtitulo({ children }) {
  return <h4 className={styles.subtitulo}>{children}</h4>;
}

function Dato({ etiqueta, mono = false, children }) {
  return (
    <div className={styles.dato}>
      <dt className={styles.datoEtiqueta}>{etiqueta}</dt>
      <dd className={`${styles.datoValor} ${mono ? styles.mono : ""}`}>{children}</dd>
    </div>
  );
}

export default function ModalExpedienteForense({
  incidente,
  neutralizadosIds = [],
  onClose,
  detalleBasePath = "/eventos/motor-deteccion/incidente",
}) {
  const tituloId = useId();
  const dialogoRef = useRef(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const { abrir: verPdfOriginal, abriendo: abriendoCopia, error: errorCopia } = useAbrirPdfOriginal();

  // Manejo de tecla ESC para cerrar modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Bloquea el scroll de la página mientras el expediente está abierto y lleva el foco al diálogo
  useEffect(() => {
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogoRef.current?.focus();
    return () => {
      document.body.style.overflow = overflowPrevio;
    };
  }, []);

  // Si el incidente tiene ID numérico (en base de datos), consultar detalle enriquecido
  const isPersisted = typeof incidente?.id === "number" || /^\d+$/.test(String(incidente?.id || ""));
  const { data: detalleDB } = useIncidenteDetalle(isPersisted ? incidente?.id : null);

  // Ficha ampliada del documento y del usuario (incidentes persistidos y en vivo)
  const {
    data: ficha,
    isLoading: cargandoFicha,
    isError: errorFicha,
  } = useFichaForense(idNumerico(incidente?.id_documento), idNumerico(incidente?.id_user));
  // Copia cifrada que el servidor guardó cuando un evento crítico tocó este documento
  const { data: cifrados, isLoading: cargandoCopias } = useDocumentosCifrados(
    idNumerico(incidente?.id_user),
    idNumerico(incidente?.id_documento),
  );
  const copiaCifrada = cifrados?.copias?.[0] ?? null;
  const puedeVerCopia = Boolean(cifrados?.puede_descifrar);

  const fichaDoc = ficha?.documento;
  const fichaUsr = ficha?.usuario;
  const actividad = fichaUsr?.actividad_documento;
  const perfil = fichaUsr?.perfil_historico;
  const alcance = fichaUsr?.alcance;

  // Fusionar datos disponibles en tiempo real con datos de base de datos
  const dataActiva = useMemo(() => {
    if (!incidente) return null;
    const base = {
      ...incidente,
      ...(detalleDB || {}),
      storyline: detalleDB?.storyline?.length ? detalleDB.storyline : incidente.storyline || [],
      motivos_trazabilidad:
        detalleDB?.motivos_trazabilidad?.length ? detalleDB.motivos_trazabilidad : incidente.motivos_trazabilidad || [],
      motivos_eventos:
        detalleDB?.motivos_eventos?.length ? detalleDB.motivos_eventos : incidente.motivos_eventos || [],
    };

    const evalForense = evaluarEstadoForense(base, neutralizadosIds);

    return {
      ...base,
      estado: evalForense.estadoEfectivo,
      cuenta_bloqueada: evalForense.esBloqueado,
      es_critico: evalForense.esCritico,
    };
  }, [incidente, detalleDB, neutralizadosIds]);

  if (!dataActiva) return null;

  const dtFormatted = dataActiva.fecha_deteccion
    ? dayjs(dataActiva.fecha_deteccion).format("DD/MM/YYYY HH:mm:ss")
    : "fecha no registrada";

  const scorePct = Math.round(Number(dataActiva.score_correlacion || 0) * 100);

  const nivel = NIVELES[String(dataActiva.nivel_riesgo || "bajo").toLowerCase()] || NIVELES.bajo;

  const claveEstado = String(dataActiva.estado || "abierto").toLowerCase();
  const estado = ESTADOS[claveEstado] || { label: capitalizar(claveEstado), tono: "neutral" };

  const clasificacion = String(dataActiva.clasificacion_doc || "COMUN").toUpperCase();
  const esExterior = dataActiva.destino_doc === "exterior";

  const descargarPdf = async () => {
    if (!dialogoRef.current || generandoPdf) return;

    setGenerandoPdf(true);
    const idArchivo = String(dataActiva.id ?? "sin-id").replace(/[^a-z\d_-]/gi, "_");
    const nombrePdf = `Expediente-forense-${idArchivo}`;
    const seccionesPdf = [];
    let anchoCssModal = 0;

    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      const canvas = await html2canvas(dialogoRef.current, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
        onclone: async (documentoClonado) => {
          const modalPdf = documentoClonado.querySelector('[data-pdf-root="true"]');
          if (!modalPdf) throw new Error("No se encontró el expediente para exportar.");

          const fondo = modalPdf.parentElement;
          fondo.style.position = "static";
          fondo.style.inset = "auto";
          fondo.style.display = "block";
          fondo.style.width = "1100px";
          fondo.style.height = "auto";
          fondo.style.minHeight = "0";
          fondo.style.padding = "0";
          fondo.style.overflow = "visible";
          fondo.style.background = "#ffffff";
          fondo.style.backdropFilter = "none";
          fondo.style.animation = "none";
          fondo.style.opacity = "1";

          modalPdf.style.display = "block";
          modalPdf.style.width = "1100px";
          modalPdf.style.maxWidth = "1100px";
          modalPdf.style.height = "auto";
          modalPdf.style.maxHeight = "none";
          modalPdf.style.minHeight = "0";
          modalPdf.style.margin = "0";
          modalPdf.style.overflow = "visible";
          modalPdf.style.border = "0";
          modalPdf.style.borderRadius = "0";
          modalPdf.style.boxShadow = "none";
          modalPdf.style.animation = "none";

          const cuerpo = modalPdf.querySelector(`.${styles.body}`);
          cuerpo.style.flex = "none";
          cuerpo.style.height = "auto";
          cuerpo.style.maxHeight = "none";
          cuerpo.style.minHeight = "0";
          cuerpo.style.overflow = "visible";
          cuerpo.style.overflowY = "visible";
          cuerpo.style.background = "#ffffff";

          modalPdf.querySelector(`.${styles.actions}`)?.remove();
          modalPdf.querySelectorAll('[data-pdf-ignore="true"], button, a').forEach((elemento) => elemento.remove());

          await new Promise((resolve) => documentoClonado.defaultView.requestAnimationFrame(resolve));

          const rectModal = modalPdf.getBoundingClientRect();
          anchoCssModal = rectModal.width;
          modalPdf.querySelectorAll('[data-pdf-section="keep"]').forEach((seccion) => {
            const rectSeccion = seccion.getBoundingClientRect();
            seccionesPdf.push({
              top: rectSeccion.top - rectModal.top,
              bottom: rectSeccion.bottom - rectModal.top,
            });
          });
        },
      });

      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      const margen = 10;
      const anchoPagina = pdf.internal.pageSize.getWidth() - margen * 2;
      const altoPagina = pdf.internal.pageSize.getHeight() - margen * 2;
      const altoCorte = Math.floor((altoPagina * canvas.width) / anchoPagina);
      const escalaCanvas = canvas.width / anchoCssModal;
      let inicio = 0;
      let numeroPagina = 0;

      pdf.setProperties({
        title: nombrePdf,
        subject: "Expediente forense completo",
        creator: "Sistema SOC",
      });

      while (inicio < canvas.height) {
        let fin = Math.min(inicio + altoCorte, canvas.height);
        if (fin < canvas.height) {
          const seccion = seccionesPdf.find((item) => {
            const arriba = item.top * escalaCanvas;
            const abajo = item.bottom * escalaCanvas;
            return arriba < fin && abajo > fin && abajo - arriba <= altoCorte;
          });

          if (seccion) {
            const arriba = Math.floor(seccion.top * escalaCanvas);
            const abajo = Math.ceil(seccion.bottom * escalaCanvas);
            const espacioAntes = arriba - inicio;
            const espacioDespues = abajo - inicio;

            if (espacioAntes >= altoCorte * 0.4) fin = arriba;
            else if (espacioDespues <= altoCorte * 1.15) fin = abajo;
          }
        }

        if (fin <= inicio) fin = Math.min(inicio + altoCorte, canvas.height);

        const altoFranja = fin - inicio;
        const pagina = document.createElement("canvas");
        pagina.width = canvas.width;
        pagina.height = altoFranja;
        pagina.getContext("2d").drawImage(
          canvas,
          0,
          inicio,
          canvas.width,
          altoFranja,
          0,
          0,
          canvas.width,
          altoFranja,
        );

        if (numeroPagina > 0) pdf.addPage();
        pdf.addImage(
          pagina.toDataURL("image/jpeg", 0.96),
          "JPEG",
          margen,
          margen,
          anchoPagina,
          (altoFranja / canvas.width) * anchoPagina,
          undefined,
          "FAST",
        );

        inicio = fin;
        numeroPagina += 1;
      }

      pdf.save(`${nombrePdf}.pdf`);
    } catch (error) {
      console.error("No se pudo generar el PDF del expediente forense.", error);
      window.alert("No se pudo generar el PDF. Inténtalo de nuevo.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        ref={dialogoRef}
        className={styles.modal}
        data-pdf-root="true"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <div className={styles.headerMain}>
            <div className={styles.titleRow}>
              <h2 id={tituloId} className={styles.title}>
                Expediente forense
              </h2>
              <span className={styles.ref}>{formatearId(dataActiva.id)}</span>
              {dataActiva.es_en_vivo && (
                <span className={styles.enVivo}>
                  <span className={styles.enVivoPunto} aria-hidden="true" />
                  En vivo
                </span>
              )}
            </div>
            <p className={styles.timestamp}>Detectado el {dtFormatted}</p>
          </div>

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btnPdf}
              onClick={descargarPdf}
              disabled={generandoPdf}
              aria-label="Descargar expediente forense completo en PDF"
              title="Descargar expediente forense completo en PDF"
            >
              <FaFilePdf aria-hidden="true" />
              <span>{generandoPdf ? "Generando PDF…" : "Descargar PDF"}</span>
            </button>
            {/* La vista dedicada consulta el incidente por ID numérico: los LIVE-… aún no existen en BD */}
            {isPersisted && (
              <Link
                to={`${detalleBasePath}/${dataActiva.id}`}
                className={styles.btnSecundario}
                title="Abrir expediente en página completa"
              >
                <FaArrowUpRightFromSquare aria-hidden="true" />
                <span>Vista dedicada</span>
              </Link>
            )}
            <button
              type="button"
              className={styles.btnIcono}
              onClick={onClose}
              title="Cerrar expediente"
              aria-label="Cerrar expediente"
            >
              <FaXmark aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className={styles.body}>
          {/* Resumen: lo primero que necesita ver el analista */}
          <section className={styles.resumen} aria-label="Resumen del incidente" data-pdf-section="keep">
            <Indicador etiqueta="Score de correlación" detalle={`Umbral crítico ${Math.round(UMBRAL_CRITICO * 100)}%`}>
              <span className={styles.score}>{scorePct}</span>
              <span className={styles.unidad}>%</span>
            </Indicador>

            <Indicador etiqueta="Nivel de riesgo">
              <Marca tono={nivel.tono}>{nivel.label}</Marca>
            </Indicador>

            <Indicador
              etiqueta="Estado"
              detalle={dataActiva.cuenta_bloqueada ? "Bloqueo confirmado" : null}
            >
              <Marca tono={estado.tono}>{estado.label}</Marca>
            </Indicador>

            <Indicador
              etiqueta="Cuenta del usuario"
              detalle={dataActiva.cuenta_bloqueada ? "Neutralizada preventivamente" : "Sin bloqueo confirmado"}
              title={
                dataActiva.cuenta_bloqueada
                  ? "Bloqueo de cuenta confirmado por el servidor"
                  : undefined
              }
            >
              <Marca tono={dataActiva.cuenta_bloqueada ? "critico" : "ok"}>
                {dataActiva.cuenta_bloqueada ? "Bloqueada" : "Sin confirmar"}
              </Marca>
            </Indicador>
          </section>

          {/* Entidades involucradas: ficha ampliada del documento y del usuario */}
          <div className={styles.entidades} data-pdf-section="keep">
            <section className={styles.panel} aria-labelledby={`${tituloId}-doc`}>
              <h3 id={`${tituloId}-doc`} className={styles.panelTitulo}>
                Documento auditado
              </h3>
              <dl className={styles.datos}>
                <Dato etiqueta="ID de documento" mono>
                  {formatearId(dataActiva.id_documento)}
                </Dato>
                <Dato etiqueta="Número" mono>
                  {fichaDoc?.numero_documento || dataActiva.numero_documento || "S/N"}
                </Dato>
                <Dato etiqueta="Clasificación">
                  <Marca tono={TONO_CLASIFICACION[clasificacion] || "neutral"}>{clasificacion}</Marca>
                </Dato>
                <Dato etiqueta="Tipo de documento">
                  {fichaDoc?.tipo_documento || dataActiva.tipo_documento || SIN_DATO}
                </Dato>
                <Dato etiqueta="Prioridad">{fichaDoc?.prioridad || SIN_DATO}</Dato>
                <Dato etiqueta="Fecha del documento">{formatearFecha(fichaDoc?.fecha_documento, "DD/MM/YYYY")}</Dato>
                <Dato etiqueta="Peso del archivo" mono>
                  {fichaDoc?.peso_mb != null ? `${formatearNumero(fichaDoc.peso_mb)} MB` : SIN_DATO}
                </Dato>
                <Dato etiqueta="Destino">
                  {esExterior ? (
                    <>
                      <Marca tono="alto">Exterior</Marca>
                      <span className={styles.nota}>alto riesgo</span>
                    </>
                  ) : (
                    <Marca tono="neutral">Interior</Marca>
                  )}
                </Dato>
                <Dato etiqueta="Copia cifrada">
                  {cargandoCopias ? (
                    <span className={styles.nota}>Consultando…</span>
                  ) : !copiaCifrada ? (
                    <span className={styles.nota}>Sin copia: se crea al detectar un evento crítico</span>
                  ) : (
                    <>
                      <Marca tono="ok">AES-256-GCM</Marca>
                      <button
                        type="button"
                        className={styles.btnCopia}
                        onClick={() => verPdfOriginal(copiaCifrada)}
                        disabled={abriendoCopia || !puedeVerCopia}
                        title={
                          puedeVerCopia
                            ? "Descifra la copia en el servidor y la abre; el acceso queda registrado"
                            : "Solo un administrador puede ver el documento original"
                        }
                      >
                        <FaFilePdf aria-hidden="true" />
                        {abriendoCopia ? "Descifrando…" : "Ver PDF original"}
                      </button>
                      {errorCopia && (
                        <span className={styles.errorCopia} role="alert">
                          {errorCopia}
                        </span>
                      )}
                    </>
                  )}
                </Dato>
              </dl>

              <Subtitulo>Ruta de trazabilidad</Subtitulo>
              {cargandoFicha ? (
                <p className={styles.fichaAviso}>Cargando trazabilidad del documento…</p>
              ) : !fichaDoc?.trazabilidad_disponible ? (
                <p className={styles.fichaAviso}>
                  {errorFicha ? "No se pudo consultar la trazabilidad." : "El documento no tiene registros de trazabilidad cargados."}
                </p>
              ) : (
                <dl className={styles.datos}>
                  <Dato etiqueta="Recorrido">
                    <span className={styles.ruta}>
                      {fichaDoc.oficinas_recorridas.map((oficina, i) => (
                        <React.Fragment key={oficina}>
                          {i > 0 && <span className={styles.rutaFlecha} aria-hidden="true">→</span>}
                          <span className={styles.chip}>{oficina}</span>
                        </React.Fragment>
                      ))}
                    </span>
                  </Dato>
                  <Dato etiqueta="Origen → destino final">
                    {fichaDoc.oficina_inicial || SIN_DATO} → {fichaDoc.oficina_final || SIN_DATO}
                  </Dato>
                  <Dato etiqueta="Movimientos">
                    {fichaDoc.total_pasos} pasos
                    <span className={styles.nota}>
                      {fichaDoc.pasos_anomalos} anómalos · {fichaDoc.pasos_exterior} al exterior · {fichaDoc.alertas_directas} alertas directas
                    </span>
                  </Dato>
                  <Dato etiqueta="Estado actual">{fichaDoc.estado_actual || SIN_DATO}</Dato>
                  <Dato etiqueta="Tramitado por">{fichaDoc.usuarios_tramitaron.join(", ") || SIN_DATO}</Dato>
                  <Dato etiqueta="Periodo">
                    {formatearFecha(fichaDoc.primer_movimiento)} → {formatearFecha(fichaDoc.ultimo_movimiento)}
                    {fichaDoc.duracion_horas != null && (
                      <span className={styles.nota}>{formatearDuracion(fichaDoc.duracion_horas)}</span>
                    )}
                  </Dato>
                  <Dato etiqueta="Score máx. trazabilidad" mono>
                    {fichaDoc.max_score_traza != null ? formatearNumero(fichaDoc.max_score_traza, 4) : SIN_DATO}
                  </Dato>
                </dl>
              )}
            </section>

            <section className={styles.panel} aria-labelledby={`${tituloId}-usr`}>
              <h3 id={`${tituloId}-usr`} className={styles.panelTitulo}>
                Usuario investigado
              </h3>
              <dl className={styles.datos}>
                <Dato etiqueta="Nombre">{fichaUsr?.nombre || dataActiva.nombre_usuario || "Desconocido"}</Dato>
                <Dato etiqueta="Rol institucional">
                  <RoleBadge role={fichaUsr?.rol || dataActiva.name_role || dataActiva.rol || dataActiva.role} size="small" />
                </Dato>
                <Dato etiqueta="ID / DNI" mono>
                  {formatearId(dataActiva.id_user)}
                </Dato>
                <Dato etiqueta="Oficina">{fichaUsr?.oficina || dataActiva.name_oficina || SIN_DATO}</Dato>
                <Dato etiqueta="Sesión de auditoría" mono>
                  Doc {formatearId(dataActiva.sesion_traza_id ?? fichaDoc?.sesion_traza_id)} · Ev{" "}
                  {formatearId(dataActiva.sesion_eventos_id ?? fichaUsr?.perfil_historico?.sesion_eventos_id)}
                </Dato>
              </dl>

              <Subtitulo>Actividad sobre este documento</Subtitulo>
              {cargandoFicha ? (
                <p className={styles.fichaAviso}>Cargando actividad del usuario…</p>
              ) : !actividad?.total_eventos ? (
                <p className={styles.fichaAviso}>
                  {errorFicha ? "No se pudo consultar la actividad." : "Sin eventos del usuario registrados sobre este documento."}
                </p>
              ) : (
                <dl className={styles.datos}>
                  <Dato etiqueta="Eventos">
                    {actividad.total_eventos}
                    <span className={styles.ruta}>
                      {Object.entries(actividad.por_tipo).map(([tipo, cantidad]) => (
                        <span key={tipo} className={styles.chip}>{capitalizar(tipo.toLowerCase())} · {cantidad}</span>
                      ))}
                    </span>
                  </Dato>
                  <Dato etiqueta="Fuera de horario">
                    {actividad.fuera_horario} de {actividad.total_eventos}
                  </Dato>
                  <Dato etiqueta="Volumen manipulado" mono>{formatearNumero(actividad.mb_total)} MB</Dato>
                  <Dato etiqueta="Periodo">
                    {formatearFecha(actividad.primer_evento)} → {formatearFecha(actividad.ultimo_evento)}
                  </Dato>
                  <Dato etiqueta="Score máx. eventos" mono>
                    {actividad.max_score_eventos != null ? formatearNumero(actividad.max_score_eventos, 4) : SIN_DATO}
                    <span className={styles.nota}>
                      {actividad.eventos_criticos} críticos · {actividad.alertas_directas} alertas directas
                    </span>
                  </Dato>
                </dl>
              )}

              {perfil && (
                <>
                  <Subtitulo>Perfil histórico de comportamiento</Subtitulo>
                  <dl className={styles.datos}>
                    <Dato etiqueta="Nivel de riesgo">
                      <Marca tono={(NIVELES[String(perfil.nivel_riesgo || "").toLowerCase()] || NIVELES.bajo).tono}>
                        {(NIVELES[String(perfil.nivel_riesgo || "").toLowerCase()] || NIVELES.bajo).label}
                      </Marca>
                      {perfil.score_riesgo != null && (
                        <span className={styles.nota}>score {formatearNumero(perfil.score_riesgo)} / 30</span>
                      )}
                    </Dato>
                    <Dato etiqueta="Eventos históricos">
                      {perfil.n_eventos ?? SIN_DATO}
                      <span className={styles.nota}>
                        {perfil.n_anomalos ?? 0} anómalos · {perfil.n_fuera_horario ?? 0} fuera de horario
                      </span>
                    </Dato>
                    <Dato etiqueta="Ritmo habitual">
                      {formatearNumero(perfil.media_eventos_hora)} eventos/hora · {formatearNumero(perfil.media_mb_dia)} MB/día
                    </Dato>
                    <Dato etiqueta="Documentos clasificados">
                      {formatearPorcentaje(perfil.pct_secreto)} SECRETO · {formatearPorcentaje(perfil.pct_reservado)} RESERVADO
                      <span className={styles.nota}>{perfil.n_docs_secreto ?? 0} accesos a SECRETO</span>
                    </Dato>
                    <Dato etiqueta="Acciones de riesgo">
                      {perfil.n_descargas ?? 0} descargas
                      <span className={styles.nota}>
                        {formatearPorcentaje(perfil.pct_eliminar)} eliminaciones · {formatearPorcentaje(perfil.pct_guardar_copia)} copias
                      </span>
                    </Dato>
                  </dl>
                </>
              )}

              {alcance && (
                <>
                  <Subtitulo>Alcance en el sistema</Subtitulo>
                  <dl className={styles.datos}>
                    <Dato etiqueta="Documentos accedidos">{alcance.documentos_distintos}</Dato>
                    <Dato etiqueta="Eventos totales">{alcance.eventos_totales}</Dato>
                    <Dato etiqueta="Incidentes registrados">{alcance.incidentes_registrados}</Dato>
                  </dl>
                </>
              )}
            </section>
          </div>

          {/* Gauge de Riesgo Multi-Dominio */}
          <div className={`${styles.embed} ${styles.embedTarjeta}`} data-pdf-section="keep">
            <ScoreGauge incidente={dataActiva} />
          </div>

          {/* Explicabilidad XAI: Desglose de Motivos */}
          <div className={`${styles.embed} ${styles.embedDoble}`} data-pdf-section="keep">
            <MotivosDesglose
              motivosTraza={dataActiva.motivos_trazabilidad}
              motivosEventos={dataActiva.motivos_eventos}
            />
          </div>

          {/* Storyline Timeline: Reconstrucción Cronológica */}
          <div className={`${styles.embed} ${styles.embedTarjeta}`}>
            <StorylineTimeline storyline={dataActiva.storyline} />
          </div>

          {/* Acciones de Contención SOC e Informe Pericial */}
          <div className={`${styles.embed} ${styles.embedTarjeta}`} data-pdf-section="keep">
            <AccionesContencion incidente={dataActiva} />
          </div>
        </div>
      </div>
    </div>
  );
}
