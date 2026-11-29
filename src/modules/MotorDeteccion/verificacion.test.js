import assert from "node:assert/strict";
import test from "node:test";
import { cumpleResultado, etiquetaTipo, explicarMetricas, metrica } from "./verificacion.js";

test("formatea las métricas con coma decimal y guion si no hay dato", () => {
  assert.equal(metrica(0.9074), "90,7 %");
  assert.equal(metrica(1), "100,0 %");
  assert.equal(metrica(null), "—");
});

test("filtra el feed por resultado y sin filtro deja pasar todo", () => {
  const omitido = { verificacion: { resultado: "fn" } };
  assert.equal(cumpleResultado(omitido, "fn"), true);
  assert.equal(cumpleResultado(omitido, "tp"), false);
  assert.equal(cumpleResultado({}, "fn"), false);
  assert.equal(cumpleResultado({}, ""), true);
});

test("explica cada métrica con los conteos de la sesión", () => {
  const textos = explicarMetricas({ tp: 49, tn: 58, fp: 0, fn: 5, etiquetados: 112 });
  assert.equal(textos.precision, "De 49 eventos que marcó como anomalía, 49 lo eran.");
  assert.equal(textos.recall, "De 54 anomalías reales, detectó 49.");
  assert.equal(textos.exactitud, "107 de 112 eventos clasificados correctamente.");
  assert.equal(explicarMetricas(null), null);
  assert.match(explicarMetricas({ tp: 0, tn: 3, fp: 0, fn: 0, etiquetados: 3 }).recall, /Todavía no llegó/);
});

test("formatea etiquetas conocidas y desconocidas de tipo de anomalía", () => {
  assert.equal(etiquetaTipo("rafaga_descargas"), "Ráfaga de descargas");
  assert.equal(etiquetaTipo("nuevo_tipo_raro"), "nuevo tipo raro");
  assert.equal(etiquetaTipo(null), "Sin tipo");
});
