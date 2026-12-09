import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "react-router";
import { FaBolt, FaFileShield, FaLock, FaUserShield } from "react-icons/fa6";
import { API_MACHINE } from "../../api/apiRestMachine";
import { useEstadoEvaluacion } from "../../api/apiEvaluacion";
import {
  cargarCSVSimuladorAPI,
  detenerSimuladorAPI,
  getEstadoSimuladorAPI,
  getHistorialSimuladorAPI,
  iniciarSimuladorAPI,
  limpiarSimuladorAPI,
  pausarSimuladorAPI,
  reanudarSimuladorAPI,
} from "../../api/apiEventos";
import { CLAVE_BLOQUEOS, getInformeEventoAPI, getUltimoBloqueoUsuarioAPI } from "../../api/apiContencion";
import TablaBloqueos from "../contencion/componentes/tabla_bloqueos/TablaBloqueos";
import ReporteForense from "../contencion/componentes/reporte_forense/ReporteForense";
import ControlSimulador from "./componentes/control_simulador/ControlSimulador";
import BannerUltimoEvento from "./componentes/banner_ultimo_evento/BannerUltimoEvento";
import InyeccionCasos from "./componentes/inyeccion_casos/InyeccionCasos";
import BadgeNivel from "../../components/nivel_riesgo/BadgeNivel";
import LeyendaNiveles from "../../components/nivel_riesgo/LeyendaNiveles";
import GraficosDeteccion from "./deteccion_automatica/GraficosDeteccion";
import ResumenSesion, { ResultadoEvento } from "./componentes/resumen_sesion/ResumenSesion";
import { ETIQUETAS_REALES, RESULTADOS, cumpleResultado, etiquetaTipo } from "./verificacion";
import styles from "./MotorEventos.module.css";
import { resolverInformeUsuario } from "./reporteUsuario";

const MAX_FEED = 300;
// Demo corta y etiquetada (server: preparar_demo_etiquetada.py), solo con eventos del periodo de prueba.
const ARCHIVO_SIMULACION = "dataset/eventos_simulador_demo.csv";
const VACIO = { eventos: [], resumen: { total: 0, criticos: 0, anomalias: 0, con_prediccion: 0, puntuados: 0, suma: 0 } };
const score = (valor) => (valor == null ? "—" : Number(valor).toFixed(4));

function incorporarEvento({ eventos, resumen }, evento) {
  const id = evento.evento_registro_id;
  if (id != null) {
    const indice = eventos.findIndex((e) => e.evento_registro_id === id);
    if (indice >= 0) {
      return { eventos: eventos.map((e, i) => i === indice ? { ...e, ...evento } : e), resumen };
    }
    const ultimo = eventos.at(-1)?.evento_registro_id;
    if (eventos.length === MAX_FEED && ultimo != null && id < ultimo) return { eventos, resumen };
  }

  const recientes = [evento, ...eventos]
    .sort((a, b) => (b.evento_registro_id ?? Number.MAX_SAFE_INTEGER) - (a.evento_registro_id ?? Number.MAX_SAFE_INTEGER))
    .slice(0, MAX_FEED);
  return {
    eventos: recientes,
    resumen: {
      total: resumen.total + 1,
      criticos: resumen.criticos + Number(evento.nivel_riesgo === "critico"),
      anomalias: resumen.anomalias + Number(evento.es_anomalia === true),
      con_prediccion: resumen.con_prediccion + Number(evento.es_anomalia != null),
      puntuados: resumen.puntuados + Number(evento.score_final != null),
      suma: resumen.suma + Number(evento.score_final ?? 0),
    },
  };
}

