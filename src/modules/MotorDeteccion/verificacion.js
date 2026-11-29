// Comparación de los eventos del simulador con su etiqueta real (cuando el CSV trae etiqueta_real).
// El backend decide el resultado con el mismo criterio que la evaluación oficial: positivo si la etiqueta
// no es "normal", detectado si el ensemble marcó anomalía. Aquí solo se describe y se formatea.

export const RESULTADOS = {
  tp: { etiqueta: "Acierto", plural: "Aciertos", detalle: "Anomalía real que el modelo detectó", correcto: true },
  tn: { etiqueta: "Normal correcto", plural: "Normales correctos", detalle: "Evento normal que el modelo dejó pasar", correcto: true },
  fp: { etiqueta: "Falso positivo", plural: "Falsos positivos", detalle: "Evento normal que el modelo marcó como anomalía", correcto: false },
  fn: { etiqueta: "Omitido", plural: "Omitidos", detalle: "Anomalía real que el modelo no detectó", correcto: false },
};
export const ORDEN_RESULTADOS = ["tp", "fn", "fp", "tn"];

export const ETIQUETAS_REALES = { normal: "Normal", anomalia: "Anomalía", critico: "Crítico" };

export const TIPOS_ANOMALIA = {
  clasificado_sin_privilegio: { etiqueta: "Clasificado sin privilegio", categoria: "Política" },
  tamano_extremo: { etiqueta: "Tamaño extremo", categoria: "Puntual" },
  hora_inusual: { etiqueta: "Hora inusual", categoria: "Puntual" },
  oficina_documento_ajeno: { etiqueta: "Oficina/documento ajeno", categoria: "Puntual" },
  fin_de_semana: { etiqueta: "Fin de semana", categoria: "Puntual" },
  rafaga_descargas: { etiqueta: "Ráfaga de descargas", categoria: "Secuencial" },
  eliminacion_masiva: { etiqueta: "Eliminación masiva", categoria: "Secuencial" },
  recorrido_documentos: { etiqueta: "Recorrido de documentos", categoria: "Secuencial" },
  patron_vista_descarga_eliminar: { etiqueta: "Vista → descarga → elim.", categoria: "Secuencial" },
  cambio_ritmo: { etiqueta: "Cambio de ritmo", categoria: "Secuencial" },
};

export const etiquetaTipo = (tipo) =>
  TIPOS_ANOMALIA[tipo]?.etiqueta ?? (tipo ? String(tipo).replaceAll("_", " ") : "Sin tipo");

export const metrica = (valor) => (valor == null ? "—" : `${(valor * 100).toFixed(1).replace(".", ",")} %`);

export const cumpleResultado = (evento, filtro) => !filtro || evento?.verificacion?.resultado === filtro;

/** Frases que explican cada métrica con los conteos de la sesión. */
export function explicarMetricas(v) {
  if (!v) return null;
  const marcados = v.tp + v.fp;
  const reales = v.tp + v.fn;
  return {
    precision: marcados
      ? `De ${marcados} eventos que marcó como anomalía, ${v.tp} lo eran.`
      : "Todavía no marcó ningún evento como anomalía.",
    recall: reales
      ? `De ${reales} anomalías reales, detectó ${v.tp}.`
      : "Todavía no llegó ninguna anomalía real.",
    exactitud: `${v.tp + v.tn} de ${v.etiquetados} eventos clasificados correctamente.`,
  };
}
