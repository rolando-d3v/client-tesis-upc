import {
  FaChevronRight,
  FaCircleCheck,
  FaCircleInfo,
  FaCircleXmark,
  FaClipboardCheck,
  FaTriangleExclamation,
  FaXmark,
} from "react-icons/fa6";
import { UMBRAL_CRITICO, infoNivel, nivelDeScore } from "../../../../config/nivelesRiesgo";
import { RESULTADOS, explicarMetricas, metrica } from "../../verificacion";
import styles from "./resumenSesion.module.css";

const ICONOS = { tp: FaCircleCheck, tn: FaCircleCheck, fp: FaCircleXmark, fn: FaTriangleExclamation };
const TONOS = { tp: styles.correcto, tn: styles.correcto, fp: styles.falsoPositivo, fn: styles.omitido };
// Filas = etiqueta real, columnas = decisión del modelo: la misma matriz de confusión de la evaluación oficial.
const FILAS_MATRIZ = [
  { titulo: "Anomalía real", celdas: ["tp", "fn"] },
  { titulo: "Normal real", celdas: ["fp", "tn"] },
];

const numero = (valor) => Number(valor ?? 0).toLocaleString("es-PE");
const porcentaje = (parte, total) => (total > 0 ? `${((parte / total) * 100).toFixed(1).replace(".", ",")} %` : "0 %");
const etiquetaNivel = (nivel) => (nivel === "anomalia" ? "Anomalías" : `Riesgo ${infoNivel(nivel).etiqueta.toLowerCase()}`);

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

function Veredicto({ verificacion }) {
  const { tp, tn, fp, fn, etiquetados } = verificacion;
  if (!etiquetados) {
    return (
      <p className={`${styles.veredicto} ${styles.veredictoNeutro}`}>
        <FaCircleInfo aria-hidden="true" /> Todavía no llegó ningún evento etiquetado en esta sesión.
      </p>
    );
  }
  const errores = fp + fn;
  const Icono = errores ? FaTriangleExclamation : FaCircleCheck;
  const detalle = [
    fn && `${numero(fn)} ${fn === 1 ? "omitido" : "omitidos"}`,
    fp && `${numero(fp)} ${fp === 1 ? "falso positivo" : "falsos positivos"}`,
  ].filter(Boolean);
  return (
    <p className={`${styles.veredicto} ${errores ? styles.veredictoAviso : styles.veredictoOk}`}>
      <Icono aria-hidden="true" />
      <span>
        El modelo acertó en <strong>{numero(tp + tn)} de {numero(etiquetados)}</strong> eventos etiquetados de esta
        sesión ({porcentaje(tp + tn, etiquetados)}){detalle.length ? ` · ${detalle.join(" · ")}` : ""}.
      </span>
    </p>
  );
}

function Indicador({ valor, etiqueta, detalle, color, activo, sangria, onClick, titulo }) {
  return (
    <li>
      <button
        type="button"
        className={`${styles.indicador} ${sangria ? styles.sangria : ""} ${activo ? styles.activo : ""}`}
        aria-pressed={activo}
        title={titulo}
        onClick={onClick}
      >
        <strong style={color ? { color } : undefined}>{numero(valor)}</strong>
        <span className={styles.indicadorTexto}>
          <span>{etiqueta}</span>
          {detalle && <small>{detalle}</small>}
        </span>
        <FaChevronRight aria-hidden="true" className={styles.chevron} />
      </button>
    </li>
  );
}

/**
 * Resumen único de la sesión del simulador: qué procesó el modelo y, si el CSV trae etiqueta_real,
 * si su decisión coincide con la etiqueta. Cada número filtra el registro de eventos.
 * `resumen` incluye el historial recuperado; `verificacion` cuenta solo los eventos etiquetados de la sesión.
 */
