import styles from "./DesgloseAnomalias.module.css";

const TIPOS_EVENTO = {
  clasificado_sin_privilegio: ["Clasificado sin privilegio", "Política · Puntual"],
  rafaga_descargas: ["Ráfaga de descargas", "Secuencial"],
  patron_vista_descarga_eliminar: ["Patrón vista → descarga → eliminar", "Secuencial"],
  oficina_documento_ajeno: ["Oficina o documento ajeno", "Puntual"],
  eliminacion_masiva: ["Eliminación masiva", "Secuencial"],
  fin_de_semana: ["Actividad en fin de semana", "Puntual"],
  hora_inusual: ["Hora inusual para el usuario", "Puntual"],
  tamano_extremo: ["Tamaño de archivo extremo", "Puntual"],
  recorrido_documentos: ["Recorrido de documentos", "Secuencial"],
  cambio_ritmo: ["Cambio de ritmo", "Secuencial"],
};

const formatoEntero = (valor) => Number(valor ?? 0).toLocaleString("es-PE");
const formatoTasa = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2 });
const tasa = (valor) => (valor == null ? "—" : `${formatoTasa.format(valor * 100)} %`);

function CeldaSeveridad({ total, detectados, etiquetaOmitidos }) {
  if (total == null || total === 0) return <td className={styles.vacio}>—</td>;
  const omitidos = detectados != null ? Math.max(0, total - detectados) : 0;
  return (
    <td className={styles.celdaNumero}>
      <strong>{formatoEntero(total)}</strong>
      {detectados != null && (
        <small className={omitidos > 0 ? styles.textoAlerta : styles.textoOk}>
          {omitidos === 0 ? `${formatoEntero(detectados)} det.` : `${formatoEntero(detectados)} det. · ${formatoEntero(omitidos)} ${etiquetaOmitidos}`}
        </small>
      )}
    </td>
  );
}

