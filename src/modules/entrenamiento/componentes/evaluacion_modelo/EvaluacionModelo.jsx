import { useRef, useState } from "react";
import { FaChartLine, FaFileCsv, FaUpload, FaXmark } from "react-icons/fa6";
import {
  useEstadoEvaluacion,
  useEvaluarDatasetEventos,
  useEvaluarModelo,
  useUltimaEvaluacion,
} from "../../../../api/apiEvaluacion";
import CurvasROC from "./CurvasROC";
import DesgloseAnomalias from "./DesgloseAnomalias";
import styles from "./EvaluacionModelo.module.css";

const INDICADORES = [
  { key: "accuracy", label: "Accuracy", formula: "(TP + TN) / total" },
  { key: "precision", label: "Precisión", formula: "TP / (TP + FP)" },
  { key: "recall_general", label: "Recall", formula: "TP / (TP + FN)" },
  { key: "f1", label: "F1-Score", formula: "2TP / (2TP + FP + FN)" },
];
// Cada modelo se evalúa con su propio umbral (calibrado en validación). Bloque "politica": score del
// modelo con los pisos de la política institucional (0.90 SECRETO, 0.70 RESERVADO); bloque "ml": score del modelo solo.
const BLOQUES = [
  {
    id: "politica",
    titulo: "Sistema con política institucional",
    detalle: "Cada modelo evaluado junto con la regla institucional de seguridad y calibrado en validación.",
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
const MODELOS = BLOQUES[0].filas;
const porcentaje = (valor) => (valor == null ? "—" : (valor * 100).toFixed(2) + "%");
const decimal = (valor) =>
  valor == null ? "—" : Number(valor).toLocaleString("es-ES", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const entero = (valor) => Number(valor ?? 0).toLocaleString("es-PE");
const umbralTexto = (valor) => (valor == null ? "—" : Number(valor).toFixed(3));
const formatoFechaPrueba = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function periodoPrueba(verificacion) {
  const inicio = new Date(`${verificacion?.periodo_inicio?.slice(0, 10)}T00:00:00Z`);
  const fin = new Date(`${verificacion?.periodo_fin?.slice(0, 10)}T00:00:00Z`);
  return inicio <= fin ? formatoFechaPrueba.formatRange(inicio, fin) : null;
}

function observacionModelo(id, modoOperacion, fallback) {
  if (id === "isolation_forest_politica") {
    return "Analiza cada evento por separado frente al historial del usuario (horario, oficina o volumen) y la regla institucional. Detecta anomalías puntuales, aunque no evalúa secuencias entre eventos.";
  }
  if (id === "lstm_autoencoder_politica") {
    return "Analiza la secuencia temporal de los últimos eventos de cada usuario y la regla institucional. Detecta ráfagas o patrones anómalos en el tiempo que un evento aislado no revela.";
  }
  if (id === "ensemble") {
    return modoOperacion === "precision"
      ? "Combina ambos modelos (40 % análisis individual + 60 % secuencia temporal) con la regla institucional, priorizando evitar falsas alarmas en decisiones automáticas."
      : "Combina ambos modelos (40 % análisis individual + 60 % secuencia temporal), la regla institucional y alertas contextuales por sesión para equilibrar la detección de amenazas y reducir falsas alarmas.";
  }
  return fallback;
}

function TablaBloque({ bloque, variantes, modoOperacion }) {
  return (
    <div className={styles.tablaScroll}>
      <table className={styles.tablaComparacion}>
        <caption>
          <strong>{bloque.titulo}.</strong> {bloque.detalle}
        </caption>
        <thead>
          <tr>
            <th scope="col">Modelo</th>
            {INDICADORES.map(({ key, label }) => (
              <th scope="col" key={key}>
                {label}
              </th>
            ))}
            <th scope="col">AUC-ROC</th>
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
                {INDICADORES.map(({ key }) => (
                  <td key={key}>{porcentaje(v[key]?.valor)}</td>
                ))}
                <td>{decimal(v.auc_roc?.valor)}</td>
                <td>{observacionModelo(fila.id, modoOperacion, v.descripcion)}</td>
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
  const inputArchivoRef = useRef(null);
  const estado = useEstadoEvaluacion();
  const consulta = useUltimaEvaluacion("eventos");
  const evaluarDataset = useEvaluarDatasetEventos();
  const evaluarCSV = useEvaluarModelo();
  const resultado = consulta.data;
  const modelo = estado.data?.modelos?.find((m) => m.dominio === "eventos");
  const modoActivo = modelo?.modo_operacion ?? resultado?.modo_operacion ?? "recall";
  const umbralBloqueo = modelo?.entrenamiento?.umbral_bloqueo ?? 0.75;
  const pendiente = evaluarDataset.isPending || evaluarCSV.isPending;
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
  const limpiarArchivo = () => {
    setArchivo(null);
    if (inputArchivoRef.current) inputArchivoRef.current.value = "";
  };
  const porId = Object.fromEntries((resultado?.ablacion?.variantes ?? []).map((v) => [v.id, v]));
  const bloquesCompletos = BLOQUES.filter((b) => b.filas.every((f) => porId[f.id]));
  const umbralPropio = Boolean(resultado?.ablacion?.umbral_propio);
  const periodo = periodoPrueba(resultado?.verificacion);
  const esPrueba = resultado?.particion?.eventos_evaluacion != null || resultado?.verificacion?.independiente;
  const totalAnomalias = resultado?.muestra?.anomalias ?? 0;
  const totalNormales = resultado?.muestra?.normales ?? 0;
  const tasaOmision = totalAnomalias > 0 ? resultado.matriz.fn / totalAnomalias : null;
  const tasaFalsaAlarma = totalNormales > 0 ? resultado.matriz.fp / totalNormales : null;
  const aucRoc = resultado?.metricas?.auc_roc?.valor;
  const eventosReservados = modelo?.calibracion?.eventos_reservados ?? resultado?.particion?.eventos_evaluacion;
  return (
    <section className={styles.evaluacion} aria-labelledby="resultados-evaluacion-titulo">
      <div className={styles.encabezado}>
        <div>
          <h2 id="resultados-evaluacion-titulo">
            <FaChartLine aria-hidden="true" /> Resultados de la evaluación
          </h2>
          {resultado?.muestra?.total != null && (
            <p className={styles.muestraPrueba}>
              {entero(resultado.muestra.total)} {esPrueba ? "eventos de prueba" : "eventos evaluados"}
              {periodo && ` · ${periodo}`}
            </p>
          )}
        </div>
        {!resultado && !consulta.isPending && !consulta.isError && (
          <span className={styles.estado}>Pendiente de evaluación</span>
        )}
      </div>
      <div className={styles.tarjetaEvaluacion}>
        <div className={styles.filaPrincipal}>
          <div className={styles.infoDataset}>
            <div className={styles.nombreDataset}>
              <strong>{modelo?.dataset_prueba ?? "Dataset de prueba"}</strong>
              {eventosReservados != null && (
                <span className={styles.badgeEventos}>{entero(eventosReservados)} eventos</span>
              )}
            </div>
            <p className={styles.ayuda}>
              Compara con <code>etiqueta_real</code> en <code>split = test</code> · excluye calibración · positivo =
              anomalía o crítico.
            </p>
          </div>
          <button
            type="button"
            className={styles.boton}
            onClick={() => evaluar()}
            disabled={ocupado || !modelo?.disponible || !modelo?.dataset_prueba_disponible}
          >
            <FaFileCsv aria-hidden="true" />{" "}
            {evaluarDataset.isPending ? "Evaluando…" : "Evaluar eventos reservados"}
          </button>
        </div>

        <div className={styles.filaArchivo}>
          <div className={styles.selectorArchivo}>
            <label
              className={`${styles.botonSecundario} ${ocupado ? styles.botonSecundarioDeshabilitado : ""}`.trim()}
            >
              <FaUpload aria-hidden="true" />
              <span>{archivo ? "Cambiar CSV" : "Evaluar otro CSV etiquetado"}</span>
              <input
                ref={inputArchivoRef}
                type="file"
                accept=".csv"
                className={styles.inputOculto}
                disabled={ocupado}
                onChange={(e) => setArchivo(e.target.files?.[0] || null)}
              />
            </label>
            {archivo && (
              <span className={styles.archivoChip} title={archivo.name}>
                <span className={styles.archivoNombre}>{archivo.name}</span>
                <button
                  type="button"
                  className={styles.quitarArchivo}
                  onClick={limpiarArchivo}
                  disabled={ocupado}
                  aria-label="Quitar archivo seleccionado"
                >
                  <FaXmark aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
          {archivo && (
            <button
              type="button"
              className={styles.botonEvaluarArchivo}
              onClick={() => evaluar(true)}
              disabled={ocupado || !modelo?.disponible}
            >
              {evaluarCSV.isPending ? "Evaluando CSV…" : "Evaluar CSV"}
            </button>
          )}
        </div>
      </div>
      {pendiente && (
        <p role="status" className={styles.aviso}>
          Procesando eventos en orden temporal y calculando métricas sobre sus etiquetas.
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
      {resultado && (
        <section className={styles.metricasEvento} aria-labelledby="metricas-evento-titulo">
          <h3 id="metricas-evento-titulo">Métricas por evento</h3>
          <DesgloseAnomalias resultado={resultado} />
        </section>
      )}
      {resultado && (
        <>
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
                {resultado.muestra.total.toLocaleString()} eventos · calibrado en validación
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
                  Cada modelo se calibró por separado en el periodo de validación buscando el mejor equilibrio (máximo F1
                  con ≤ 35 % de falsas alarmas).
                </p>
                {BLOQUES.map((bloque) => (
                  <TablaBloque
                    key={bloque.id}
                    bloque={bloque}
                    variantes={porId}
                    modoOperacion={resultado.modo_operacion ?? modoActivo}
                  />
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
          <div className={styles.kpis} aria-label="Indicadores principales del ensemble">
            {INDICADORES.map(({ key, label, formula }) => {
              const metrica = resultado.metricas?.[key];
              const claseEstado = metrica?.cumple === true ? styles.kpiCumple : metrica?.cumple === false ? styles.kpiFalta : "";
              return (
                <article key={key} className={`${styles.kpi} ${claseEstado}`.trim()} title={formula}>
                  <span className={styles.kpiLabel}>{label}</span>
                  <strong className={styles.kpiValor}>{porcentaje(metrica?.valor)}</strong>
                  <small>{formula}</small>
                </article>
              );
            })}
          </div>
          {/* <DeteccionPorTipo ranking={resultado.ranking} /> */}

          <div className={styles.graficos}>
            <CurvasROC resultado={resultado} modelos={MODELOS} variantesPorId={porId} />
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
              
              </p>
              <p className={styles.notaMatriz}>
                {" "}Bloqueo automático reservado a score{" "}
                <code>IF+LSTM + política ≥ {(umbralBloqueo * 100).toFixed(0)} %</code>.
              </p>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
