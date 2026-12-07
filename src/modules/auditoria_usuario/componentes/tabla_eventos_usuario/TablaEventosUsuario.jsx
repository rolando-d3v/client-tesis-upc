import { Fragment, useState } from "react";
import { FaChevronDown, FaChevronRight, FaFileShield, FaFilterCircleXmark } from "react-icons/fa6";
import { useEventosUsuario } from "../../../../api/apiContencion";
import BadgeNivel from "../../../../components/nivel_riesgo/BadgeNivel";
import { NIVELES_RIESGO } from "../../../../config/nivelesRiesgo";
import { fechaHora, porcentaje } from "../../../contencion/formato";
import {
  ACCIONES_ALTO_IMPACTO,
  aplicarFiltro,
  ETIQUETA_ACCION,
  FILTROS_INICIALES,
  filtrosActivos,
  numero,
  totalPaginas,
} from "../../historial";
import styles from "./tablaEventosUsuario.module.css";

function Detalle({ evento }) {
  return (
    <div className={styles.detalle}>
      <dl>
        <div><dt>Registro</dt><dd>#{evento.registro_id} · {evento.origen}</dd></div>
        <div><dt>Tipo de documento</dt><dd>{evento.tipo_documento ?? "—"}</dd></div>
        <div><dt>Destino del documento</dt><dd>{evento.destino ?? "—"}</dd></div>
        <div><dt>Tamaño</dt><dd>{evento.size_mb != null ? `${evento.size_mb} MB` : "—"}</dd></div>
        <div><dt>Isolation Forest (evento aislado)</dt><dd>{porcentaje(evento.score_if_norm)}</dd></div>
        <div><dt>LSTM Autoencoder (secuencia)</dt><dd>{porcentaje(evento.score_lstm_norm)}</dd></div>
      </dl>
      <div>
        <h4>Reglas institucionales activadas</h4>
        {evento.motivos?.length ? (
          <ul>
            {evento.motivos.map((m, i) => (
              <li key={`${m.codigo}-${i}`}><code>{m.codigo}</code>{m.descripcion}</li>
            ))}
          </ul>
        ) : (
          <p>Ninguna regla institucional se activó en este evento.</p>
        )}
      </div>
    </div>
  );
}