export default function DesgloseAnomalias({ resultado }) {
  const muestra = resultado?.muestra;
  const matriz = resultado?.matriz;
  if (!muestra || muestra.anomalias <= 0) return null;

  const totalAnomalos = muestra.anomalias;
  const criticosTotal = muestra.criticos ?? 0;
  const criticosDet = muestra.criticos_detectados ?? 0;
  const criticosOmit = matriz?.fn_criticos ?? Math.max(0, criticosTotal - criticosDet);
  const noCriticosTotal = Math.max(0, totalAnomalos - criticosTotal);

  const totalDetectados = matriz?.tp ?? 0;
  const totalOmitidos = matriz?.fn ?? Math.max(0, totalAnomalos - totalDetectados);
  const noCriticosDet = Math.max(0, totalDetectados - criticosDet);
  const noCriticosOmit = Math.max(0, noCriticosTotal - noCriticosDet);

  const pctCriticos = (criticosTotal / totalAnomalos) * 100;
  const pctNoCriticos = (noCriticosTotal / totalAnomalos) * 100;

  const porTipoObj = resultado?.ranking?.modelos?.ensemble?.recall_por_tipo;
  const filas = porTipoObj
    ? Object.entries(porTipoObj).sort(([, a], [, b]) => (b.eventos ?? 0) - (a.eventos ?? 0))
    : [];

  return (
    <div className={styles.contenedor}>
      <div className={styles.cabecera}>
        <div>
          <strong className={styles.titulo}>
            {formatoEntero(totalDetectados)} de {formatoEntero(totalAnomalos)} eventos anómalos detectados (
            {tasa(totalDetectados / totalAnomalos)})
          </strong>
          <p className={styles.resumen}>
            Total en prueba: <strong>{formatoEntero(totalAnomalos)} anómalos</strong> ({formatoEntero(criticosTotal)}{" "}
            críticos + {formatoEntero(noCriticosTotal)} no críticos) · {formatoEntero(totalOmitidos)}{" "}
            {totalOmitidos === 1 ? "omitido" : "omitidos"}
            {resultado.intervalo_recall_critico && criticosTotal > 0 && (
              <>
                {" · IC 95 % críticos: "}
                {tasa(resultado.intervalo_recall_critico.inferior)} –{" "}
                {tasa(resultado.intervalo_recall_critico.superior)}
              </>
            )}
          </p>
        </div>

        <div className={styles.pildoras}>
          <div className={`${styles.pildora} ${styles.pildoraCritica}`}>
            <span className={styles.pildoraTitulo}>
              <i aria-hidden="true" /> Críticos ({formatoTasa.format(pctCriticos)} %)
            </span>
            <strong>
              {formatoEntero(criticosDet)} / {formatoEntero(criticosTotal)} detectados
            </strong>
            <small>{criticosTotal > 0 ? tasa(criticosDet / criticosTotal) : "—"} · {formatoEntero(criticosOmit)} omitidos</small>
          </div>
          <div className={`${styles.pildora} ${styles.pildoraModerada}`}>
            <span className={styles.pildoraTitulo}>
              <i aria-hidden="true" /> No críticos ({formatoTasa.format(pctNoCriticos)} %)
            </span>
            <strong>
              {formatoEntero(noCriticosDet)} / {formatoEntero(noCriticosTotal)} detectados
            </strong>
            <small>
              {noCriticosTotal > 0 ? tasa(noCriticosDet / noCriticosTotal) : "—"} · {formatoEntero(noCriticosOmit)} omitidos
            </small>
          </div>
        </div>
      </div>

      <div
        className={styles.barraComposicion}
        role="img"
        aria-label={`Distribución de ${totalAnomalos} anomalías: ${criticosTotal} críticos y ${noCriticosTotal} no críticos`}
      >
        {pctCriticos > 0 && <span className={styles.tramoCritico} style={{ width: `${pctCriticos}%` }} />}
        {pctNoCriticos > 0 && <span className={styles.tramoModerado} style={{ width: `${pctNoCriticos}%` }} />}
      </div>

      {filas.length > 0 && (
        <div className={styles.tablaScroll}>
          <table className={styles.tabla}>
            <thead>
              <tr>
                <th scope="col">Tipo de evento anómalo</th>
                <th scope="col">Eventos</th>
                <th scope="col">Críticos</th>
                <th scope="col">No críticos</th>
                <th scope="col">Detección</th>
              </tr>
            </thead>
            <tbody>
              {filas.map(([tipo, dato]) => {
                const [nombre, categoria] = TIPOS_EVENTO[tipo] ?? [tipo.replaceAll("_", " "), "Anomalía"];
                const tasaTipo = dato.recall_umbral ?? (dato.eventos > 0 && dato.detectados != null ? dato.detectados / dato.eventos : null);
                const detTipo = dato.detectados ?? (tasaTipo != null ? Math.round(tasaTipo * dato.eventos) : null);
                const esCompleto = tasaTipo != null && tasaTipo >= 0.9999;

                return (
                  <tr key={tipo}>
                    <th scope="row">
                      <span className={styles.tipoNombre}>{nombre}</span>
                      <span className={styles.tipoCategoria}>{categoria}</span>
                    </th>
                    <td className={styles.celdaTotal}>
                      <strong>{formatoEntero(dato.eventos)}</strong>
                    </td>
                    <CeldaSeveridad
                      total={dato.criticos}
                      detectados={dato.criticos_detectados}
                      etiquetaOmitidos="omit."
                    />
                    <CeldaSeveridad
                      total={dato.no_criticos}
                      detectados={dato.no_criticos_detectados}
                      etiquetaOmitidos="omit."
                    />
                    <td className={styles.celdaDeteccion}>
                      <div className={styles.deteccionWrap}>
                        <div className={styles.barraMini} aria-hidden="true">
                          <span
                            className={esCompleto ? styles.progresoOk : styles.progresoParcial}
                            style={{ width: `${Math.min(100, Math.max(0, (tasaTipo ?? 0) * 100))}%` }}
                          />
                        </div>
                        <span className={styles.deteccionTexto}>
                          <strong>{tasa(tasaTipo)}</strong>
                          {detTipo != null && <small>({formatoEntero(detTipo)}/{formatoEntero(dato.eventos)})</small>}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total eventos anómalos</th>
                <td className={styles.celdaTotal}>
                  <strong>{formatoEntero(totalAnomalos)}</strong>
                </td>
                <CeldaSeveridad total={criticosTotal} detectados={criticosDet} etiquetaOmitidos="omit." />
                <CeldaSeveridad total={noCriticosTotal} detectados={noCriticosDet} etiquetaOmitidos="omit." />
                <td className={styles.celdaDeteccion}>
                  <strong>{tasa(totalDetectados / totalAnomalos)}</strong>{" "}
                  <small>({formatoEntero(totalDetectados)}/{formatoEntero(totalAnomalos)})</small>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
