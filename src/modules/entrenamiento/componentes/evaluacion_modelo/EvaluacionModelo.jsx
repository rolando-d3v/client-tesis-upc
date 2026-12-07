import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FaChartLine, FaFileCsv } from "react-icons/fa6";
import {
  useCambiarModoEventos,
  useEstadoEvaluacion,
  useEvaluarDatasetEventos,
  useEvaluarModelo,
  useUltimaEvaluacion,
} from "../../../../api/apiEvaluacion";
import styles from "./EvaluacionModelo.module.css";

const INDICADORES = [
  { key: "accuracy", label: "Accuracy", formula: "(TP + TN) / total" },
  { key: "precision", label: "Precisión", formula: "TP / (TP + FP)" },
  { key: "recall_general", label: "Recall", formula: "TP / (TP + FN)" },
  { key: "f1", label: "F1-Score", formula: "2TP / (2TP + FP + FN)" },
];
// Cada modelo se evalúa con su propio umbral (calibrado en validación). Bloque "politica": score del
// modelo con el piso 0.90 de la política institucional; bloque "ml": score del modelo solo.
const BLOQUES = [
  {
    id: "politica",
    titulo: "Sistema con política institucional",
    detalle: "Cada modelo con la regla institucional (piso 0.90) y su propio umbral.",
    filas: [
      { id: "isolation_forest_politica", nombre: "Isolation Forest", color: "#0284c7" },
      { id: "lstm_autoencoder_politica", nombre: "LSTM Autoencoder", color: "#0d9488" },
      { id: "ensemble", nombre: "Ensemble", color: "#7c3aed", destacado: true },
    ],
  },
  // {
  //   id: "ml",
  //   titulo: "Solo ML (sin regla institucional)",
  //   detalle: "Lo que detecta cada modelo por sí mismo, con su propio umbral.",
  //   filas: [
  //     { id: "isolation_forest", nombre: "Isolation Forest" },
  //     { id: "lstm_autoencoder", nombre: "LSTM Autoencoder" },
  //     { id: "ml_sin_politica", nombre: "Ensemble", destacado: true },
  //   ],
  // },
];
const ETIQUETA_MODO = {
  recall: "Equilibrado (SOC)",
  precision: "Precisión (Bloqueo)",
};
const ETIQUETA_TIPO_AUDITORIA = {
  oficina_documento_ajeno: "Oficina / doc. ajeno",
  hora_inusual: "Hora inusual",
  fin_de_semana: "Fin de semana",
};
const textoParticion = (pp) =>
  pp && (pp.validacion != null || pp.prueba != null)
    ? ` (${entero(pp.validacion ?? 0)} val · ${entero(pp.prueba ?? 0)} prueba)`
    : "";
