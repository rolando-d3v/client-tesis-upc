import { useId, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import styles from "./CurvasROC.module.css";

const TICKS_COMPLETA = [0, 0.25, 0.5, 0.75, 1];
const TICKS_FPR_OPERATIVA = [0, 0.01, 0.02, 0.03, 0.04, 0.05];
const LIMITE_FPR_OPERATIVA = 0.05;

const pct = (valor, decimales = 2) => (valor == null ? "—" : `${(valor * 100).toFixed(decimales)} %`);
const pctEje = (valor) => `${Math.round(valor * 100)} %`;
const decimal4 = (valor) =>
  valor == null ? "—" : Number(valor).toLocaleString("es-ES", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const cadaMil = (fpr) => {
  if (fpr == null) return "";
  const n = Math.round(fpr * 1000);
  return n === 0 ? "< 1 de cada 1.000 eventos normales" : `~${n.toLocaleString("es-PE")} de cada 1.000 eventos normales`;
};

function evaluarEnFpr(puntos, x) {
  const exactos = [];
  for (const p of puntos) {
    if (p.fpr === x) exactos.push(p);
    else if (p.fpr > x) break;
  }
  if (exactos.length > 0) {
    return {
      min: exactos[0].tpr,
      max: exactos[exactos.length - 1].tpr,
      umbral: exactos[exactos.length - 1].umbral ?? null,
    };
  }

  let prev = null;
  let next = null;
  for (const p of puntos) {
    if (p.fpr < x) prev = p;
    else {
      next = p;
      break;
    }
  }
  if (!prev) return { min: puntos[0].tpr, max: puntos[0].tpr, umbral: puntos[0].umbral ?? null };
  if (!next) {
    const ult = puntos[puntos.length - 1];
    return { min: ult.tpr, max: ult.tpr, umbral: ult.umbral ?? null };
  }
  const proporcion = (x - prev.fpr) / (next.fpr - prev.fpr);
  const tpr = prev.tpr + proporcion * (next.tpr - prev.tpr);
  return { min: tpr, max: tpr, umbral: null };
}

function construirSerieROC(seriesActivas, limiteFpr, yMin) {
  if (seriesActivas.length === 0) return [];
  const xsSet = new Set([0, limiteFpr]);
  for (const s of seriesActivas) {
    for (const p of s.roc) {
      if (p.fpr >= 0 && p.fpr <= limiteFpr) xsSet.add(p.fpr);
    }
  }
  const xs = [...xsSet].sort((a, b) => a - b);
  const filas = [];

  for (const x of xs) {
    const evals = seriesActivas.map((s) => [s.id, evaluarEnFpr(s.roc, x)]);
    const tieneSalto = evals.some(([, e]) => Math.abs(e.max - e.min) > 1e-9);

    const filaMin = { fpr: x };
    for (const [id, e] of evals) {
      filaMin[id] = Math.max(yMin, e.min);
      filaMin[`${id}_real`] = e.min;
      filaMin[`${id}_umbral`] = e.umbral;
    }
    filas.push(filaMin);

    if (tieneSalto) {
      const filaMax = { fpr: x };
      for (const [id, e] of evals) {
        filaMax[id] = Math.max(yMin, e.max);
        filaMax[`${id}_real`] = e.max;
        filaMax[`${id}_umbral`] = e.umbral;
      }
      filas.push(filaMax);
    }
  }
  return filas;
}

function ticksEjeY(yMin) {
  if (yMin <= 0) return TICKS_COMPLETA;
  const ticks = [];
  const paso = (1 - yMin) <= 0.25 ? 0.05 : 0.1;
  for (let v = yMin; v <= 1 + 1e-9; v += paso) {
    ticks.push(Number(v.toFixed(2)));
  }
  return ticks;
}

function TooltipROC({ active, payload, series }) {
  if (!active || !payload?.length) return null;
  const punto = payload[0].payload;
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipCabecera}>
        <strong>Falsas alarmas: {pct(punto.fpr)}</strong>
        <span>{cadaMil(punto.fpr)}</span>
      </div>
      <ul className={styles.tooltipLista}>
        {series.map((s) => {
          const tpr = punto[`${s.id}_real`] ?? punto[s.id];
          if (tpr == null) return null;
          return (
            <li key={s.id}>
              <span className={styles.tooltipNombre}>
                <i style={{ background: s.color }} aria-hidden="true" />
                {s.nombre}
              </span>
              <strong>{pct(tpr)}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function CurvasROC({ resultado, modelos, variantesPorId }) {
  const [vista, setVista] = useState("completa");
  const gradienteId = `roc-${useId().replace(/:/g, "")}`;

  const series = useMemo(
    () =>
      modelos.map((m) => {
        const v = variantesPorId[m.id];
        const esEnsemble = m.id === "ensemble";
        return {
          id: m.id,
          nombre: m.nombre,
          color: esEnsemble ? "var(--accent, #7c3aed)" : m.color,
          colorHex: m.color,
          esEnsemble,
          auc: v?.auc_roc?.valor ?? (esEnsemble ? resultado?.metricas?.auc_roc?.valor : null),
          roc: v?.roc?.length ? v.roc : esEnsemble ? resultado?.roc ?? [] : [],
          punto: v?.punto_operativo ?? (esEnsemble ? resultado?.punto_operativo : null),
        };
      }),
    [modelos, variantesPorId, resultado],
  );

  const seriesConCurva = useMemo(() => series.filter((s) => s.roc.length > 0), [series]);

  const yMin = useMemo(() => {
    if (vista !== "operativa" || seriesConCurva.length === 0) return 0;
    const minEnCero = Math.min(
      ...seriesConCurva.map((s) => evaluarEnFpr(s.roc, 0).max),
    );
    const base = Math.floor((minEnCero - 0.03) * 20) / 20;
    return Math.min(0.85, Math.max(0, Number(base.toFixed(2))));
  }, [vista, seriesConCurva]);

  const limiteFpr = vista === "operativa" ? LIMITE_FPR_OPERATIVA : 1;
  const datosGrafico = useMemo(
    () => construirSerieROC(seriesConCurva, limiteFpr, yMin),
    [seriesConCurva, limiteFpr, yMin],
  );

  const yTicks = useMemo(() => ticksEjeY(yMin), [yMin]);
  const ensembleSerie = series.find((s) => s.esEnsemble);
  const faltanCurvasIndividuales = seriesConCurva.length === 1 && series.some((s) => !s.esEnsemble && s.auc != null);

  return (
    <article className={styles.panel}>
      <div className={styles.cabecera}>
        <h3>Curvas ROC por modelo</h3>
        {seriesConCurva.length > 0 && (
          <div className={styles.selectorVista} role="group" aria-label="Escala de visualización">
            <button
              type="button"
              className={`${styles.vistaBtn} ${vista === "completa" ? styles.vistaActiva : ""}`.trim()}
              onClick={() => setVista("completa")}
            >
              Vista completa
            </button>
            <button
              type="button"
              className={`${styles.vistaBtn} ${vista === "operativa" ? styles.vistaActiva : ""}`.trim()}
              onClick={() => setVista("operativa")}
            >
              Zoom 0–5 % falsas alarmas
            </button>
          </div>
        )}
      </div>
      <p className={styles.subtitulo}>
        Anomalías detectadas frente a falsas alarmas: cuanto más cerca de la esquina superior izquierda, mejor.
      </p>

      {datosGrafico.length > 0 ? (
        <figure
          className={styles.rocGrafico}
          aria-label="Curvas ROC comparando tasa de verdaderos positivos frente a tasa de falsos positivos"
        >
          <span className={styles.ejeVertical}>Anomalías detectadas (TPR)</span>
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={datosGrafico} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <defs>
                  <linearGradient id={gradienteId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent, #7c3aed)" stopOpacity={0.16} />
                    <stop offset="100%" stopColor="var(--accent, #7c3aed)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border, #e5e7eb)" strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="fpr"
                  domain={[0, limiteFpr]}
                  ticks={vista === "operativa" ? TICKS_FPR_OPERATIVA : TICKS_COMPLETA}
                  tickFormatter={pctEje}
                  tick={{ fill: "var(--text, #4b5563)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--border, #e5e7eb)" }}
                  tickLine={{ stroke: "var(--border, #e5e7eb)" }}
                />
                <YAxis
                  type="number"
                  domain={[yMin, 1]}
                  ticks={yTicks}
                  tickFormatter={pctEje}
                  width={52}
                  tick={{ fill: "var(--text, #4b5563)", fontSize: 12 }}
                  axisLine={{ stroke: "var(--border, #e5e7eb)" }}
                  tickLine={{ stroke: "var(--border, #e5e7eb)" }}
                />
                <Tooltip content={<TooltipROC series={seriesConCurva} />} />
                {vista === "completa" && (
                  <ReferenceLine
                    segment={[
                      { x: 0, y: 0 },
                      { x: 1, y: 1 },
                    ]}
                    stroke="#94a3b8"
                    strokeDasharray="6 5"
                  />
                )}
                {ensembleSerie?.roc.length > 0 && (
                  <Area
                    type="linear"
                    dataKey="ensemble"
                    baseValue={yMin}
                    stroke="var(--accent, #7c3aed)"
                    strokeWidth={2.75}
                    fill={`url(#${gradienteId})`}
                    dot={false}
                    activeDot={{ r: 5, fill: "var(--accent, #7c3aed)", stroke: "#fff", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                )}
                {seriesConCurva
                  .filter((s) => !s.esEnsemble)
                  .map((s) => (
                    <Line
                      key={s.id}
                      type="linear"
                      dataKey={s.id}
                      stroke={s.colorHex}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4.5, fill: s.colorHex, stroke: "#fff", strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  ))}
                {seriesConCurva
                  .filter((s) => (vista === "operativa" || s.esEnsemble) && s.punto?.fpr != null && s.punto?.tpr != null)
                  .map((s) => (
                    <ReferenceDot
                      key={`dot-${s.id}`}
                      x={s.punto.fpr}
                      y={s.punto.tpr}
                      r={s.esEnsemble ? 5.5 : 4.5}
                      fill={s.colorHex}
                      stroke="#ffffff"
                      strokeWidth={2}
                      ifOverflow="hidden"
                    />
                  ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <span className={styles.ejeHorizontal}>Falsas alarmas (FPR)</span>
        </figure>
      ) : (
        <div className={styles.sinCurva}>
          Se necesitan eventos normales y anomalías reales para calcular las curvas ROC.
        </div>
      )}

      {datosGrafico.length > 0 && (
        <div className={styles.leyenda} aria-label="Leyenda de las curvas ROC">
          {seriesConCurva.map((s) => (
            <span key={s.id}>
              <i className={styles.claveLinea} style={{ borderTopColor: s.colorHex }} aria-hidden="true" />
              {s.nombre}
              {s.auc != null ? ` (AUC ${decimal4(s.auc)})` : ""}
            </span>
          ))}
          {vista === "completa" && (
            <span>
              <i className={styles.claveAzar} aria-hidden="true" />
              Al azar (AUC 0,50)
            </span>
          )}
          <span>
            <i className={styles.clavePunto} aria-hidden="true" />
            Umbral calibrado
          </span>
        </div>
      )}

      {ensembleSerie?.punto?.fpr != null && ensembleSerie?.punto?.tpr != null && (
        <p className={styles.puntoOperativo}>
          Con el umbral calibrado, el <strong>Ensemble</strong> detecta{" "}
          <strong>{pct(ensembleSerie.punto.tpr)}</strong> de las anomalías generando solo{" "}
          <strong>{pct(ensembleSerie.punto.fpr)}</strong> de falsas alarmas
          {ensembleSerie.auc != null && ` (AUC-ROC: ${decimal4(ensembleSerie.auc)})`}.
        </p>
      )}

      {faltanCurvasIndividuales && (
        <p className={styles.nota}>
          Ejecuta <strong>Evaluar eventos reservados</strong> para actualizar y trazar también las curvas individuales
          de Isolation Forest y LSTM Autoencoder.
        </p>
      )}
    </article>
  );
}