export default function TablaEventosUsuario({ idUser, filtros, setFiltros, acciones = [], clasificaciones = [],
  conSimulacion = false, umbralCritico = 0.75, onVerInforme, informeCargando }) {
  const { data, isLoading, isError, isFetching, isPlaceholderData } = useEventosUsuario(idUser, filtros);
  const [abiertos, setAbiertos] = useState(() => new Set());
  // El texto del documento se aplica con Enter o al salir del campo: una consulta por búsqueda, no por tecla.
  const [documento, setDocumento] = useState(filtros.documento);
  const cambiar = (cambios) => setFiltros((prev) => aplicarFiltro(prev, cambios));
  const aplicarDocumento = () => {
    if (documento.trim() !== filtros.documento) cambiar({ documento: documento.trim() });
  };
  const total = data?.total ?? 0;
  const paginas = totalPaginas(total, filtros.por_pagina);
  const desde = total ? (filtros.pagina - 1) * filtros.por_pagina + 1 : 0;
  const hasta = Math.min(filtros.pagina * filtros.por_pagina, total);
  const activos = filtrosActivos(filtros);
  const alternar = (id) =>
    setAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });

  return (
    <div className={styles.contenedor}>
      <div className={styles.filtros} data-pdf-ignore="true">
        <label>Nivel
          <select value={filtros.nivel} onChange={(e) => cambiar({ nivel: e.target.value })}>
            <option value="">Todos</option>
            {[...NIVELES_RIESGO].reverse().map((n) => <option key={n.id} value={n.id}>{n.etiqueta}</option>)}
          </select>
        </label>
        <label>Acción
          <select value={filtros.accion} onChange={(e) => cambiar({ accion: e.target.value })}>
            <option value="">Todas</option>
            {acciones.map((a) => <option key={a} value={a}>{ETIQUETA_ACCION[a] ?? a}</option>)}
          </select>
        </label>
        <label>Clasificación
          <select value={filtros.clasificacion} onChange={(e) => cambiar({ clasificacion: e.target.value })}>
            <option value="">Todas</option>
            {clasificaciones.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Horario
          <select value={String(filtros.fuera_horario)} onChange={(e) => cambiar({ fuera_horario: e.target.value })}>
            <option value="">Cualquiera</option>
            <option value="true">Fuera de horario</option>
            <option value="false">En horario</option>
          </select>
        </label>
        {conSimulacion && (
          <label>Origen
            <select value={filtros.origen} onChange={(e) => cambiar({ origen: e.target.value })}>
              <option value="">Todos</option>
              <option value="entrenamiento">Dataset de entrenamiento</option>
              <option value="simulador">Simulación en vivo</option>
            </select>
          </label>
        )}
        <label>Desde
          <input type="date" value={filtros.desde} max={filtros.hasta || undefined}
            onChange={(e) => cambiar({ desde: e.target.value })} />
        </label>
        <label>Hasta
          <input type="date" value={filtros.hasta} min={filtros.desde || undefined}
            onChange={(e) => cambiar({ hasta: e.target.value })} />
        </label>
        <label>Documento
          <input type="search" placeholder="N.º de documento + Enter" value={documento} maxLength={100}
            onChange={(e) => setDocumento(e.target.value)} onBlur={aplicarDocumento}
            onKeyDown={(e) => { if (e.key === "Enter") aplicarDocumento(); }} />
        </label>
        <label>Ordenar
          <select value={filtros.orden} onChange={(e) => cambiar({ orden: e.target.value })}>
            <option value="reciente">Más recientes</option>
            <option value="antiguo">Más antiguos</option>
            <option value="riesgo">Mayor riesgo</option>
          </select>
        </label>
        {activos > 0 && (
          <button type="button" className={styles.limpiar}
            onClick={() => {
              setDocumento("");
              setFiltros({ ...FILTROS_INICIALES, por_pagina: filtros.por_pagina, orden: filtros.orden });
            }}>
            <FaFilterCircleXmark aria-hidden="true" /> Quitar filtros ({activos})
          </button>
        )}
      </div>

      <p className={styles.estado} aria-live="polite">
        {isLoading ? "Cargando eventos…" : isError ? "No se pudieron cargar los eventos." :
          total ? `Mostrando ${numero(desde)}–${numero(hasta)} de ${numero(total)} eventos${activos ? " que cumplen los filtros" : ""}.` :
          "Ningún evento cumple los filtros."}
      </p>

      {total > 0 && (
        <div className={styles.scroll} style={{ opacity: isFetching && isPlaceholderData ? 0.6 : 1 }} aria-busy={isFetching}>
          <table>
            <thead>
              <tr>
                <th aria-label="Detalle" />
                <th>Fecha</th><th>Acción</th><th>Documento</th><th>Clasificación</th><th>Oficina</th>
                <th>Score</th><th>Nivel</th><th data-pdf-ignore="true">Informe</th>
              </tr>
            </thead>
            <tbody>
              {data.eventos.map((e) => {
                const abierto = abiertos.has(e.registro_id);
                return (
                  <Fragment key={e.registro_id}>
                    <tr className={e.score_final >= umbralCritico ? styles.filaCritica : undefined}>
                      <td>
                        <button type="button" className={styles.expandir} onClick={() => alternar(e.registro_id)}
                          aria-expanded={abierto} aria-label={`${abierto ? "Ocultar" : "Ver"} detalle del evento ${e.id_evento}`}>
                          {abierto ? <FaChevronDown /> : <FaChevronRight />}
                        </button>
                      </td>
                      <td className={styles.nowrap}>
                        {fechaHora(e.fecha_evento)}
                        {e.fuera_horario && <small className={styles.etiquetaFuera}>Fuera de horario</small>}
                      </td>
                      <td>
                        <span className={ACCIONES_ALTO_IMPACTO.has(e.accion) ? styles.accionImpacto : undefined}>
                          {ETIQUETA_ACCION[e.accion] ?? e.accion}
                        </span>
                      </td>
                      <td>{e.documento ?? "—"}<small>ID {e.id_documento}</small></td>
                      <td>{e.clasificacion ?? "—"}</td>
                      <td>{e.oficina ?? "—"}{e.origen === "simulador" && <small>Simulación</small>}</td>
                      <td className={styles.numero}><strong>{porcentaje(e.score_final)}</strong></td>
                      <td><BadgeNivel nivel={e.nivel_riesgo} /></td>
                      <td data-pdf-ignore="true">
                        <button type="button" className={styles.informe} disabled={informeCargando != null}
                          aria-busy={informeCargando === e.registro_id} onClick={(event) => onVerInforme(e, event.currentTarget)}
                          title="Informe forense de este evento con la actividad de las 24 h previas">
                          <FaFileShield aria-hidden="true" /> {informeCargando === e.registro_id ? "Abriendo…" : "Informe"}
                        </button>
                      </td>
                    </tr>
                    {abierto && (
                      <tr className={styles.filaDetalle}>
                        <td colSpan={9}><Detalle evento={e} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && (
        <nav className={styles.paginacion} aria-label="Paginación de eventos" data-pdf-ignore="true">
          <label>Por página
            <select value={filtros.por_pagina} onChange={(e) => cambiar({ por_pagina: Number(e.target.value) })}>
              {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <div>
            <button type="button" disabled={filtros.pagina <= 1} onClick={() => cambiar({ pagina: 1 })}>« Primera</button>
            <button type="button" disabled={filtros.pagina <= 1} onClick={() => cambiar({ pagina: filtros.pagina - 1 })}>‹ Anterior</button>
            <span>Página {numero(filtros.pagina)} de {numero(paginas)}</span>
            <button type="button" disabled={filtros.pagina >= paginas} onClick={() => cambiar({ pagina: filtros.pagina + 1 })}>Siguiente ›</button>
            <button type="button" disabled={filtros.pagina >= paginas} onClick={() => cambiar({ pagina: paginas })}>Última »</button>
          </div>
        </nav>
      )}
    </div>
  );
}
