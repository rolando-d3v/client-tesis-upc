import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import {
  FaArrowLeft,
  FaArrowsRotate,
  FaBuilding,
  FaCircleInfo,
  FaDownload,
  FaFileLines,
  FaFileShield,
  FaListUl,
  FaLock,
  FaLockOpen,
  FaMagnifyingGlassChart,
  FaTriangleExclamation,
  FaUserClock,
  FaUserShield,
} from "react-icons/fa6";
import { getInformeEventoAPI, useHistorialUsuario } from "../../../api/apiContencion";
import BadgeNivel from "../../../components/nivel_riesgo/BadgeNivel";
import LeyendaNiveles from "../../../components/nivel_riesgo/LeyendaNiveles";
import { infoNivel, NIVELES_RIESGO, nivelDeScore } from "../../../config/nivelesRiesgo";
import { exportarElementoPDF } from "../../../tools/exportarPDF";
import ReporteForense from "../../contencion/componentes/reporte_forense/ReporteForense";
import { fechaHora, porcentaje } from "../../contencion/formato";
import GraficosHistorial from "../componentes/graficos_historial/GraficosHistorial";
import TablaEventosUsuario from "../componentes/tabla_eventos_usuario/TablaEventosUsuario";
import {
  aplicarFiltro,
  ETIQUETA_ACCION,
  FILTROS_INICIALES,
  idUsuarioValido,
  numero,
  proporciones,
  textoPorcentaje,
} from "../historial";
import styles from "./historialUsuario.module.css";

function Seccion({ id, icono, titulo, descripcion, children, pdf = "keep", seccionRef }) {
  return (
    <section id={id} ref={seccionRef} className={styles.seccion}
      {...(pdf === "ignorar" ? { "data-pdf-ignore": "true" } : { "data-pdf-section": "keep" })}>
      <header>
        <h2>{icono} {titulo}</h2>
        {descripcion && <p>{descripcion}</p>}
      </header>
      {children}
    </section>
  );
}

function Kpi({ etiqueta, valor, detalle, alerta = false }) {
  return (
    <div className={alerta ? `${styles.kpi} ${styles.kpiAlerta}` : styles.kpi}>
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      {detalle && <small>{detalle}</small>}
    </div>
  );
}

// Barra de proporción con su etiqueta y cifra al lado: el color nunca es el único canal.
function Proporciones({ filas, etiqueta = (clave) => clave, color = () => "#64748b", onElegir }) {
  return (
    <ul className={styles.proporciones}>
      {filas.map((f) => {
        const contenido = (
          <>
            <span className={styles.propNombre}>{etiqueta(f.clave)}</span>
            <span className={styles.propBarra}><i style={{ width: `${Math.max(f.pct, f.n ? 1 : 0)}%`, background: color(f.clave) }} /></span>
            <span className={styles.propCifra}>{numero(f.n)} <small>{f.pct.toLocaleString("es-PE", { maximumFractionDigits: 1 })} %</small></span>
          </>
        );
        return (
          <li key={f.clave}>
            {onElegir ? (
              <button type="button" onClick={() => onElegir(f.clave)} title="Filtrar los eventos por este valor">{contenido}</button>
            ) : <div>{contenido}</div>}
          </li>
        );
      })}
    </ul>
  );
}

function Hallazgos({ hallazgos }) {
  return (
    <ul className={styles.hallazgos}>
      {hallazgos.map((h) => (
        <li key={h.titulo} className={styles[`sev_${h.severidad}`]}>
          <span className={styles.severidad}>{h.severidad === "info" ? "Info" : h.severidad}</span>
          <div><strong>{h.titulo}</strong><p>{h.detalle}</p></div>
        </li>
      ))}
    </ul>
  );
}

