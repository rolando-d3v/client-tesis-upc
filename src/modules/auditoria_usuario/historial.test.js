import test from "node:test";
import assert from "node:assert/strict";
import {
  aplicarFiltro,
  fechaDia,
  FILTROS_INICIALES,
  filtrosActivos,
  idUsuarioValido,
  proporciones,
  textoPorcentaje,
  totalPaginas,
} from "./historial.js";

test("solo acepta IDs de usuario enteros y positivos", () => {
  assert.equal(idUsuarioValido("21569402"), "21569402");
  assert.equal(idUsuarioValido(" 7 "), "7");
  for (const invalido of ["0", "-3", "abc", "1.5", "", null, undefined, "12; DROP"]) {
    assert.equal(idUsuarioValido(invalido), null, String(invalido));
  }
});

test("cambiar un filtro vuelve a la primera página; cambiar de página no", () => {
  const enPagina4 = { ...FILTROS_INICIALES, pagina: 4 };
  assert.equal(aplicarFiltro(enPagina4, { nivel: "critico" }).pagina, 1);
  assert.equal(aplicarFiltro(enPagina4, { pagina: 5 }).pagina, 5);
});

test("cuenta solo los filtros de contenido activos", () => {
  assert.equal(filtrosActivos(FILTROS_INICIALES), 0);
  assert.equal(filtrosActivos({ ...FILTROS_INICIALES, nivel: "alto", desde: "2026-06-01", pagina: 3 }), 2);
  assert.equal(filtrosActivos({ ...FILTROS_INICIALES, fuera_horario: false }), 1);
});

test("proporciones ordenadas de mayor a menor", () => {
  assert.deepEqual(proporciones({ VISTA: 3, DESCARGAR: 1 }), [
    { clave: "VISTA", n: 3, pct: 75 },
    { clave: "DESCARGAR", n: 1, pct: 25 },
  ]);
  assert.deepEqual(proporciones({}), []);
});

test("un porcentaje con eventos nunca se muestra como cero", () => {
  assert.equal(textoPorcentaje(1, 13185), "<0,1 %");
  assert.equal(textoPorcentaje(0, 10), "0 %");
  assert.equal(textoPorcentaje(1, 4), "25 %");
});

test("formatea el día sin desfase de zona horaria y calcula páginas", () => {
  assert.equal(fechaDia("2026-06-01"), "01/06/2026");
  assert.equal(fechaDia(null), "—");
  assert.equal(totalPaginas(0, 25), 1);
  assert.equal(totalPaginas(51, 25), 3);
});
