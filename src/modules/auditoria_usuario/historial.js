// Utilidades puras del historial de auditoría (sin React): se prueban con Node.

export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]; // ISODOW 1..7

export const ETIQUETA_ACCION = {
  VISTA: "Vista",
  DESCARGAR: "Descarga",
  EDITAR: "Edición",
  ELIMINAR: "Eliminación",
  GUARDAR_COPIA: "Copia",
};

export const ACCIONES_ALTO_IMPACTO = new Set(["DESCARGAR", "EDITAR", "ELIMINAR", "GUARDAR_COPIA"]);

export const FILTROS_INICIALES = {
  pagina: 1,
  por_pagina: 25,
  orden: "reciente",
  nivel: "",
  accion: "",
  clasificacion: "",
  origen: "",
  desde: "",
  hasta: "",
  fuera_horario: "",
  documento: "",
};

// El ID de usuario es el DNI del dataset: entero positivo. Cualquier otra cosa no se consulta.
export function idUsuarioValido(valor) {
  const texto = String(valor ?? "").trim();
  return /^\d{1,15}$/.test(texto) && Number(texto) > 0 ? texto : null;
}

export const numero = (valor) => (valor == null ? "—" : Number(valor).toLocaleString("es-PE"));

export const porcentajeDe = (parte, total) => (total ? (100 * Number(parte || 0)) / Number(total) : 0);

// "12.3 %"; una parte presente nunca se muestra como "0 %".
export function textoPorcentaje(parte, total) {
  const pct = porcentajeDe(parte, total);
  if (parte > 0 && pct < 0.1) return "<0,1 %";
  return `${pct.toLocaleString("es-PE", { maximumFractionDigits: 1 })} %`;
}

// "2026-06-24" -> "24/06/2026" sin pasar por Date (evita el desfase de zona horaria).
export function fechaDia(iso) {
  const [anio, mes, dia] = String(iso || "").slice(0, 10).split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : "—";
}

// Conteos {clave: n} -> [{clave, n, pct}] de mayor a menor.
export function proporciones(conteos = {}) {
  const total = Object.values(conteos).reduce((suma, n) => suma + Number(n || 0), 0);
  return Object.entries(conteos)
    .map(([clave, n]) => ({ clave, n: Number(n || 0), pct: porcentajeDe(n, total) }))
    .sort((a, b) => b.n - a.n);
}

// Cuántos filtros de contenido están activos (sin contar paginación ni orden).
export function filtrosActivos(filtros) {
  return ["nivel", "accion", "clasificacion", "origen", "desde", "hasta", "fuera_horario", "documento"].filter(
    (clave) => filtros[clave] !== "" && filtros[clave] != null,
  ).length;
}

// Cambiar un filtro siempre vuelve a la primera página: la página actual puede no existir con el nuevo filtro.
export function aplicarFiltro(filtros, cambios) {
  const reiniciaPagina = Object.keys(cambios).some((clave) => clave !== "pagina");
  return { ...filtros, ...cambios, ...(reiniciaPagina ? { pagina: 1 } : {}) };
}

export const totalPaginas = (total, porPagina) => Math.max(1, Math.ceil(Number(total || 0) / Number(porPagina || 1)));
