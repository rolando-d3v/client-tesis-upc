import { FaDiagramProject, FaTree, FaWaveSquare } from "react-icons/fa6";
import LeyendaNiveles from "../../../../components/nivel_riesgo/LeyendaNiveles";
import styles from "./modelosEntrenados.module.css";

export default function ModelosEntrenados({ modelo }) {
  const e = modelo?.entrenamiento;
  if (!e) return null;
  const pesos = modelo.pesos_modelos;
  const h = e.historico;
  const fmt = (n) => n?.toLocaleString("es-PE");
  const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short" });
  return (
    <section className={styles.panel} aria-labelledby="modelos-titulo">
      <h2 id="modelos-titulo">Modelos entrenados sobre {modelo.dataset_entrenamiento}</h2>
      <p className={styles.sub}>
        {e.registros?.toLocaleString("es-PE")} eventos hasta el {new Date(e.fecha_max).toLocaleString("es-PE")}
        {modelo.manifiesto_dataset?.train_excluidas_politica != null &&
          ` (${modelo.manifiesto_dataset.train_excluidas_politica.toLocaleString("es-PE")} excluidos por política institucional)`}
        {" "}· el periodo de {modelo.dataset_prueba} queda fuera del entrenamiento para que la evaluación sea independiente.
      </p>
      {h && (
        <p className={styles.sub}>
          Composición del aprendizaje: {fmt(h.eventos)} eventos históricos ({fechaCorta(h.desde)} → {fechaCorta(h.hasta)}, {fmt(h.usuarios)} usuarios)
          {" "}+ {fmt(h.eventos_ajuste_fino)} de ajuste fino · {fmt(h.usuarios_perfilados)} usuarios perfilados.
        </p>
      )}
      <div className={styles.tarjetas}>
        <article className={styles.tarjeta}>
          <h3><FaTree /> Isolation Forest <span>peso {pesos.isolation_forest * 100} %</span></h3>
          <p>Aísla eventos atípicos frente al historial del usuario: hora, oficina, tamaño o ritmo inusuales.</p>
          <dl><div><dt>Árboles</dt><dd>{e.isolation_forest.n_estimators}</dd></div><div><dt>Muestra por árbol</dt><dd>{e.isolation_forest.max_samples}</dd></div>
            {h && <div><dt>Peso del histórico</dt><dd>{h.peso_if} por evento (reciente = 1)</dd></div>}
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
            {h?.lstm_pretrain && (
              <div><dt>Pre-entrenamiento</dt><dd>{fmt(h.lstm_pretrain.secuencias)} secuencias · {h.lstm_pretrain.epocas} épocas</dd></div>
            )}
            <div><dt>{h?.lstm_pretrain ? "Épocas de ajuste fino" : "Épocas"}</dt><dd>{e.lstm_autoencoder.epocas_ejecutadas}</dd></div>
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
              ? ` más la capa puntual depurada (${e.capa_puntual.variables.length} variables, peso ${Number(e.capa_puntual.peso ?? 1).toFixed(1)}) para alertas SOC.`
              : ". Niveles: medio = top 10 %, alto = top 1 %, crítico = top 0,1 %."}
          </p>
          <dl>
            <div><dt>Umbral de alerta SOC</dt><dd>{Number(modelo.umbral).toFixed(3)}</dd></div>
            <div><dt>Bloqueo automático</dt><dd>≥ {(e.umbral_bloqueo * 100).toFixed(0)} % (IF+LSTM)</dd></div>
          </dl>
        </article>
      </div>
      <h3 className={styles.subtitulo}>Niveles de riesgo del score combinado</h3>
      <LeyendaNiveles />
    </section>
  );
}
