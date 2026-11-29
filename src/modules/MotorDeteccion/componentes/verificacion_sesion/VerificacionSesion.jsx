import { FaCircleCheck, FaCircleXmark, FaClipboardCheck, FaTriangleExclamation } from "react-icons/fa6";
import { ORDEN_RESULTADOS, RESULTADOS, explicarMetricas, metrica } from "../../verificacion";
import styles from "./verificacionSesion.module.css";

const ICONOS = { tp: FaCircleCheck, tn: FaCircleCheck, fp: FaCircleXmark, fn: FaTriangleExclamation };
const TONOS = { tp: styles.correcto, tn: styles.correcto, fp: styles.falsoPositivo, fn: styles.omitido };

/** Ícono + texto del resultado de un evento; el color nunca va solo. */
export function ResultadoEvento({ resultado }) {
  const info = RESULTADOS[resultado];
  if (!info) return <span className={styles.sinEtiqueta}>—</span>;
  const Icono = ICONOS[resultado];
  return (
    <span className={`${styles.resultado} ${TONOS[resultado]}`} title={info.detalle}>
      <Icono aria-hidden="true" /> {info.etiqueta}
    </span>
  );
}

/**
 * Matriz y métricas de la sesión del simulador frente a las etiquetas reales del CSV.
 * `verificacion` llega del estado del simulador (backend); es null si el CSV no trae etiqueta_real.
 */
export default function VerificacionSesion({ verificacion, umbral, filtro, onFiltrar }) {
  if (!verificacion) return null;
  const textos = explicarMetricas(verificacion);
  const metricas = [
    ["Precisión", verificacion.precision, textos.precision],
    ["Recall", verificacion.recall, textos.recall],
    ["Exactitud", verificacion.exactitud, textos.exactitud],
  ];

  return (
    <section className={styles.panel} aria-labelledby="titulo-verificacion">
      <header className={styles.cabecera}>
        <span className={styles.icono}>
          <FaClipboardCheck aria-hidden="true" />
        </span>
        <div>
          <h2 id="titulo-verificacion">Verificación contra etiquetas reales</h2>
          <p>
            El CSV trae la etiqueta revisada de cada evento. Se compara con la decisión del modelo (anomalía si el
            score combinado ≥ {Number(umbral).toFixed(3)}), con el mismo criterio que la evaluación oficial. Haz clic
            en un resultado para filtrar el registro de eventos.
          </p>
        </div>
      </header>

      <div className={styles.matriz}>
        {ORDEN_RESULTADOS.map((clave) => {
          const info = RESULTADOS[clave];
          const activo = filtro === clave;
          return (
            <button
              key={clave}
              type="button"
              className={`${styles.celda} ${TONOS[clave]} ${activo ? styles.activa : ""}`}
              aria-pressed={activo}
              onClick={() => onFiltrar(activo ? "" : clave)}
            >
              <span className={styles.celdaTitulo}>
                <ResultadoEvento resultado={clave} />
              </span>
              <strong>{verificacion[clave].toLocaleString("es-PE")}</strong>
              <small>{info.detalle}</small>
            </button>
          );
        })}
      </div>

      <dl className={styles.metricas}>
        {metricas.map(([nombre, valor, texto]) => (
          <div key={nombre}>
            <dt>{nombre}</dt>
            <dd>
              <strong>{metrica(valor)}</strong>
              <span>{texto}</span>
            </dd>
          </div>
        ))}
      </dl>

      <p className={styles.nota}>
        Métricas de esta sesión sobre {verificacion.etiquetados.toLocaleString("es-PE")} eventos etiquetados. La demo
        incluye más anomalías que la operación real para mostrar cada tipo de caso, así que no reemplazan las métricas
        oficiales de Entrenamiento.
      </p>
    </section>
  );
}