export default function MotorEventos({ mostrarDetalleEvento = true, mostrarPuntajesModelos = true, mostrarScorePromedio = true, mostrarMetricasVerificacion = true, mostrarAyudaResumen = true, mostrarNumeracionTabla = false }) {
  const estadoModelo = useEstadoEvaluacion();
  const queryClient = useQueryClient();
  const [reporte, setReporte] = useState(null);
  const [usuarioReporteCargando, setUsuarioReporteCargando] = useState(null);
  const consultaReportePendiente = useRef(false);
  const [alertaBloqueo, setAlertaBloqueo] = useState(null);
  const [inyectando, setInyectando] = useState(false);
  const [{ eventos, resumen }, setRegistro] = useState(VACIO);
  const [estadoHistorial, setEstadoHistorial] = useState("cargando");
  const cargaHistorial = useRef(null);
  const [simulador, setSimulador] = useState({});
  const [conexion, setConexion] = useState("Conectando");
  const [intervalo, setIntervalo] = useState(1);
  const [cargando, setCargando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");
  const [seleccionado, setSeleccionado] = useState(null);
  const [filtros, setFiltros] = useState({ nivel_riesgo: "", busqueda: "", resultado: "" });
  const ultimaAccion = useRef(false);
  const modeloEventos = estadoModelo.data?.modelos?.find((m) => m.dominio === "eventos");
  const umbral = eventos[0]?.umbral_anomalia ?? modeloEventos?.umbral ?? 0.66;

  const cargarHistorial = useCallback(async () => {
    cargaHistorial.current?.controlador.abort();
    const carga = { controlador: new AbortController(), recibidos: [] };
    cargaHistorial.current = carga;
    try {
      const historial = await getHistorialSimuladorAPI(MAX_FEED, carga.controlador.signal);
      if (cargaHistorial.current !== carga) return;
      setRegistro(carga.recibidos.reduce(incorporarEvento, historial));
      setEstadoHistorial("");
    } catch {
      if (cargaHistorial.current === carga) setEstadoHistorial("error");
    } finally {
      if (cargaHistorial.current === carga) cargaHistorial.current = null;
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    let socket;
    let reconectar;
    queueMicrotask(() => {
      if (vivo) cargarHistorial();
    });
    getEstadoSimuladorAPI()
      .then((estado) => {
        if (vivo) {
          setSimulador(estado);
          setIntervalo(estado.intervalo || 1);
        }
      })
      .catch(() => {
        if (vivo) setError("No se pudo consultar el estado del simulador.");
      });
    const conectar = () => {
      if (!vivo) return;
      setConexion("Conectando");
      const url = new URL(API_MACHINE, window.location.origin);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.pathname = url.pathname.replace(/\/$/, "") + "/eventos/ws/monitoreo";
      socket = new WebSocket(url.toString());
      socket.onopen = () => {
        if (vivo) setConexion("Conectado");
      };
      socket.onmessage = (mensaje) => {
        if (!vivo) return;
        let data;
        try {
          data = JSON.parse(mensaje.data);
        } catch {
          return;
        }
        if (data.simulador) setSimulador(data.simulador);
        if (data.tipo === "CONEXION_ESTABLECIDA") cargarHistorial();
        if (data.tipo === "CUENTA_DESBLOQUEADA") {
          queryClient.invalidateQueries({ queryKey: [CLAVE_BLOQUEOS] });
          setAlertaBloqueo((actual) => (actual?.id_user === data.bloqueo?.id_user ? null : actual));
        }
        if (data.tipo === "INYECCION_FINALIZADA" && data.inyeccion) {
          const { titulo, nombre, nivel_alcanzado: nivel, score_maximo: pico, error: fallo } = data.inyeccion;
          setInyectando(false);
          if (fallo) toast.error(`El caso «${titulo}» se interrumpió: ${fallo}`);
          else
            toast.success(
              `Caso «${titulo}» terminado: ${nombre} llegó a nivel ${nivel.toUpperCase()} (${(pico * 100).toFixed(1)} %)`,
            );
        }
        if (data.tipo === "NUEVO_EVENTO" && data.evento) {
          const evento = data.evento;
          if (evento.bloqueo) {
            const { bloqueo } = evento;
            setAlertaBloqueo(bloqueo);
            toast.error(
              `Cuenta bloqueada: ${bloqueo.nombre_usuario} · score ${(bloqueo.score_final * 100).toFixed(1)} %`,
              {
                description: bloqueo.motivo,
                duration: 10000,
                action: { label: "Ver reporte", onClick: (event) => setReporte({ idBloqueo: bloqueo.id, disparador: event.currentTarget }) },
              },
            );
            queryClient.invalidateQueries({ queryKey: [CLAVE_BLOQUEOS] });
          }
          cargaHistorial.current?.recibidos.push(evento);
          setRegistro((prev) => incorporarEvento(prev, evento));
        }
      };
      socket.onclose = () => {
        if (vivo) {
          setConexion("Desconectado");
          reconectar = setTimeout(conectar, 3000);
        }
      };
      socket.onerror = () => socket.close();
    };
    conectar();
    return () => {
      vivo = false;
      cargaHistorial.current?.controlador.abort();
      cargaHistorial.current = null;
      clearTimeout(reconectar);
      socket?.close();
    };
  }, [cargarHistorial, queryClient]);

  const ejecutar = async (accion) => {
    if (ultimaAccion.current) return false;
    ultimaAccion.current = true;
    setCargando(true);
    setError("");
    try {
      const resultado = await accion();
      setSimulador(resultado.simulador || resultado);
      return true;
    } catch (e) {
      setError(
        typeof e?.response?.data?.detail === "string"
          ? e.response.data.detail
          : "No se pudo ejecutar la acción del simulador.",
      );
      return false;
    } finally {
      ultimaAccion.current = false;
      setCargando(false);
    }
  };
  const subir = async (file) => {
    setSubiendo(true);
    try {
      return await ejecutar(() => cargarCSVSimuladorAPI({ file, intervalo, autoIniciar: true }));
    } finally {
      setSubiendo(false);
    }
  };
  const verReporteUsuario = async (evento, disparador) => {
    if (consultaReportePendiente.current) return;
    consultaReportePendiente.current = true;
    setUsuarioReporteCargando(String(evento.id_user));
    try {
      const resultado = await resolverInformeUsuario(evento, getUltimoBloqueoUsuarioAPI, getInformeEventoAPI);
      setReporte({ ...resultado, disparador, idEventoSeleccionado: evento.id_evento });
    } catch (e) {
      if (e.code === "SIN_EVIDENCIA_PERSISTIDA") {
        toast.info(e.message);
      } else {
        toast.error("No se pudo abrir el reporte forense del usuario. Inténtalo nuevamente.");
      }
    } finally {
      consultaReportePendiente.current = false;
      setUsuarioReporteCargando(null);
    }
  };
  const visibles = eventos.filter((e) => {
    const riesgo = filtros.nivel_riesgo;
    const cumpleRiesgo = !riesgo || (riesgo === "anomalia" ? e.es_anomalia : e.nivel_riesgo === riesgo);
    const texto = [e.id_evento, e.name_user, e.name_oficina, e.name_tipo_evento].join(" ").toLowerCase();
    return cumpleRiesgo && cumpleResultado(e, filtros.resultado) && texto.includes(filtros.busqueda.toLowerCase());
  });
  const hayEtiquetas = eventos.some((e) => e.verificacion);
  useEffect(() => {
    if (!inyectando) return undefined;
    const respaldo = setTimeout(() => setInyectando(false), 60000); // por si se pierde el aviso de fin
    return () => clearTimeout(respaldo);
  }, [inyectando]);
  const limpiar = async () => {
    if (
      !window.confirm(
        "Se eliminarán los eventos de simulación, los perfiles online y los bloqueos generados por la simulación. ¿Continuar?",
      )
    )
      return;
    if (await ejecutar(limpiarSimuladorAPI)) {
      setRegistro(VACIO);
      setEstadoHistorial("cargando");
      cargarHistorial();
      setSeleccionado(null);
      setFiltros((prev) => ({ ...prev, resultado: "" }));
      setAlertaBloqueo(null);
      queryClient.invalidateQueries({ queryKey: [CLAVE_BLOQUEOS] });
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>
            <FaBolt /> Detección de eventos en tiempo real
          </h1>
          <p>Isolation Forest 0.40 + LSTM Autoencoder 0.60 · suma de pesos = 1.00</p>
        </div>
        <span className={conexion === "Conectado" ? styles.conectado : styles.estado}>{conexion}</span>
      </header>
      <LeyendaNiveles />
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <ControlSimulador
        simuladorEstado={simulador}
        intervaloConfig={intervalo}
        setIntervaloConfig={setIntervalo}
        cargandoAccion={cargando || conexion !== "Conectado"}
        onIniciar={() =>
          ejecutar(() =>
            iniciarSimuladorAPI({ intervalo, archivo: simulador.archivo || ARCHIVO_SIMULACION, loop: false }),
          )
        }
        onPausar={() => ejecutar(pausarSimuladorAPI)}
        onReanudar={() => ejecutar(reanudarSimuladorAPI)}
        onDetener={() => ejecutar(detenerSimuladorAPI)}
        onLimpiarFeed={limpiar}
        onUploadCSV={subir}
        isUploadingCSV={subiendo}
      />
      <InyeccionCasos inyectando={inyectando} setInyectando={setInyectando} desactivado={conexion !== "Conectado"} />
      {alertaBloqueo && (
        <div role="alert" className={styles.alertaBloqueo}>
          <FaLock />
          <div>
            <strong>
              Cuenta bloqueada: {alertaBloqueo.nombre_usuario} (ID {alertaBloqueo.id_user})
            </strong>
            <span>
              Score {(alertaBloqueo.score_final * 100).toFixed(1)} % · {alertaBloqueo.motivo} · {alertaBloqueo.codigo}
            </span>
          </div>
          <button type="button" onClick={(event) => setReporte({ idBloqueo: alertaBloqueo.id, disparador: event.currentTarget })}>
            Ver reporte forense
          </button>
          <button type="button" onClick={() => setAlertaBloqueo(null)}>
            Cerrar
          </button>
        </div>
      )}
      <ResumenSesion
        resumen={resumen}
        verificacion={simulador.verificacion}
        umbral={umbral}
        filtros={filtros}
        setFiltros={setFiltros}
        mostrarScorePromedio={mostrarScorePromedio}
        mostrarMetricas={mostrarMetricasVerificacion}
        mostrarAyuda={mostrarAyudaResumen}
      />
      {mostrarDetalleEvento && <BannerUltimoEvento evento={seleccionado || eventos[0]} />}
      {mostrarDetalleEvento && (
        <TablaBloqueos
          estado="activos"
          compacta
          titulo="Cuentas bloqueadas"
          descripcion="Bloqueo automático al superar el 75 % de score. Abre el reporte forense o desbloquea con justificación."
        />
      )}
      <GraficosDeteccion eventos={eventos} filtros={filtros} setFiltros={setFiltros} umbralAnomalia={umbral} />
      {!mostrarDetalleEvento && (
        <TablaBloqueos
          estado="activos"
          compacta
          titulo="Cuentas bloqueadas"
          descripcion="Bloqueo automático al superar el 75 % de score. Abre el reporte forense o desbloquea con justificación."
        />
      )}
      <section className={styles.panel}>
        <div className={styles.header}>
          <div>
            <h2>Registro de eventos</h2>
            <p>Hasta {MAX_FEED} eventos recientes del simulador.{mostrarDetalleEvento && " Selecciona uno para inspeccionarlo."}</p>
          </div>
          <input
            aria-label="Buscar eventos"
            placeholder="Buscar usuario, oficina o acción…"
            value={filtros.busqueda}
            onChange={(e) => setFiltros((prev) => ({ ...prev, busqueda: e.target.value }))}
          />
          {filtros.resultado && (
            <button type="button" onClick={() => setFiltros((prev) => ({ ...prev, resultado: "" }))}>
              Quitar filtro: {RESULTADOS[filtros.resultado]?.plural}
            </button>
          )}
          {filtros.nivel_riesgo && (
            <button type="button" onClick={() => setFiltros((prev) => ({ ...prev, nivel_riesgo: "" }))}>
              Quitar filtro: {filtros.nivel_riesgo}
            </button>
          )}
        </div>
        {estadoHistorial === "cargando" && <p role="status" className={styles.vacio}>Recuperando eventos guardados…</p>}
        {estadoHistorial === "error" && (
          <div role="alert" className={styles.error}>
            No se pudo recuperar el historial. <button type="button" onClick={() => {
              setEstadoHistorial("cargando");
              cargarHistorial();
            }}>Reintentar</button>
          </div>
        )}
        <div className={styles.tablaScroll}>
          <table>
            <thead>
              <tr>
                {mostrarNumeracionTabla && <th scope="col">N.º</th>}
                <th>Evento</th>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Acción</th>
                {mostrarPuntajesModelos && <th>IF · 40%</th>}
                {mostrarPuntajesModelos && <th>LSTM · 60%</th>}
                <th>Score F.</th>
                <th>Riesgo</th>
                <th>Predicción</th>
                {hayEtiquetas && <th>Etiqueta real</th>}
                {hayEtiquetas && <th>Resultado</th>}
                <th>Informe</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((e, i) => {
                const [fecha, ...hora] = String(e.fecha_evento ?? "—").trim().replace("T", " ").split(/\s+/);
                return (
                <tr key={(e.evento_registro_id || e.id_evento) + "-" + i}>
                  {mostrarNumeracionTabla && <td>{i + 1}</td>}
                  <td>
                    {mostrarDetalleEvento
                      ? <button type="button" onClick={() => setSeleccionado(e)}>#{e.id_evento}</button>
                      : `#${e.id_evento}`}
                  </td>
                  <td>
                    <span>{fecha || "—"}</span>
                    {hora.length > 0 && <small className={styles.fechaHora}>{hora.join(" ")}</small>}
                  </td>
                  <td>
                    {e.cuenta_bloqueada && <FaLock title="Cuenta bloqueada" className={styles.candado} />} {e.name_user}
                  </td>
                  <td>{e.name_tipo_evento}</td>
                  {mostrarPuntajesModelos && <td>{score(e.score_if_norm)}</td>}
                  {mostrarPuntajesModelos && <td>{score(e.score_lstm_norm)}</td>}
                  <td>
                    <strong>{score(e.score_final)}</strong>
                  </td>
                  <td>
                    <BadgeNivel nivel={e.nivel_riesgo} />
                  </td>
                  <td>{e.es_anomalia == null ? "Sin registro" : e.es_anomalia ? "Anomalía" : "Normal"}</td>
                  {hayEtiquetas && (
                    <td>
                      {e.verificacion ? ETIQUETAS_REALES[e.verificacion.etiqueta_real] : "—"}
                      {e.verificacion?.tipo_anomalia && (
                        <small className={styles.tipoAnomalia}>{etiquetaTipo(e.verificacion.tipo_anomalia)}</small>
                      )}
                    </td>
                  )}
                  {hayEtiquetas && (
                    <td>
                      <ResultadoEvento resultado={e.verificacion?.resultado} />
                    </td>
                  )}
                  <td>
                    <button
                      type="button"
                      className={styles.botonReporte}
                      disabled={usuarioReporteCargando !== null}
                      aria-label={`Ver reporte forense de ${e.name_user || `usuario ${e.id_user}`}`}
                      aria-busy={usuarioReporteCargando === String(e.id_user)}
                      title="Ver el reporte del bloqueo de la cuenta o el informe del evento"
                      onClick={(click) => {
                        click.stopPropagation();
                        verReporteUsuario(e, click.currentTarget);
                      }}
                    >
                      <FaFileShield aria-hidden="true" />{" "}
                      {usuarioReporteCargando === String(e.id_user) ? "Buscando…" : "Reporte"}
                    </button>
                    {e.id_user != null && (
                      <Link to={`/auditoria/usuarios/${e.id_user}`} className={styles.enlaceHistorial}
                        title="Ver toda la actividad registrada de este usuario">
                        <FaUserShield aria-hidden="true" /> Historial
                      </Link>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!visibles.length && !estadoHistorial && (
          <p className={styles.vacio}>Sin eventos para mostrar. Inicia la simulación o ajusta los filtros.</p>
        )}
        {mostrarDetalleEvento && seleccionado && (
          <button type="button" onClick={() => setSeleccionado(null)}>
            Volver al último evento
          </button>
        )}
      </section>
      {reporte && <ReporteForense {...reporte} onClose={() => setReporte(null)} />}
    </div>
  );
}