export default function ResumenSesion({
  resumen,
  verificacion,
  umbral,
  filtros,
  setFiltros,
  mostrarScorePromedio = true,
  mostrarMetricas = true,
  mostrarAyuda = true,
}) {
  const { total, criticos, anomalias, con_prediccion: conPrediccion, puntuados, suma } = resumen;
  const sinPrediccion = total - conPrediccion;
  const scorePromedio = puntuados ? suma / puntuados : null;
  const riesgo = filtros.nivel_riesgo;
  const resultado = filtros.resultado;
  const hayFiltro = Boolean(riesgo || resultado);
  const textos = mostrarMetricas && verificacion?.etiquetados ? explicarMetricas(verificacion) : null;

  const filtrarRiesgo = (nivel) => setFiltros((prev) => ({ ...prev, nivel_riesgo: prev.nivel_riesgo === nivel ? "" : nivel }));
  const filtrarResultado = (clave) => setFiltros((prev) => ({ ...prev, resultado: prev.resultado === clave ? "" : clave }));
  const quitarFiltros = () => setFiltros((prev) => ({ ...prev, nivel_riesgo: "", resultado: "" }));

  return (
    <section className={styles.panel} aria-labelledby="titulo-resumen-sesion">
      <header className={styles.cabecera}>
        <span className={styles.icono}>
          <FaClipboardCheck aria-hidden="true" />
        </span>
        <div className={styles.titulos}>
          <h2 id="titulo-resumen-sesion">Resumen de la sesión</h2>
          <p>Eventos del simulador, incluido el historial recuperado. Haz clic en un número para filtrar el registro.</p>
        </div>
        <span className={styles.umbral} title="Score combinado a partir del cual el modelo marca un evento como anomalía">
          Umbral de anomalía <strong>{Number(umbral).toFixed(3)}</strong>
        </span>
      </header>

      {verificacion && <Veredicto verificacion={verificacion} />}

      <div className={`${styles.cuerpo} ${verificacion ? "" : styles.soloModelo}`}>
        <div className={styles.bloque}>
          <h3>Lo que procesó el modelo</h3>
          <ul className={styles.indicadores}>
            <Indicador
              valor={total}
              etiqueta="Eventos recibidos"
              detalle={sinPrediccion > 0 ? `${numero(sinPrediccion)} sin predicción registrada` : null}
              activo={!hayFiltro}
              titulo="Ver todos los eventos (quita los filtros)"
              onClick={quitarFiltros}
            />
            <Indicador
              valor={anomalias}
              etiqueta="Anomalías detectadas"
              detalle={`${porcentaje(anomalias, conPrediccion)} de los eventos con predicción`}
              color={infoNivel("alto").texto}
              activo={riesgo === "anomalia"}
              titulo="Filtrar los eventos que el modelo marcó como anomalía"
              onClick={() => filtrarRiesgo("anomalia")}
            />
            <Indicador
              valor={criticos}
              etiqueta="De ellas, críticas"
              detalle={`${porcentaje(criticos, conPrediccion)} de los eventos con predicción · bloquean la cuenta`}
              color={infoNivel("critico").texto}
              activo={riesgo === "critico"}
              sangria
              titulo="Filtrar solo los eventos de riesgo crítico"
              onClick={() => filtrarRiesgo("critico")}
            />
          </ul>
          {mostrarScorePromedio && (
            <p className={styles.secundario}>
              Score combinado promedio{" "}
              <strong style={{ color: scorePromedio == null ? undefined : infoNivel(nivelDeScore(scorePromedio)).texto }}>
                {scorePromedio == null ? "—" : scorePromedio.toFixed(4)}
              </strong>{" "}
              · Isolation Forest 40 % + LSTM 60 %
            </p>
          )}
        </div>

        {verificacion && (
          <div className={styles.bloque}>
            <h3>¿Coincide con la etiqueta real?</h3>
            <table className={styles.matriz}>
              <caption className={styles.oculto}>
                Etiqueta real del CSV (filas) frente a la decisión del modelo (columnas)
              </caption>
              <thead>
                <tr>
                  <td />
                  <th scope="col">Modelo: detectó</th>
                  <th scope="col">Modelo: no detectó</th>
                </tr>
              </thead>
              <tbody>
                {FILAS_MATRIZ.map(({ titulo, celdas }) => (
                  <tr key={titulo}>
                    <th scope="row">{titulo}</th>
                    {celdas.map((clave) => {
                      const activo = resultado === clave;
                      return (
                        <td key={clave}>
                          <button
                            type="button"
                            className={`${styles.celda} ${TONOS[clave]} ${activo ? styles.activo : ""}`}
                            aria-pressed={activo}
                            title={`${RESULTADOS[clave].detalle}. Clic para filtrar.`}
                            onClick={() => filtrarResultado(clave)}
                          >
                            <ResultadoEvento resultado={clave} />
                            <strong>{numero(verificacion[clave])}</strong>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {textos && (
        <dl className={styles.metricas}>
          {[
            ["Precisión", verificacion.precision, textos.precision],
            ["Recall", verificacion.recall, textos.recall],
            ["Exactitud", verificacion.exactitud, textos.exactitud],
          ].map(([nombre, valor, texto]) => (
            <div key={nombre}>
              <dt>{nombre}</dt>
              <dd>
                <strong>{metrica(valor)}</strong>
                <span>{texto}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      {hayFiltro && (
        <div className={styles.filtros} aria-live="polite">
          <span>Filtrando el registro:</span>
          {riesgo && (
            <button type="button" className={styles.chip} onClick={() => setFiltros((prev) => ({ ...prev, nivel_riesgo: "" }))}>
              {etiquetaNivel(riesgo)} <FaXmark aria-label="quitar filtro" />
            </button>
          )}
          {resultado && (
            <button type="button" className={styles.chip} onClick={() => setFiltros((prev) => ({ ...prev, resultado: "" }))}>
              {RESULTADOS[resultado]?.plural} <FaXmark aria-label="quitar filtro" />
            </button>
          )}
        </div>
      )}

      {mostrarAyuda && (
        <details className={styles.ayuda}>
          <summary>¿Cómo se lee este resumen?</summary>
          <p>
            El modelo marca un evento como anomalía cuando su score combinado es ≥ {Number(umbral).toFixed(3)}; los
            críticos (≥ {UMBRAL_CRITICO.toFixed(2).replace(".", ",")}) bloquean la cuenta. Si el CSV trae la etiqueta revisada de cada evento, se compara con esa
            decisión usando el mismo criterio que la evaluación oficial: las filas son la etiqueta real y las columnas lo
            que decidió el modelo.
          </p>
          {verificacion && (
            <p>
              La comparación cuenta solo los eventos etiquetados de esta sesión; los totales de la izquierda incluyen
              además el historial recuperado. La demo trae más anomalías que la operación real para mostrar cada tipo de
              caso, así que sus métricas no reemplazan a las oficiales de Entrenamiento.
            </p>
          )}
        </details>
      )}
    </section>
  );
}