function Guia({ referencias }) {
  return (
    <details className={styles.guia} open data-pdf-ignore="true">
      <summary><FaCircleInfo aria-hidden="true" /> Cómo leer esta página</summary>
      <ul>
        <li><strong>Score de riesgo (0 a 100 %)</strong>: qué tan raro es un evento frente al comportamiento con que se entrenaron los modelos. No es una probabilidad de culpa: un score alto indica que algo se aparta de lo normal y merece revisión.</li>
        <li><strong>Isolation Forest</strong> evalúa el evento aislado (hora, documento, tamaño, oficina). <strong>LSTM Autoencoder</strong> evalúa la secuencia de sus últimos eventos. El score final los combina (40 % y 60 %).</li>
        <li>Con un score ≥ {porcentaje(referencias?.umbral_critico ?? 0.75, 0)} la cuenta se <strong>bloquea automáticamente</strong> y se genera un reporte forense con huella SHA-256.</li>
        <li>Empiece por los <strong>hallazgos</strong>; luego use los gráficos para ver cuándo ocurrió y la tabla para revisar cada evento. Un clic en un día del gráfico o en una barra de distribución filtra la tabla.</li>
      </ul>
      <LeyendaNiveles />
    </details>
  );
}

function Contenido({ idUser }) {
  const { data, isLoading, isError, error, isFetching, refetch } = useHistorialUsuario(idUser);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [reporte, setReporte] = useState(null);
  const [informe, setInforme] = useState(null);
  const [informeCargando, setInformeCargando] = useState(null);
  const [generando, setGenerando] = useState(false);
  const hojaRef = useRef(null);
  const tablaRef = useRef(null);

  const filtrarTabla = (cambios) => {
    setFiltros((prev) => aplicarFiltro(prev, cambios));
    tablaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const verInforme = async (evento, disparador) => {
    setInformeCargando(evento.registro_id);
    try {
      setInforme({ informeConsulta: await getInformeEventoAPI(evento.registro_id), disparador });
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? "No se pudo generar el informe del evento.");
    } finally {
      setInformeCargando(null);
    }
  };

  const descargarPDF = async () => {
    setGenerando(true);
    try {
      await exportarElementoPDF(hojaRef.current, `Historial-usuario-${idUser}`, { titulo: `Historial del usuario ${idUser}` });
    } catch (e) {
      console.error("No se pudo generar el PDF del historial.", e);
      toast.error("No se pudo generar el PDF. Inténtalo de nuevo.");
    } finally {
      setGenerando(false);
    }
  };

  if (isLoading) return <p className={styles.mensaje}>Cargando el historial del usuario {idUser}…</p>;
  if (isError) {
    const noExiste = error?.response?.status === 404;
    return (
      <div className={styles.mensaje}>
        <FaTriangleExclamation aria-hidden="true" />
        <p>{noExiste ? `No hay eventos ni bloqueos registrados para el usuario ${idUser}.` : "No se pudo cargar el historial del usuario."}</p>
        {!noExiste && <button type="button" onClick={() => refetch()}>Reintentar</button>}
        <Link to="/auditoria/usuarios">Buscar otro usuario</Link>
      </div>
    );
  }

  const { usuario, resumen, referencias, perfil_habitual: perfil } = data;
  const total = resumen.total_eventos ?? 0;
  const bloqueoActivo = data.bloqueos.find((b) => b.activo);
  const niveles = [...NIVELES_RIESGO].reverse().map((n) => ({
    clave: n.id, n: Number(data.por_nivel[n.id] ?? 0), pct: total ? (100 * Number(data.por_nivel[n.id] ?? 0)) / total : 0,
  }));
  const riesgoAlto = Number(data.por_nivel.alto ?? 0) + Number(data.por_nivel.critico ?? 0);
  const acciones = Object.keys(data.por_accion).filter((a) => a !== "SIN DATO");
  const clasificaciones = Object.keys(data.por_clasificacion).filter((c) => c !== "SIN DATO");

  return (
    <article className={styles.hoja} ref={hojaRef}>
      <header className={styles.cabecera} data-pdf-section="keep">
        <div className={styles.identidad}>
          <span className={styles.avatar}><FaUserShield aria-hidden="true" /></span>
          <div>
            <h1>{usuario.nombre?.trim() || `Usuario ${usuario.id_user}`}</h1>
            <p>ID {usuario.id_user} · Rol {usuario.rol ?? "—"} · Oficina principal {usuario.oficina_principal ?? "—"}</p>
            <p className={styles.periodo}>
              Actividad registrada del {fechaHora(resumen.primer_evento)} al {fechaHora(resumen.ultimo_evento)}
            </p>
          </div>
        </div>
        <div className={styles.estadoCuenta}>
          {usuario.cuenta_bloqueada ? (
            <span className={styles.bloqueada}><FaLock aria-hidden="true" /> Cuenta bloqueada</span>
          ) : (
            <span className={styles.activa}><FaLockOpen aria-hidden="true" /> Cuenta activa</span>
          )}
          <div className={styles.acciones}>
            {bloqueoActivo && (
              <button type="button" className={styles.botonPrincipal} onClick={() => setReporte(bloqueoActivo.id)}>
                <FaFileShield aria-hidden="true" /> Reporte del bloqueo
              </button>
            )}
            <button type="button" onClick={() => refetch()} disabled={isFetching}>
              <FaArrowsRotate aria-hidden="true" /> {isFetching ? "Actualizando…" : "Actualizar"}
            </button>
            <button type="button" onClick={descargarPDF} disabled={generando}>
              <FaDownload aria-hidden="true" /> {generando ? "Generando…" : "Descargar PDF"}
            </button>
          </div>
        </div>
      </header>

      <Guia referencias={referencias} />

      <Seccion icono={<FaTriangleExclamation aria-hidden="true" />} titulo="Hallazgos principales"
        descripcion="Lectura automática de toda su actividad, de lo más grave a lo informativo. Cada hallazgo cita las cifras que lo sustentan.">
        <Hallazgos hallazgos={data.hallazgos} />
      </Seccion>

      <Seccion icono={<FaMagnifyingGlassChart aria-hidden="true" />} titulo="Resumen de actividad">
        <div className={styles.kpis}>
          <Kpi etiqueta="Eventos registrados" valor={numero(total)} detalle={`${numero(resumen.dias_activos)} días activos`} />
          <Kpi etiqueta="Riesgo alto o crítico" valor={numero(riesgoAlto)} detalle={textoPorcentaje(riesgoAlto, total)} alerta={riesgoAlto > 0} />
          <Kpi etiqueta="Score máximo" valor={porcentaje(resumen.score_maximo)}
            detalle={<BadgeNivel nivel={nivelDeScore(resumen.score_maximo)} />} alerta={resumen.score_maximo >= referencias.umbral_alto} />
          <Kpi etiqueta="Score promedio" valor={porcentaje(resumen.score_promedio)} detalle="Nivel típico del usuario" />
          <Kpi etiqueta="Fuera de horario" valor={numero(resumen.fuera_horario)} detalle={textoPorcentaje(resumen.fuera_horario, total)} />
          <Kpi etiqueta="Fin de semana" valor={numero(resumen.fin_de_semana)} detalle={textoPorcentaje(resumen.fin_de_semana, total)} />
          <Kpi etiqueta="Acciones de alto impacto" valor={numero(resumen.acciones_alto_impacto)}
            detalle="Descargas, ediciones, eliminaciones o copias" alerta={resumen.acciones_alto_impacto > 0} />
          <Kpi etiqueta="Documentos distintos" valor={numero(resumen.documentos_distintos)} detalle={`${numero(resumen.mb_totales)} MB accedidos`} />
        </div>
        <div className={styles.tresColumnas}>
          <div>
            <h3>Por nivel de riesgo</h3>
            <Proporciones filas={niveles} etiqueta={(id) => <BadgeNivel nivel={id} />} color={(id) => infoNivel(id).color}
              onElegir={(nivel) => filtrarTabla({ nivel })} />
          </div>
          <div>
            <h3>Por acción</h3>
            <Proporciones filas={proporciones(data.por_accion)} etiqueta={(a) => ETIQUETA_ACCION[a] ?? a}
              onElegir={(accion) => filtrarTabla({ accion })} />
          </div>
          <div>
            <h3>Por clasificación del documento</h3>
            <Proporciones filas={proporciones(data.por_clasificacion)} onElegir={(clasificacion) => filtrarTabla({ clasificacion })} />
          </div>
        </div>
      </Seccion>

      <Seccion icono={<FaUserClock aria-hidden="true" />} titulo="¿Cuándo actúa?"
        descripcion="Evolución del riesgo en el tiempo y en qué horas y días trabaja el usuario.">
        <GraficosHistorial serieDiaria={data.serie_diaria} porHora={data.por_hora} porDiaSemana={data.por_dia_semana}
          referencias={referencias} onSeleccionarDia={(fecha) => filtrarTabla({ desde: fecha, hasta: fecha })} />
      </Seccion>

      <Seccion icono={<FaBuilding aria-hidden="true" />} titulo="¿Qué documentos y desde dónde?">
        <div className={styles.dosColumnas}>
          <div>
            <h3>Documentos con mayor riesgo</h3>
            <div className={styles.tablaScroll}>
              <table>
                <thead><tr><th>Documento</th><th>Accesos</th><th>Acciones</th><th>Score máx.</th><th>Último acceso</th></tr></thead>
                <tbody>
                  {data.documentos_riesgo.map((d) => (
                    <tr key={d.id_documento}>
                      <td>
                        <button type="button" className={styles.enlaceTabla} onClick={() => filtrarTabla({ documento: d.documento ?? "" })}
                          title="Ver todos los eventos sobre este documento">{d.documento ?? d.id_documento}</button>
                        <small>{d.clasificacion} · {d.tipo_documento}</small>
                      </td>
                      <td className={styles.num}>{numero(d.accesos)}</td>
                      <td>{d.acciones.map((a) => ETIQUETA_ACCION[a] ?? a).join(", ")}</td>
                      <td><BadgeNivel nivel={nivelDeScore(d.score_maximo)}>{porcentaje(d.score_maximo)}</BadgeNivel></td>
                      <td className={styles.nowrap}>{fechaHora(d.ultimo_acceso)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3>Oficinas desde las que operó</h3>
            <div className={styles.tablaScroll}>
              <table>
                <thead><tr><th>Oficina</th><th>Eventos</th><th>Score máx.</th><th>Período</th></tr></thead>
                <tbody>
                  {data.oficinas.map((o) => (
                    <tr key={o.id_oficina ?? o.oficina}>
                      <td>
                        {o.oficina ?? "—"}
                        {!o.en_entrenamiento && <small className={styles.nueva}>Nueva: sin eventos en el entrenamiento</small>}
                      </td>
                      <td className={styles.num}>{numero(o.eventos)} <small>{textoPorcentaje(o.eventos, total)}</small></td>
                      <td><BadgeNivel nivel={nivelDeScore(o.score_maximo)}>{porcentaje(o.score_maximo)}</BadgeNivel></td>
                      <td className={styles.nowrap}>{fechaHora(o.primer_acceso)}<small>{fechaHora(o.ultimo_acceso)}</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Seccion>

      <Seccion icono={<FaUserShield aria-hidden="true" />} titulo="Perfil habitual aprendido"
        descripcion="Línea base del usuario en el dataset de entrenamiento: contra esto comparan los modelos cada evento nuevo.">
        {perfil.disponible ? (
          <dl className={styles.perfil}>
            <div><dt>Eventos históricos</dt><dd>{numero(perfil.eventos_historicos)}</dd></div>
            <div><dt>Horas habituales</dt><dd>{perfil.horas_habituales.map((h) => `${h.hora} (${h.porcentaje} %)`).join(", ") || "—"}</dd></div>
            <div><dt>Actividad en fin de semana</dt><dd>{perfil.porcentaje_fin_de_semana} %</dd></div>
            <div><dt>Eventos por hora (promedio)</dt><dd>{perfil.eventos_por_hora_promedio ?? "—"}</dd></div>
            <div><dt>Oficinas habituales</dt><dd>{perfil.oficinas_habituales.map((o) => `${o.oficina} (${numero(o.eventos)})`).join(", ") || "—"}</dd></div>
          </dl>
        ) : <p className={styles.nota}>{perfil.nota}</p>}
      </Seccion>

      <Seccion icono={<FaLock aria-hidden="true" />} titulo="Bloqueos de la cuenta"
        descripcion="Cada bloqueo conserva su reporte forense tal como se generó, con su huella SHA-256.">
        {data.bloqueos.length ? (
          <div className={styles.tablaScroll}>
            <table>
              <thead><tr><th>Código</th><th>Bloqueo</th><th>Score</th><th>Motivo</th><th>Estado</th><th data-pdf-ignore="true">Reporte</th></tr></thead>
              <tbody>
                {data.bloqueos.map((b) => (
                  <tr key={b.id}>
                    <td><strong>{b.codigo}</strong><small>{b.origen}</small></td>
                    <td className={styles.nowrap}>{fechaHora(b.fecha_bloqueo)}</td>
                    <td><BadgeNivel nivel={nivelDeScore(b.score_final)}>{porcentaje(b.score_final)}</BadgeNivel></td>
                    <td className={styles.motivo}>{b.motivo}</td>
                    <td>{b.activo ? <span className={styles.bloqueada}>Vigente</span> :
                      <>Desbloqueada el {fechaHora(b.fecha_desbloqueo)}<small>{b.desbloqueado_por}: {b.justificacion_desbloqueo}</small></>}</td>
                    <td data-pdf-ignore="true">
                      <button type="button" className={styles.botonTabla} onClick={() => setReporte(b.id)}>
                        <FaFileShield aria-hidden="true" /> Reporte forense
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.nota}>La cuenta nunca fue bloqueada.</p>}
      </Seccion>

      <Seccion icono={<FaListUl aria-hidden="true" />} titulo="Todos los eventos" pdf="ignorar" seccionRef={tablaRef}
        descripcion="Cada acceso registrado. Despliega una fila para ver las puntuaciones de cada modelo y las reglas activadas, o abre su informe forense.">
        <TablaEventosUsuario idUser={idUser} filtros={filtros} setFiltros={setFiltros} acciones={acciones}
          clasificaciones={clasificaciones} conSimulacion={Number(data.por_origen.simulador ?? 0) > 0}
          umbralCritico={referencias.umbral_critico} onVerInforme={verInforme} informeCargando={informeCargando} />
      </Seccion>

      <p className={styles.pie} data-pdf-section="keep">
        <FaFileLines aria-hidden="true" /> Consulta generada el {new Date().toLocaleString("es-PE")}. Consultar este historial no bloquea ni
        desbloquea la cuenta. El PDF incluye el resumen; la lista completa de eventos se consulta en el sistema.
      </p>

      {reporte && <ReporteForense idBloqueo={reporte} enlaceHistorial={false} onClose={() => setReporte(null)} />}
      {informe && <ReporteForense {...informe} enlaceHistorial={false} onClose={() => setInforme(null)} />}
    </article>
  );
}

export default function HistorialUsuarioPage() {
  const { idUser: parametro } = useParams();
  const idUser = idUsuarioValido(parametro);
  return (
    <div className={styles.page}>
      <Link to="/auditoria/usuarios" className={styles.volver}><FaArrowLeft aria-hidden="true" /> Auditoría de usuarios</Link>
      {idUser ? (
        // La clave reinicia filtros y modales al pasar de un usuario a otro.
        <Contenido key={idUser} idUser={idUser} />
      ) : (
        <p className={styles.mensaje}>El identificador «{parametro}» no es un ID de usuario válido.</p>
      )}
    </div>
  );
}