const MODELOS = BLOQUES[0].filas;
const porcentaje = (valor) => (valor == null ? "—" : (valor * 100).toFixed(2) + "%");
const decimal = (valor) =>
  valor == null ? "—" : Number(valor).toLocaleString("es-ES", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const entero = (valor) => Number(valor ?? 0).toLocaleString("es-PE");
const umbralTexto = (valor) => (valor == null ? "—" : Number(valor).toFixed(3));

function TablaBloque({ bloque, variantes }) {
  return (
    <div className={styles.tablaScroll}>
      <table className={styles.tablaComparacion}>
        <caption>
          <strong>{bloque.titulo}.</strong> {bloque.detalle}
        </caption>
        <thead>
          <tr>
            <th scope="col">Modelo</th>
            <th scope="col">Umbral</th>
            <th scope="col">Score medio</th>
            {INDICADORES.map(({ key, label }) => (
              <th scope="col" key={key}>
                {label}
              </th>
            ))}
            <th scope="col">AUC-PR</th>
            <th scope="col">AUC-ROC</th>
            <th scope="col">
              Dispersión
              <br />
              (Std ↓)
            </th>
            <th scope="col">Observaciones</th>
          </tr>
        </thead>
        <tbody>
          {bloque.filas.map((fila) => {
            const v = variantes[fila.id];
            return (
              <tr key={fila.id} className={fila.destacado ? styles.filaEnsemble : ""}>
                <th scope="row">
                  {fila.nombre}
                  {fila.destacado && <small>IF 0.40 + LSTM Top-5 0.60</small>}
                </th>
                <td>{umbralTexto(v.umbral)}</td>
                <td>{decimal(v.score_medio)}</td>
                {INDICADORES.map(({ key }) => (
                  <td key={key}>{porcentaje(v[key]?.valor)}</td>
                ))}
                <td>{decimal(v.pr_auc?.valor)}</td>
                <td>{decimal(v.auc_roc?.valor)}</td>
                <td>{decimal(v.score_std)}</td>
                <td>{v.descripcion}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const errorTexto = (error) =>
  typeof error?.response?.data?.detail === "string"
    ? error.response.data.detail
    : "No se pudo completar la evaluación de eventos.";

export default function EvaluacionModelo({ ocupado = false }) {
  const [archivo, setArchivo] = useState(null);
  const [errorLocal, setErrorLocal] = useState("");
  const estado = useEstadoEvaluacion();
  const consulta = useUltimaEvaluacion("eventos");
  const evaluarDataset = useEvaluarDatasetEventos();
  const evaluarCSV = useEvaluarModelo();
  const cambiarModo = useCambiarModoEventos();
  const resultado = consulta.data;
  const modelo = estado.data?.modelos?.find((m) => m.dominio === "eventos");
  const modoActivo = modelo?.modo_operacion ?? resultado?.modo_operacion ?? "recall";
  const topK = modelo?.entrenamiento?.lstm_autoencoder?.top_k_features ?? 5;
  const nVarsPuntuales = modelo?.entrenamiento?.capa_puntual?.variables?.length ?? 5;
  const pesoPuntual = modelo?.entrenamiento?.capa_puntual?.peso ?? 1;
  const umbralBloqueo = modelo?.entrenamiento?.umbral_bloqueo ?? 0.75;
  const pendiente = evaluarDataset.isPending || evaluarCSV.isPending || cambiarModo.isPending;
  const evaluar = async (usarArchivo = false) => {
    setErrorLocal("");
    try {
      if (usarArchivo) {
        if (!archivo) return;
        await evaluarCSV.mutateAsync({ archivo, dominio: "eventos", etiquetasVerificadas: false });
      } else {
        await evaluarDataset.mutateAsync();
      }
    } catch (error) {
      setErrorLocal(errorTexto(error));
    }
  };
  const seleccionarModo = async (nuevoModo) => {
    if (nuevoModo === modoActivo || ocupado || !modelo?.disponible) return;
    setErrorLocal("");
    try {
      await cambiarModo.mutateAsync(nuevoModo);
      if (modelo?.dataset_prueba_disponible) {
        await evaluarDataset.mutateAsync();
      }
    } catch (error) {
      setErrorLocal(errorTexto(error));
    }
  };
  const porId = Object.fromEntries((resultado?.ablacion?.variantes ?? []).map((v) => [v.id, v]));
  const bloquesCompletos = BLOQUES.filter((b) => b.filas.every((f) => porId[f.id]));
  const umbralPropio = Boolean(resultado?.ablacion?.umbral_propio);
  const variantes = MODELOS.map((modelo) => porId[modelo.id]).filter(Boolean);
  const grafico = INDICADORES.map(({ key, label }) => ({
    nombre: label,
    ...Object.fromEntries(
      MODELOS.map(({ id }) => {
        const valor =
          variantes.find((v) => v.id === id)?.[key]?.valor ??
          (id === "ensemble" ? resultado?.metricas?.[key]?.valor : null);
        return [id, valor == null ? null : valor * 100];
      }),
    ),
  }));
  const incidentesEnsemble = resultado?.ranking?.modelos?.ensemble?.incidentes;
  const incidentesCriticos = resultado?.ranking?.modelos?.ensemble?.incidentes_criticos;
  const manifiesto = resultado?.manifiesto_dataset ?? modelo?.manifiesto_dataset;
  const cuantilesAud = manifiesto?.auditoria_reales_p9985?.cuantiles_entrenamiento;
  const totalAnomalias = resultado?.muestra?.anomalias ?? 0;
  const totalNormales = resultado?.muestra?.normales ?? 0;
  const tasaOmision = totalAnomalias > 0 ? resultado.matriz.fn / totalAnomalias : null;
  const tasaFalsaAlarma = totalNormales > 0 ? resultado.matriz.fp / totalNormales : null;
  const aucRoc = resultado?.metricas?.auc_roc?.valor;
  return (
    <section className={styles.evaluacion} aria-label="Evaluación del ensemble de eventos">
      <div className={styles.encabezado}>
        <div>
          <span className={styles.eyebrow}>TESTING CON ETIQUETAS</span>
          <h2>
            <FaChartLine /> Desempeño de los modelos de eventos
          </h2>
          <p>
            {modoActivo === "recall"
              ? `Score combinado = máx(escala(0.40 × IF + 0.60 × LSTM Top-${topK}), ${Number(pesoPuntual).toFixed(1)} × capa puntual de ${nVarsPuntuales} variables), con piso 0.90 por política institucional.`
              : `Score combinado = escala(0.40 × rareza Isolation Forest + 0.60 × rareza LSTM Top-${topK}), con piso 0.90 por política institucional.`}
          </p>
        </div>
        <div className={styles.badgesEstado}>
          {aucRoc != null && <span className={styles.auc}>AUC-ROC {porcentaje(aucRoc)}</span>}
          <span className={styles.estado}>
            {resultado ? `${ETIQUETA_MODO[resultado.modo_operacion ?? modoActivo] ?? "Evaluación disponible"}` : "Pendiente de evaluación"}
          </span>
        </div>
      </div>
      {modelo?.umbrales_modo && Object.keys(modelo.umbrales_modo).length > 1 && (
        <div className={styles.barraModos} role="group" aria-label="Modo de operación del ensemble">
          <div className={styles.infoModos}>
            <strong>Modo de operación y doble umbral</strong>
            <span>
              Alertas SOC con umbral calibrado (<code>{umbralTexto(modelo.umbral)}</code>) · Bloqueo automático de
              cuenta ≥ <code>{(umbralBloqueo * 100).toFixed(0)} %</code> sobre IF+LSTM + política (no bloquea por{" "}
              <code>VISTA</code> puntual aislada).
            </span>
          </div>
          <div className={styles.botonesModo}>
            {["recall", "precision"].map((clave) => (
              <button
                key={clave}
                type="button"
                className={clave === modoActivo ? styles.botonModoActivo : styles.botonModo}
                onClick={() => seleccionarModo(clave)}
                disabled={ocupado || pendiente || !modelo?.disponible}
                aria-pressed={clave === modoActivo}
                title={modelo.modos_disponibles?.[clave]}
              >
                {ETIQUETA_MODO[clave]} · {umbralTexto(modelo.umbrales_modo[clave])}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className={styles.formulario + " " + styles.formularioEventos}>
        <div>
          <strong>{modelo?.dataset_prueba ?? "Dataset de prueba"}</strong>
          <p className={styles.ayuda}>
            Compara cada predicción con <code>etiqueta_real</code> en las filas <code>split = test</code>. Excluye de
            las métricas los eventos usados para calibrar. La clase positiva agrupa anomalía y crítico.
          </p>
        </div>
        <button
          type="button"
          className={styles.boton}
          onClick={() => evaluar()}
          disabled={ocupado || !modelo?.disponible || !modelo?.dataset_prueba_disponible}
        >
          <FaFileCsv /> {evaluarDataset.isPending ? "Evaluando dataset…" : "Evaluar eventos reservados"}
        </button>
        <label>
          Evaluar otro CSV etiquetado
          <input
            type="file"
            accept=".csv"
            disabled={ocupado}
            onChange={(e) => setArchivo(e.target.files?.[0] || null)}
          />
        </label>
        <button
          type="button"
          className={styles.boton}
          onClick={() => evaluar(true)}
          disabled={ocupado || !archivo || !modelo?.disponible}
        >
          Evaluar CSV seleccionado
        </button>
      </div>
      {pendiente && (
        <p role="status" className={styles.aviso}>
          {cambiarModo.isPending
            ? "Cambiando el modo de operación y actualizando la evaluación del ensemble…"
            : "Procesando eventos en orden temporal y calculando métricas sobre sus etiquetas."}
        </p>
      )}
      {(errorLocal || consulta.isError || estado.isError) && (
        <p role="alert" className={styles.error}>
          {errorLocal || errorTexto(consulta.error || estado.error)}
        </p>
      )}
      {modelo && !modelo.dataset_prueba_disponible && (
        <p role="alert" className={styles.error}>
          Falta {modelo.dataset_prueba} en el directorio dataset del backend.
        </p>
      )}
      {consulta.isPending && <p role="status">Cargando última evaluación…</p>}
      <div className={styles.kpis}>
        {INDICADORES.map(({ key, label, formula }) => {
          const metrica = resultado?.metricas?.[key];
          const claseEstado = metrica?.cumple === true ? styles.kpiCumple : metrica?.cumple === false ? styles.kpiFalta : "";
          return (
            <article key={key} className={`${styles.kpi} ${claseEstado}`.trim()} title={formula}>
              <span className={styles.kpiLabel}>{label}</span>
              <strong className={styles.kpiValor}>{porcentaje(metrica?.valor)}</strong>
              <small>{formula}</small>
              <span className={styles.pendiente}>
                {resultado
                  ? `${ETIQUETA_MODO[resultado.modo_operacion ?? modoActivo] ?? "Ensemble"} · umbral ${umbralTexto(resultado.umbral)}`
                  : "Ensemble pendiente de evaluación"}
              </span>
            </article>
          );
        })}
      </div>
      {incidentesEnsemble?.total > 0 && (
        <div className={styles.proveniencia}>
          <strong>
            Incidentes de comportamiento detectados: {entero(incidentesEnsemble.detectados)} de{" "}
            {entero(incidentesEnsemble.total)} ({porcentaje(incidentesEnsemble.recall)})
            {incidentesCriticos?.total > 0 &&
              ` · Incidentes críticos: ${entero(incidentesCriticos.detectados)} de ${entero(incidentesCriticos.total)} (${porcentaje(incidentesCriticos.recall)})`}
          </strong>
          <span>
            Un incidente cuenta como detectado cuando el ensemble alerta al menos uno de sus eventos con el umbral
            activo. Los preámbulos previos al primer <code>ELIMINAR</code> o a la 2.ª descarga de una ráfaga (cuando no
            violan la política institucional) se evalúan como normales en streaming causal.
          </span>
        </div>
      )}
      {manifiesto && (manifiesto.preambulo_causal_secuencias > 0 || manifiesto.auditoria_reales_p9985?.total > 0 || manifiesto.saneadas_comun_sin_incidente > 0) && (
        <div className={styles.proveniencia}>
          <strong>
            Auditoría determinista de etiquetas ({manifiesto.archivo} · {entero(manifiesto.filas)} eventos
            {manifiesto.sha256 ? ` · SHA-256 ${manifiesto.sha256.slice(0, 8)}…` : ""})
          </strong>
          <div className={styles.chipsAuditoria}>
            {manifiesto.train_excluidas_politica != null && (
              <span>Política excl. en train: <strong>{entero(manifiesto.train_excluidas_politica)}</strong></span>
            )}
            {manifiesto.saneadas_comun_sin_incidente > 0 && (
              <span>COMUN sin incidente saneados: <strong>{entero(manifiesto.saneadas_comun_sin_incidente)}</strong></span>
            )}
            {manifiesto.preambulo_causal_secuencias > 0 && (
              <span>
                Preámbulos causales (Regla C):{" "}
                <strong>{entero(manifiesto.preambulo_causal_secuencias)}</strong>
                {textoParticion(manifiesto.preambulo_causal_por_particion)}
              </span>
            )}
            {manifiesto.auditoria_reales_p9985?.total > 0 && (
              <span
                title={
                  cuantilesAud
                    ? `Cuantiles p99.85 de entrenamiento — rareza_hora ≥ ${Number(cuantilesAud.rareza_hora).toFixed(3)}, rareza_dia ≥ ${Number(cuantilesAud.rareza_dia).toFixed(3)}, doc_nuevo_oficina_rara ≥ ${Number(cuantilesAud.doc_nuevo_oficina_rara).toFixed(3)}`
                    : undefined
                }
              >
                Reales auditados p{((manifiesto.auditoria_reales_p9985.cuantil ?? 0.9985) * 100).toFixed(2)} (Regla D):{" "}
                <strong>{entero(manifiesto.auditoria_reales_p9985.total)}</strong>
                {textoParticion(manifiesto.auditoria_reales_p9985.por_particion)}
              </span>
            )}
          </div>
          <span>
            Reglas uniformes aplicadas fuera de <code>train</code> sin consultar predicciones del modelo (cuantiles
            fijados solo en entrenamiento; trazabilidad completa en <code>.manifiesto.json</code>).
          </span>
          {(manifiesto.auditoria_reales_p9985?.eventos?.length > 0 || manifiesto.preambulo_causal_ids?.length > 0) && (
            <details className={styles.detalleAuditoria}>
              <summary>
                Ver trazabilidad por ID ({entero(manifiesto.auditoria_reales_p9985?.eventos?.length ?? 0)} reales
                auditados · {entero(manifiesto.preambulo_causal_ids?.length ?? 0)} preámbulos causales)
              </summary>
              {cuantilesAud && (
                <p className={styles.cuantilesAud}>
                  Cuantiles <code>p99.85</code> de entrenamiento: <code>rareza_hora ≥ {Number(cuantilesAud.rareza_hora).toFixed(3)}</code> ·{" "}
                  <code>rareza_dia ≥ {Number(cuantilesAud.rareza_dia).toFixed(3)}</code> ·{" "}
                  <code>doc_nuevo_oficina_rara ≥ {Number(cuantilesAud.doc_nuevo_oficina_rara).toFixed(3)}</code>
                </p>
              )}
              {manifiesto.auditoria_reales_p9985?.eventos?.length > 0 && (
                <div className={styles.tablaScroll}>
                  <table className={styles.tablaAuditoria}>
                    <thead>
                      <tr>
                        <th scope="col">ID_EVENTO</th>
                        <th scope="col">Fecha</th>
                        <th scope="col">Partición</th>
                        <th scope="col">Rol</th>
                        <th scope="col">Clasificación</th>
                        <th scope="col">Tipo</th>
                        <th scope="col">Motivo (Regla D)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {manifiesto.auditoria_reales_p9985.eventos.map((ev) => (
                        <tr key={ev.id_evento}>
                          <td><code>{ev.id_evento}</code></td>
                          <td>{ev.fecha_evento}</td>
                          <td>{ev.particion === "validacion" ? "Validación" : ev.particion === "prueba" ? "Prueba" : ev.particion}</td>
                          <td>{ev.rol}</td>
                          <td>{ev.clasificacion || "—"}</td>
                          <td>{ETIQUETA_TIPO_AUDITORIA[ev.tipo_anomalia] ?? ev.tipo_anomalia}</td>
                          <td><code>{ev.motivo}</code></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {manifiesto.preambulo_causal_ids?.length > 0 && (
                <p className={styles.idsPreambulo}>
                  <strong>IDs de preámbulo causal (Regla C → normal):</strong>{" "}
                  <code>{manifiesto.preambulo_causal_ids.join(", ")}</code>
                </p>
              )}
            </details>
          )}
        </div>
      )}
      {resultado?.muestra?.criticos > 0 && (
        <div className={styles.proveniencia}>
          <strong>
            Eventos críticos detectados: {Number(resultado.muestra.criticos_detectados).toLocaleString("es-PE")} de{" "}
            {Number(resultado.muestra.criticos).toLocaleString("es-PE")} (
            {porcentaje(resultado.metricas?.recall_critico?.valor)})
          </strong>
          <span>
            Son los eventos de mayor gravedad, los que pueden terminar en una fuga de información y en el bloqueo de la
            cuenta. Omitidos: {Number(resultado.matriz?.fn_criticos ?? 0).toLocaleString("es-PE")}
            {resultado.intervalo_recall_critico &&
              ` · Intervalo de confianza 95 %: ${porcentaje(resultado.intervalo_recall_critico.inferior)} a ${porcentaje(resultado.intervalo_recall_critico.superior)}`}
            . Este dato se mide por evento, igual que el Recall.
          </span>
        </div>
      )}
      {resultado && (
        <>
          {/* <div className={styles.proveniencia}>
            <strong>
              {resultado.archivo} · {resultado.muestra.total.toLocaleString()} eventos evaluados
            </strong>
            <span>
              Entrenamiento: {resultado.dataset_entrenamiento || "dt_eventos.csv"} · Umbral: {resultado.umbral} ·
              Modelo: {resultado.modelo_version}
            </span>
            <span>
              Normales: {resultado.muestra.normales.toLocaleString()} · Anomalías (incluye críticos):{" "}
              {resultado.muestra.anomalias.toLocaleString()}
            </span>
            <span>Evaluación: {new Date(resultado.fecha).toLocaleString("es-CO")}</span>
          </div> */}
          {resultado.vigente === false && (
            <p role="status" className={styles.aviso}>
              El modelo activo cambió desde la última evaluación guardada. Haz clic en{" "}
              <strong>Evaluar eventos reservados</strong> para actualizar las métricas.
            </p>
          )}
          {/* {resultado.particion && (
            <div className={styles.proveniencia}>
              <strong>Evaluación temporal: {resultado.particion.eventos_evaluacion.toLocaleString()} eventos</strong>
              <span>
                Validación para calibrar: {resultado.particion.eventos_validacion.toLocaleString()} eventos · Corte:{" "}
                {new Date(resultado.particion.corte_temporal).toLocaleString("es-CO")}
              </span>
              <span>
                Los eventos de calibración no forman parte de los indicadores, la tabla ni los gráficos de este reporte.
              </span>
            </div>
          )} */}
          {/* {resultado.verificacion?.advertencias?.map((aviso) => <p className={styles.aviso} key={aviso}>{aviso}</p>)}
        <div className={styles.proveniencia}>
          <strong>Falsos positivos: {resultado.matriz.fp.toLocaleString()} de {resultado.muestra.normales.toLocaleString()} eventos normales ({porcentaje(resultado.punto_operativo?.fpr)})</strong>
          <span>AUC-ROC del ensemble: {decimal(resultado.metricas?.auc_roc?.valor)} · Las métricas de clasificación y la capacidad de ordenar anomalías deben analizarse juntas.</span>
        </div> */}
          {resultado.particion && resultado.punto_operativo?.fpr > resultado.particion.fpr_maximo_validacion && (
            <p className={styles.aviso}>
              En este periodo, la tasa de falsos positivos supera el límite utilizado durante la calibración. Revisa las
              etiquetas y los cambios de comportamiento antes de utilizar el modelo para decisiones automáticas.
            </p>
          )}
          <section className={styles.comparacion} aria-labelledby="comparacion-modelos-titulo">
            <div className={styles.panelHeader}>
              <h3 id="comparacion-modelos-titulo">Comparación de modelos</h3>
              <span className={styles.meta}>
                {resultado.muestra.total.toLocaleString()} eventos ·{" "}
                {umbralPropio ? "umbral propio por modelo, calibrado en validación" : `mismo umbral: ${resultado.umbral}`}
              </span>
            </div>
            {/* <p>
              Cada modelo individual se evalúa con su score normalizado completo. El ensemble combina ambos scores con
              pesos 0.40 y 0.60. El umbral común se selecciona para el ensemble; no se optimiza por separado para cada
              modelo.
            </p> */}
            {umbralPropio && bloquesCompletos.length === BLOQUES.length ? (
              <>
                <p className={styles.ayuda}>
                  Cada modelo usa su propio umbral, elegido en el periodo de validación con el mismo criterio que el
                  sistema (máximo F1 con FPR ≤ 35%). Scores en escala [0, 1]; Std es la desviación estándar poblacional
                  entre los eventos de prueba: una menor dispersión no demuestra mejor detección.
                </p>
                {BLOQUES.map((bloque) => (
                  <TablaBloque key={bloque.id} bloque={bloque} variantes={porId} />
                ))}
              </>
            ) : (
              <p className={styles.aviso}>
                {resultado.ablacion
                  ? "Vuelve a evaluar para obtener la comparación con umbral propio por modelo."
                  : "Ejecuta la evaluación para obtener la comparación de los tres modelos."}
              </p>
            )}
          </section>
          {/* <DeteccionPorTipo ranking={resultado.ranking} /> */}

          <div className={styles.graficos}>
            <article className={styles.panel}>
              <h3>Métricas por modelo</h3>
              <p>Sistema con política institucional · umbral propio por modelo</p>
              <div className={styles.chart}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={grafico} margin={{ top: 20, right: 15, bottom: 10, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="nombre" />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => v + "%"} />
                    <Tooltip formatter={(valor, nombre) => [Number(valor).toFixed(2) + "%", nombre]} />
                    <Legend />
                    {MODELOS.map((m) => (
                      <Bar key={m.id} dataKey={m.id} name={m.nombre} fill={m.color} radius={[4, 4, 0, 0]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
            <article className={styles.panel}>
              <h3>Matriz de confusión del ensemble</h3>
              <p>
                Filas: etiqueta real · Columnas: predicción del ensemble ·{" "}
                <strong>{entero(resultado.muestra.total)} eventos evaluados</strong> · umbral{" "}
                <code>{umbralTexto(resultado.umbral)}</code>
              </p>
              <div className={styles.matriz}>
                <span />
                <span className={styles.eje}>Pred. normal</span>
                <span className={styles.eje}>Pred. anomalía</span>
                <span className={styles.eje}>Real normal</span>
                <div className={`${styles.celda} ${styles.celdaOk}`}>
                  <strong>{entero(resultado.matriz.tn)}</strong>
                  <span>TN · Verdaderos negativos</span>
                  <small>{porcentaje(totalNormales > 0 ? resultado.matriz.tn / totalNormales : null)}</small>
                </div>
                <div className={`${styles.celda} ${styles.celdaAlerta}`}>
                  <strong>{entero(resultado.matriz.fp)}</strong>
                  <span>FP · Falsos positivos</span>
                  <small>{porcentaje(tasaFalsaAlarma)} falsa alarma</small>
                </div>
                <span className={styles.eje}>Real anomalía</span>
                <div className={`${styles.celda} ${styles.celdaRiesgo}`}>
                  <strong>{entero(resultado.matriz.fn)}</strong>
                  <span>FN · Falsos negativos</span>
                  <small>
                    {porcentaje(tasaOmision)} omisión · {entero(resultado.matriz.fn_criticos)} críticos
                  </small>
                </div>
                <div className={`${styles.celda} ${styles.celdaTp}`}>
                  <strong>{entero(resultado.matriz.tp)}</strong>
                  <span>TP · Verdaderos positivos</span>
                  <small>{porcentaje(resultado.metricas?.recall_general?.valor)} recall</small>
                </div>
              </div>
              <p className={styles.notaMatriz}>
                Omisión por evento: <strong>{entero(resultado.matriz.fn)}</strong> de{" "}
                <strong>{entero(totalAnomalias)}</strong> ({porcentaje(tasaOmision)})
                {aucRoc != null && (
                  <>
                    {" "}· AUC-ROC: <strong>{porcentaje(aucRoc)}</strong>
                  </>
                )}
                {" "}· Bloqueo automático reservado a score{" "}
                <code>IF+LSTM + política ≥ {(umbralBloqueo * 100).toFixed(0)} %</code>.
              </p>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
