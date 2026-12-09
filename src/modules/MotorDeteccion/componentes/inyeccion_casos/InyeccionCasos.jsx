import { useId } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FaPlay } from "react-icons/fa6";
import { getCatalogoInyeccionAPI, inyectarCasoAPI } from "../../../../api/apiEventos";
import BadgeNivel from "../../../../components/nivel_riesgo/BadgeNivel";
import styles from "./inyeccionCasos.module.css";

const NIVELES = [
  { id: "alto", etiqueta: "alto", rango: "50 % a menos de 75 %" },
  { id: "critico", etiqueta: "crítico", rango: "Desde 75 % · Puede bloquear la cuenta" },
];

export default function InyeccionCasos({ inyectando, setInyectando, desactivado }) {
  const idPanel = useId();
  const queryClient = useQueryClient();
  const catalogo = useQuery({ queryKey: ["inyeccion_catalogo"], queryFn: getCatalogoInyeccionAPI, staleTime: 0 });
  const estado = inyectando ? "Emitiendo caso… revisa el registro de eventos."
    : desactivado ? "Esperando conexión con el motor." : null;

  const inyectar = async (nivel) => {
    setInyectando(true);
    try {
      const r = await inyectarCasoAPI(nivel);
      toast.info(`Caso ${nivel === "alto" ? "alto" : "crítico"} ${r.caso.numero}/${r.caso.total}: ${r.caso.titulo}`, {
        description: `Usuario ${r.usuario.nombre} · ${r.eventos_planificados} evento${r.eventos_planificados > 1 ? "s" : ""}`,
      });
      queryClient.invalidateQueries({ queryKey: ["inyeccion_catalogo"] });
    } catch (error) {
      setInyectando(false);
      toast.error(typeof error?.response?.data?.detail === "string" ? error.response.data.detail : "No se pudo inyectar el caso.");
    }
  };

  return (
    <section className={styles.panel} aria-labelledby={`${idPanel}-titulo`}>
      <header className={styles.encabezado}>
        <h2 id={`${idPanel}-titulo`}>Casos de demostración</h2>
        <p>Ejecuta el próximo caso de cada nivel y revisa el resultado en el registro de eventos.</p>
      </header>
      <div className={styles.niveles}>
        {NIVELES.map(({ id, etiqueta, rango }) => {
          const datos = catalogo.data?.[id];
          const casos = datos?.casos ?? [];
          const siguiente = casos[datos?.siguiente];
          const idNivel = `${idPanel}-${id}`;
          return (
            <article key={id} className={styles.nivel} aria-labelledby={idNivel}>
              <header className={styles.contexto}>
                <h3 id={idNivel}><BadgeNivel nivel={id}>Riesgo {etiqueta}</BadgeNivel></h3>
                <p id={`${idNivel}-rango`}>{rango}</p>
              </header>
              <div className={styles.filaCaso}>
                <div id={`${idNivel}-caso`} className={styles.proximo}>
                  {siguiente ? (
                    <>
                      <span>Próximo caso · {datos.siguiente + 1} de {datos.total ?? casos.length}</span>
                      <strong>{siguiente.titulo}</strong>
                    </>
                  ) : <span>{catalogo.isPending ? "Cargando casos…" : "Casos no disponibles"}</span>}
                </div>
                <button type="button" className={styles.boton} disabled={inyectando || desactivado || !siguiente}
                  aria-label={`Ejecutar caso ${etiqueta}`} aria-describedby={`${idNivel}-caso ${idNivel}-rango`}
                  onClick={() => inyectar(id)}>
                  <FaPlay aria-hidden="true" /> Ejecutar caso
                </button>
              </div>
              {casos.length > 0 && (
                <details className={styles.catalogo}>
                  <summary>Catálogo de casos</summary>
                  <ol>
                    {casos.map((caso, i) => (
                      <li key={caso.id} aria-current={i === datos.siguiente ? "true" : undefined} title={caso.descripcion}>
                        {caso.titulo}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </article>
          );
        })}
      </div>
      {estado && <p role="status" className={styles.estado}>{estado}</p>}
    </section>
  );
}
