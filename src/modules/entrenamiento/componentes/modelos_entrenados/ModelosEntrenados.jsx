import { FaDiagramProject, FaTree, FaWaveSquare } from "react-icons/fa6";
import styles from "./modelosEntrenados.module.css";

const entero = (valor) => Number(valor ?? 0).toLocaleString("es-PE");
const formatoMesCorto = new Intl.DateTimeFormat("es-PE", { month: "short" });

function fecha(valor) {
  const texto = String(valor).trim().replace(" ", "T");
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(texto);
  const fechaLocal = new Date(soloFecha ? `${texto}T00:00:00` : texto);
  if (Number.isNaN(fechaLocal.getTime())) return "—";

  const mes = formatoMesCorto.format(fechaLocal).replace(/\.$/, "");
  const mesCapitalizado = mes[0].toUpperCase() + mes.slice(1);
  return `${fechaLocal.getDate()}/${mesCapitalizado}/${fechaLocal.getFullYear()}`;
}

export default function ModelosEntrenados({ modelo }) {
  const e = modelo?.entrenamiento;
  if (!e) return null;
  const pesos = modelo.pesos_modelos;
  const composicion = modelo.composicion_entrenamiento;
  const excluidos = e.excluidos_politica ?? modelo.manifiesto_dataset?.train_excluidas_politica;
  return (
    <section className={styles.panel} aria-labelledby="modelos-titulo">
      <h2 id="modelos-titulo">Modelos entrenados sobre {modelo.dataset_entrenamiento}</h2>
      <p className={styles.sub}>
        {e.registros?.toLocaleString("es-PE")} eventos de ajuste hasta el {new Date(e.fecha_max).toLocaleString("es-PE")}
        {composicion?.filas != null && excluidos != null
          ? ` (${entero(composicion.filas)} del dataset − ${entero(excluidos)} excluidos por política institucional)`
          : excluidos != null && ` (${entero(excluidos)} excluidos por política institucional)`}
        {" "}· el periodo de {modelo.dataset_prueba} queda fuera del entrenamiento para que la evaluación sea independiente.
      </p>
      {composicion && (
        <div className={styles.composicion} aria-label="Composición del dataset de entrenamiento">
          <strong>
            {entero(composicion.filas)} eventos normales
            {composicion.periodo && ` · del ${fecha(composicion.periodo.inicio)} al ${fecha(composicion.periodo.fin)}`}
            {composicion.usuarios != null && ` · ${entero(composicion.usuarios)} usuarios`}
          </strong>
        </div>
      )}
      <div className={styles.tarjetas}>
        <article className={styles.tarjeta}>
          <h3><FaTree /> Isolation Forest <span>peso {pesos.isolation_forest * 100} %</span></h3>
          <p>Aísla eventos atípicos frente al historial del usuario: hora, oficina, tamaño o ritmo inusuales.</p>
          <dl>
            <div><dt>Árboles</dt><dd>{e.isolation_forest.n_estimators}</dd></div>
            <div><dt>Muestra por árbol</dt><dd>{e.isolation_forest.max_samples}</dd></div>
          </dl>
        </article>
        <article className={styles.tarjeta}>
          <h3><FaWaveSquare /> LSTM Autoencoder <span>peso {pesos.lstm_autoencoder * 100} %</span></h3>
          <p>
            Reconstruye la secuencia de los últimos eventos de cada usuario
            {e.lstm_autoencoder.top_k_features
              ? ` usando el error MSE de las ${e.lstm_autoencoder.top_k_features} variables peor reconstruidas (evita dilución entre 32 dimensiones).`
              : "; un error alto revela secuencias inusuales (ráfagas, patrones de exfiltración)."}
          </p>
          <dl>
            <div><dt>Ventana</dt><dd>{e.lstm_autoencoder.ventana} eventos</dd></div>
            <div><dt>Unidades ocultas</dt><dd>{e.lstm_autoencoder.hidden_size}</dd></div>
            {e.lstm_autoencoder.top_k_features && (
              <div><dt>Error MSE</dt><dd>Top-{e.lstm_autoencoder.top_k_features} variables</dd></div>
            )}
            <div><dt>Épocas</dt><dd>{e.lstm_autoencoder.epocas_ejecutadas}</dd></div>
            <div><dt>Mejor pérdida de validación</dt><dd>{e.lstm_autoencoder.mejor_val_loss?.toFixed(5) ?? "—"}</dd></div>
          </dl>
        </article>
        <article className={styles.tarjeta}>
          <h3>
            <FaDiagramProject /> Ensemble
            {modelo.modo_operacion && (
              <span>{modelo.modo_operacion === "recall" ? "equilibrado · SOC" : "precisión"}</span>
            )}
          </h3>
          <p>
            Combina la rareza de ambos modelos frente al entrenamiento
            {modelo.modo_operacion === "recall" && e.capa_puntual?.variables?.length
              ? ` más la capa puntual depurada (${e.capa_puntual.variables.length} variables, peso base ${Number(e.capa_puntual.peso ?? 1).toFixed(2)}${e.capa_puntual.pesos?.rareza_dia ? `, rareza_dia ${Number(e.capa_puntual.pesos.rareza_dia).toFixed(2)}` : ""}) para alertas SOC.`
              : ". Niveles: medio = top 10 %, alto = top 1 %, crítico = top 0,1 %."}
          </p>
          <dl>
            <div><dt>Umbral de alerta SOC</dt><dd>{Number(modelo.umbral).toFixed(3)}</dd></div>
            <div><dt>Bloqueo automático</dt><dd>≥ {(e.umbral_bloqueo * 100).toFixed(0)} % (IF+LSTM)</dd></div>
          </dl>
        </article>
      </div>
    </section>
  );
}
